import asyncio
import httpx
from typing import Dict, Any, List
from backend import config
from backend.services.image_downloader import download_image_stream
from backend.utils.errors import ProviderConnectionError, ProviderTimeoutError, InvalidParameterError

class ImageGenerationProvider:
    """
    Abstractions for external image generation providers (Pollinations AI, Stability AI, Hugging Face, etc.).
    Includes exponential backoff retry logic for transient errors (429, 502, 503, timeouts).
    """
    def __init__(self, api_key: str = None, api_url: str = None, model: str = None):
        self.api_key = api_key or config.IMAGE_API_KEY
        self.api_url = api_url or config.IMAGE_API_URL
        self.model = model or config.IMAGE_API_MODEL

    async def _call_api_with_retry(self, client: httpx.AsyncClient, method: str, url: str, **kwargs) -> httpx.Response:
        """
        Executes an HTTP request with exponential backoff retry for transient errors.
        - Retries on network timeouts, connection issues, 429, 502, 503.
        - Maximum of 3 attempts.
        - Does NOT retry 400, 401, 403, 404.
        """
        attempt = 1
        delay = 1.0  # Initial delay of 1 second
        max_attempts = 3

        while True:
            try:
                response = await client.request(method, url, **kwargs)
                
                # Check for HTTP status errors
                if response.status_code in [429, 502, 503]:
                    response.raise_for_status()
                
                # If we get another non-200 status code, we raise directly (no retry for 400, 401, 403, etc.)
                if response.status_code != 200:
                    raise httpx.HTTPStatusError(
                        f"Non-retryable status code {response.status_code}",
                        request=response.request,
                        response=response
                    )
                
                return response

            except (httpx.ConnectTimeout, httpx.ReadTimeout) as e:
                if attempt >= max_attempts:
                    raise ProviderTimeoutError(f"API request timed out after {max_attempts} attempts.")
                await asyncio.sleep(delay)
                attempt += 1
                delay *= 2
            except (httpx.ConnectError, httpx.NetworkError, httpx.HTTPStatusError) as e:
                # If it's a non-retryable status error (e.g. 401 Unauthorized, 400 Bad Request)
                if isinstance(e, httpx.HTTPStatusError) and e.response.status_code not in [429, 502, 503]:
                    status = e.response.status_code
                    if status in [401, 403]:
                        raise ProviderConnectionError(f"Authentication failure: Invalid API key (HTTP {status}).")
                    elif status == 400:
                        raise InvalidParameterError(f"Bad generation request (HTTP 400): {e.response.text}")
                    else:
                        raise ProviderConnectionError(f"Provider returned error HTTP {status}: {e.response.text}")
                
                if attempt >= max_attempts:
                    raise ProviderConnectionError(f"Image generation failed after {max_attempts} attempts: {str(e)}")
                
                await asyncio.sleep(delay)
                attempt += 1
                delay *= 2

    async def generate_image(
        self,
        prompt: str,
        width: int,
        height: int,
        aspect_ratio: str,
        model: str,
        seed: int,
        negative: str
    ) -> bytes:
        """
        Generates a single image by calling the configured provider API.
        """
        # Validate dimensions
        if width <= 0 or height <= 0:
            raise InvalidParameterError("Width and height must be positive integers.")
            
        timeout = httpx.Timeout(
            60.0,
            connect=config.IMAGE_CONNECT_TIMEOUT,
            read=config.IMAGE_READ_TIMEOUT
        )
        
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            google_key = config.GOOGLE_API_KEY or config.GEMINI_API_KEY
            
            # 1. Google Imagen 3 (Via Google AI Studio / Gemini API Key)
            if google_key and (google_key != "enabled") and ("google" in model.lower() or "imagen" in model.lower() or "imagen" in self.api_url or not "stability.ai" in self.api_url):
                try:
                    # Attempt Google Imagen 3 predict endpoint
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key={google_key}"
                    payload = {
                        "instances": [{"prompt": prompt}],
                        "parameters": {
                            "sampleCount": 1,
                            "aspectRatio": aspect_ratio if aspect_ratio in ["1:1", "3:4", "4:3", "9:16", "16:9"] else "1:1",
                            "outputMimeType": "image/jpeg"
                        }
                    }
                    response = await client.post(url, json=payload)
                    if response.status_code == 200:
                        data = response.json()
                        import base64
                        if "predictions" in data and len(data["predictions"]) > 0:
                            b64_str = data["predictions"][0].get("bytesBase64Encoded")
                            if b64_str:
                                return base64.b64decode(b64_str)
                    
                    # Fallback Google Imagen endpoint: generateImages
                    url2 = f"https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:generateImages?key={google_key}"
                    payload2 = {
                        "prompt": prompt,
                        "number_of_images": 1,
                        "aspect_ratio": aspect_ratio if aspect_ratio in ["1:1", "3:4", "4:3", "9:16", "16:9"] else "1:1",
                        "output_mime_type": "image/jpeg"
                    }
                    response2 = await client.post(url2, json=payload2)
                    if response2.status_code == 200:
                        data2 = response2.json()
                        import base64
                        if "generatedImages" in data2 and len(data2["generatedImages"]) > 0:
                            b64_str = data2["generatedImages"][0]["image"]["imageBytes"]
                            return base64.b64decode(b64_str)
                except Exception as e:
                    print(f"Google Imagen 3 API attempt failed, reverting to enhanced engine: {str(e)}")

            # 2. Stability AI
            if "stability.ai" in self.api_url:
                headers = {
                    "Authorization": f"Bearer {self.api_key}",
                    "Accept": "application/json"
                }
                json_payload = {
                    "text_prompts": [
                        {"text": prompt, "weight": 1.0},
                        {"text": negative, "weight": -1.0}
                    ],
                    "width": width,
                    "height": height,
                    "seed": seed if seed >= 0 else 0,
                    "cfg_scale": 7,
                    "samples": 1,
                    "steps": 30
                }
                
                response = await self._call_api_with_retry(
                    client, "POST", self.api_url, headers=headers, json=json_payload
                )
                
                data = response.json()
                import base64
                image_base64 = data["artifacts"][0]["base64"]
                return base64.b64decode(image_base64)

            # 3. Hugging Face
            elif "api-inference.huggingface.co" in self.api_url:
                headers = {
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json"
                }
                payload = {
                    "inputs": prompt,
                    "parameters": {
                        "negative_prompt": negative,
                        "width": width,
                        "height": height,
                        "seed": seed if seed >= 0 else None
                    }
                }
                response = await self._call_api_with_retry(
                    client, "POST", self.api_url, headers=headers, json=payload
                )
                return response.content

            # 4. Neural High-Res Engine (Pollinations with Enhanced Quality Prompting)
            else:
                import urllib.parse
                # Ensure prompt is vivid and sharp
                enhanced_prompt = f"{prompt}, highly detailed, vibrant crisp composition, 8k resolution, cinematic lighting"
                safe_prompt = urllib.parse.quote(enhanced_prompt)
                safe_neg = urllib.parse.quote(negative or "blurry, dark, ugly, low resolution, bad anatomy, distorted face")
                
                url = (
                    f"https://image.pollinations.ai/prompt/{safe_prompt}?"
                    f"width={width}&height={height}&"
                    f"model=flux&"
                    f"seed={seed}&negative={safe_neg}&nologo=true&enhance=true"
                )
                
                return await download_image_stream(url)
