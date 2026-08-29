import httpx
from backend import config
from backend.utils.errors import ProviderTimeoutError, ProviderConnectionError

async def download_image_stream(url: str, headers: dict = None) -> bytes:
    """
    Downloads an image from a URL using streaming chunks of 64KB to avoid loading large files in memory.
    """
    timeout = httpx.Timeout(
        60.0,
        connect=config.IMAGE_CONNECT_TIMEOUT,
        read=config.IMAGE_READ_TIMEOUT
    )
    
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            async with client.stream("GET", url, headers=headers) as response:
                if response.status_code != 200:
                    raise ProviderConnectionError(
                        f"Image provider returned status code {response.status_code}"
                    )
                
                content = bytearray()
                async for chunk in response.aiter_bytes(chunk_size=65536):  # 64KB chunks
                    content.extend(chunk)
                
                return bytes(content)
                
    except httpx.ConnectTimeout:
        raise ProviderTimeoutError("Connection to image provider timed out.")
    except httpx.ReadTimeout:
        raise ProviderTimeoutError("Reading image data from provider timed out.")
    except httpx.RequestError as e:
        raise ProviderConnectionError(f"Network error while downloading image: {str(e)}")
