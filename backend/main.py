import os
import uuid
import json
import asyncio
from typing import List, Optional
from fastapi import FastAPI, HTTPException, Response, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend import config
from backend.services.image_provider import ImageGenerationProvider
from backend.services.image_validator import ImageValidator
from backend.utils.errors import ImageGenerationError

app = FastAPI(title="VisionAI Studio Backend API")

# Enable CORS for local development and file-based access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Request schema for generation
class GenerateRequest(BaseModel):
    prompt: str = Field(..., max_length=1000)
    style: str
    aspect_ratio: str
    width: int
    height: int
    count: int = Field(1, ge=1, le=4)
    model: str
    negative_prompt: Optional[str] = ""
    seed: int = -1

# Serve demo images directly if they exist
DEMO_IMAGES = {
    "demo_1": "demo_1.jpg",
    "demo_2": "demo_2.jpg",
    "demo_3": "demo_3.jpg",
    "demo_4": "demo_4.jpg"
}

# Helper to enhance prompt with Gemini
import httpx
async def enhance_prompt_with_gemini(user_prompt: str, style: str) -> Optional[dict]:
    if not config.GEMINI_API_KEY:
        return None
    
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key={config.GEMINI_API_KEY}"
    system_instruction = (
        "You are a world-class AI Vision Director and Prompt Engineer.\n"
        "Analyze the user's image generation request and instructions.\n"
        f"Your goal is to recognize the user's core intent, enrich details while honoring the style \"{style}\".\n"
        "Return ONLY a valid JSON object matching this schema:\n"
        "{\n"
        "  \"enhancedPrompt\": \"Extremely detailed visual prompt suitable for diffusion models like Flux/SDXL with cinematic lighting, textures, composition, 8k render, etc.\",\n"
        "  \"subject\": \"The primary recognized subject (3-6 words)\",\n"
        "  \"style\": \"The artistic aesthetic or medium recognized\",\n"
        "  \"mood\": \"Atmospheric tone and mood (2-4 words)\",\n"
        "  \"colorPalette\": [\"Color1\", \"Color2\", \"Color3\", \"Color4\"]\n"
        "}"
    )
    
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": f"{system_instruction}\n\nUser Instruction: {user_prompt}"}
                ]
            }
        ],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.7
        }
    }
    
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            response = await client.post(url, json=payload)
            if response.status_code == 200:
                data = response.json()
                text = data["candidates"][0]["content"]["parts"][0]["text"]
                return json.loads(text)
            else:
                print(f"Gemini API returned status {response.status_code}: {response.text}")
    except Exception as e:
        print(f"Gemini prompt enhancement failed: {str(e)}")
    return None

# Fallback insights generator
def generate_fallback_insights(prompt: str, style: str, style_tag: str) -> dict:
    words = prompt.split()
    subject_snippet = " ".join(words[:5]) + ("..." if len(words) > 5 else "")
    enhanced = f"{prompt}, vivid visual composition, highly detailed, dramatic studio lighting, 8k render, masterpiece"
    if style_tag:
        enhanced = f"{enhanced}, {style_tag}"
    return {
        "enhancedPrompt": enhanced,
        "subject": subject_snippet or "Recognized Subject",
        "style": style,
        "mood": "Vivid & Dynamic",
        "colorPalette": ["#6366f1", "#a855f7", "#ec4899", "#06b6d4"]
    }

class SaveKeyRequest(BaseModel):
    key: str

# API Key Save Endpoint
@app.post("/api/config/key")
async def save_api_key(request: SaveKeyRequest):
    config.set_google_api_key(request.key)
    return {
        "status": "success",
        "message": "Google / Gemini API key saved successfully!",
        "provider_configured": config.is_api_configured(),
        "gemini_configured": bool(config.GEMINI_API_KEY)
    }

# API Status Endpoint
@app.get("/api/health")
async def health_check():
    return {
        "status": "ok",
        "provider_configured": config.is_api_configured(),
        "gemini_configured": bool(config.GEMINI_API_KEY or config.GOOGLE_API_KEY),
        "has_google_key": bool(config.GOOGLE_API_KEY and config.GOOGLE_API_KEY != "enabled")
    }

# API Image Generation Endpoint
@app.post("/api/generate")
async def generate_images(request: GenerateRequest):
    # Validate request
    if not request.prompt.strip():
        raise HTTPException(status_code=400, detail="Prompt cannot be empty.")
    
    # Check if API is configured on server
    is_live = config.is_api_configured()
    
    # Style mapping tag helper (matching styleSelector chips in index.html)
    style_tags = {
        "Photorealistic": "8k UHD, high dynamic range, hyperdetailed photography, sharp focus, f/1.8, cinematic studio lighting",
        "Cyberpunk": "cyberpunk aesthetic, glowing neon lights, holographic billboards, synthwave, moody rain, chromatic aberration, 8k render",
        "Anime & Manga": "high quality modern anime style, Makoto Shinkai aesthetic, Studio Ghibli inspired, vibrant colors, detailed line art, masterpiece",
        "3D Disney/Pixar": "3D animated feature film character render, Pixar style, Disney 3D, adorable expression, Octane 3D render, smooth subsurface scattering",
        "Dark Fantasy": "dark epic fantasy concept art, Elden Ring aesthetic, mystical atmosphere, ancient runes, dramatic volumetric shadows, Unreal Engine 5",
        "Cinematic Film": "cinematic 35mm movie still, anamorphic lens flare, Christopher Nolan style, panavision, dramatic color grading, shallow depth of field",
        "Oil Painting": "classical oil painting, visible canvas texture, rich impasto brush strokes, Rembrandt lighting, Renaissance masterpiece",
        "Sci-Fi Holographic": "futuristic science fiction, gleaming chrome, sleek hard-surface design, luminous energy fields, nebula space background",
        "Watercolor": "delicate watercolor illustration, fluid pigment bleed, soft pastel tones, textured paper, dreamy artistic splashes",
        "Minimalist Vector": "modern clean vector art, flat design, bold harmonious color palette, elegant geometric curves, Behance award winner"
    }
    
    style_tag = style_tags.get(request.style, "")
    
    # 1. DEMO MODE
    if not is_live:
        print("Backend running in DEMO MODE (No API key configured). Returning local demo assets...")
        
        # Prepare demo response metadata
        demo_images = []
        for i in range(request.count):
            demo_id = f"demo_{(i % 4) + 1}"
            demo_images.append({
                "id": demo_id,
                "url": f"/api/image/{demo_id}.jpg",
                "download_url": f"/api/download/{demo_id}.jpg",
                "width": 1024,
                "height": 1024,
                "aspect_ratio": request.aspect_ratio,
                "model": request.model,
                "status": "ready",
                "is_demo": True
            })
            
        enhanced_prompt = f"{request.prompt}, {style_tag} (Demo Mode — Connect an image-generation API for live generation.)"
        
        return {
            "images": demo_images,
            "original_prompt": request.prompt,
            "enhanced_prompt": enhanced_prompt,
            "style": request.style,
            "seed": request.seed if request.seed >= 0 else 42,
            "insights": {
                "subject": f"Demo: " + (" ".join(request.prompt.split()[:3]) or "Sample"),
                "style": request.style,
                "mood": "Atmospheric (Demo Mode)",
                "colorPalette": ["#6366f1", "#a855f7", "#06b6d4", "#f43f5e"]
            },
            "is_demo": True
        }
        
    # 2. LIVE API MODE
    print("Backend running in LIVE API MODE. Enhancing prompt and generating...")
    
    # Run prompt enhancement
    ai_insights = await enhance_prompt_with_gemini(request.prompt, request.style)
    
    if ai_insights:
        final_prompt = ai_insights.get("enhancedPrompt", f"{request.prompt}, {style_tag}")
    else:
        ai_insights = generate_fallback_insights(request.prompt, request.style, style_tag)
        final_prompt = ai_insights["enhancedPrompt"]
        
    # Initialize Image Generation Provider
    provider = ImageGenerationProvider()
    
    # Generate image(s)
    generated_images_metadata = []
    base_seed = request.seed if request.seed >= 0 else uuid.uuid4().int % 999999
    
    tasks = []
    for i in range(request.count):
        active_seed = base_seed + i
        tasks.append(
            provider.generate_image(
                prompt=final_prompt,
                width=request.width,
                height=request.height,
                aspect_ratio=request.aspect_ratio,
                model=request.model,
                seed=active_seed,
                negative=request.negative_prompt
            )
        )
        
    try:
        # Run generations in parallel
        images_data = await asyncio.gather(*tasks)
        
        for idx, img_bytes in enumerate(images_data):
            image_uuid = f"{uuid.uuid4()}"
            filename = f"{image_uuid}.jpg"
            filepath = str(config.GENERATED_IMAGES_DIR / filename)
            
            # Validate and save image using Pillow validation service
            ImageValidator.validate_and_save(img_bytes, filepath)
            
            generated_images_metadata.append({
                "id": image_uuid,
                "url": f"/api/image/{image_uuid}.jpg",
                "download_url": f"/api/download/{image_uuid}.jpg",
                "width": request.width,
                "height": request.height,
                "aspect_ratio": request.aspect_ratio,
                "model": request.model,
                "status": "ready",
                "is_demo": False
            })
            
    except ImageGenerationError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Unexpected server error during generation: {str(e)}")
        
    return {
        "images": generated_images_metadata,
        "original_prompt": request.prompt,
        "enhanced_prompt": final_prompt,
        "style": request.style,
        "seed": base_seed,
        "insights": {
            "subject": ai_insights.get("subject", "Recognized Subject"),
            "style": ai_insights.get("style", request.style),
            "mood": ai_insights.get("mood", "Vivid & Dynamic"),
            "colorPalette": ai_insights.get("colorPalette", ["#6366f1", "#a855f7", "#ec4899", "#06b6d4"])
        },
        "is_demo": False
    }

# GET Image serving endpoint
@app.get("/api/image/{image_name}")
async def get_image(image_name: str):
    # Check if demo image is requested
    if image_name.startswith("demo_"):
        filename = DEMO_IMAGES.get(image_name.split(".")[0])
        if filename:
            demo_path = config.DEMO_IMAGES_DIR / filename
            if demo_path.exists():
                return FileResponse(demo_path, media_type="image/jpeg")
        raise HTTPException(status_code=404, detail="Demo image not found.")
        
    # Serve generated image
    filepath = config.GENERATED_IMAGES_DIR / image_name
    if filepath.exists():
        return FileResponse(filepath, media_type="image/jpeg")
        
    raise HTTPException(status_code=404, detail="Requested image not found.")

# GET Download serving endpoint
@app.get("/api/download/{image_name}")
async def download_image(image_name: str):
    # Check if demo image
    if image_name.startswith("demo_"):
        filename = DEMO_IMAGES.get(image_name.split(".")[0])
        if filename:
            demo_path = config.DEMO_IMAGES_DIR / filename
            if demo_path.exists():
                # Correctly sets attachment header
                return FileResponse(
                    demo_path, 
                    filename=f"demo_{filename}", 
                    media_type="image/jpeg",
                    headers={"Content-Disposition": f"attachment; filename=demo_{filename}"}
                )
        raise HTTPException(status_code=404, detail="Demo image not found.")
        
    # Serve generated image download
    filepath = config.GENERATED_IMAGES_DIR / image_name
    if filepath.exists():
        download_filename = f"visionai_{image_name}"
        return FileResponse(
            filepath, 
            filename=download_filename, 
            media_type="image/jpeg",
            headers={"Content-Disposition": f"attachment; filename={download_filename}"}
        )
        
    raise HTTPException(status_code=404, detail="Requested image not found.")

# Serve frontend resources directly from root
@app.get("/")
async def serve_index():
    return FileResponse("index.html")

@app.get("/style.css")
async def serve_style():
    return FileResponse("style.css", media_type="text/css")

@app.get("/script.js")
async def serve_script():
    return FileResponse("script.js", media_type="application/javascript")

# Fallback error handlers for ImageGenerationError in FastAPI
@app.exception_handler(ImageGenerationError)
async def image_gen_exception_handler(request: Request, exc: ImageGenerationError):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.message},
    )
