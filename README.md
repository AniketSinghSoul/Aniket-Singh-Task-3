# Multimodal Image Generation Studio

A professional full-stack web application designed for digital creators. It translates natural-language descriptions into high-quality digital artwork using server-side AI generation engines, secure environment configurations, Pillow-driven image integrity checks, and a comprehensive client control panel.

---

## 🚀 Live Application Preview & Demo Link

- **Local Live Studio URL**: [http://127.0.0.1:8000](http://127.0.0.1:8000)
- **API Health Endpoint**: [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health)

---

## Objective

Build a visual application that translates natural-language text descriptions into digital artwork while adhering to best security practices (removing hardcoded secrets from client code), checking image bytes for completeness, managing timeouts and retries with backoff, and supporting a clearly labeled local Demo Mode when API credentials are not configured.

---

## Features

- **Text-to-Image Synthesis**: Supports generating artwork from descriptive prompts.
- **Secure Backend Integration**: Handles external API requests server-side, protecting API credentials entirely.
- **Dynamic Style Presets**: 10 creative styles (Photorealistic, Cyberpunk, Dark Fantasy, Watercolor, etc.) to enhance composition, lighting, and palette parameters.
- **Configurable Resolutions & Formats**: Support for 1:1 Square, 16:9 Landscape, 9:16 Portrait, 4:3 Standard, and 3:2 Photography formats.
- **Generation Count Selection**: Configurable generation count (1, 2, 3, or 4 images per click) with automatic parallelization on the backend.
- **Responsive Multi-Image Grid**: Adapts dynamically to layout grids, display tags, and cards when generating multiple images.
- **Pillow Image Verification**: Deep validation checks of downloaded bytes before saving them to disk (header verification + complete pixel decode loading).
- **Download & Copy**: Directly triggers browser-native file downloads with attachment headers, batch downloads ("Download All"), and copy-to-clipboard actions.
- **API Status Indicator**: Real-time headers checking status: `LIVE API` (green), `DEMO MODE` (orange), or `API ERROR` (red).
- **Generation History**: Maintains local history gallery with thumbnails, parameters, and quick re-view/re-download options.

---

## Technology Stack

- **Frontend**: HTML5, Vanilla CSS3 (custom glassy variables), Vanilla JavaScript (ES6+).
- **Backend**: FastAPI (Python 3.13), Uvicorn (ASGI web server).
- **HTTP Client**: HTTPX (async requests with connection/read timeouts).
- **Image Processing**: Pillow (PIL Fork) for binary integrity checks.
- **Environment**: Python-dotenv for backend variable parsing.

---

## Architecture

```
                                  [ USER BROWSER ]
                                         │
                        (POST /api/generate | GET /api/health)
                                         ▼
                                  [ FASTAPI SERVER ]
                                         │
                             (Check env for API Key)
                                  ├──► [ If key is missing ] ──► DEMO MODE (Serves pre-generated local assets)
                                  │
                                  └──► [ If key exists ] ──────► LIVE API (Calls image generation endpoints)
                                                                       │
                                                                       ▼
                                                          [ IMAGE GENERATION PROVIDER ]
                                                                       │
                                                            (Returns Image Stream)
                                                                       ▼
                                                            [ CHUNKED DOWNLOAD (64KB) ]
                                                                       ▼
                                                            [ PIL IMAGE VALIDATOR ]
                                                              (verify() + load() decode)
                                                                       │
                                                  ┌────────────────────┴────────────────────┐
                                                  ▼                                         ▼
                                              [ VALID ]                                 [ INVALID ]
                                                  │                                         │
                                       (Save to generated_images/)                 (Delete & Raise 422)
                                                  │
                                                  ▼
                                       (Send URL to Frontend)
```

---

## Installation & Setup

### Backend Setup

1. **Prerequisites**: Python 3.11+ installed on the host machine.
2. **Set up Virtual Environment**:
   ```bash
   python -m venv venv
   ```
3. **Activate Virtual Environment**:
   - **Windows (PowerShell)**:
     ```powershell
     .\venv\Scripts\Activate.ps1
     ```
   - **macOS/Linux**:
     ```bash
     source venv/bin/activate
     ```
4. **Install Dependencies**:
   ```bash
   pip install -r backend/requirements.txt
   ```
5. **Configure Environment Variables**:
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   Modify `.env` to include your credentials if performing live API requests.

6. **Run Backend Server**:
   ```bash
   python -m uvicorn backend.main:app --reload --port 8000
   ```

### Frontend Setup

The frontend assets (`index.html`, `style.css`, `script.js`) are served directly by the FastAPI backend.
Once the server is running, open your web browser and navigate to:
```
http://localhost:8000
```
*(Alternatively, you can open `index.html` directly or serve it via any live dev server; CORS is fully configured on the backend).*

---

## Environment Variables

Configure these settings inside the secure `.env` file on the server:

```env
# Active Image Generation API Key (Leave empty to run in DEMO MODE)
IMAGE_API_KEY=

# Active Image Generation API URL & Model (Defaults to Pollinations Flux)
IMAGE_API_URL=https://image.pollinations.ai/prompt
IMAGE_API_MODEL=flux

# Google Gemini API Key for prompt enhancement
GEMINI_API_KEY=

# Timeout configurations (in seconds)
IMAGE_CONNECT_TIMEOUT=5
IMAGE_READ_TIMEOUT=60
```

---

## Demo Mode

If the `IMAGE_API_KEY` is empty, missing, or not configured, the server automatically defaults to **DEMO MODE**.
- The frontend will display the **● DEMO MODE** orange pill in the header.
- The generation request uses pre-loaded local high-resolution demo images representing different design presets (Photorealistic, Anime, Sci-Fi, 3D Pixar).
- The rest of the interface is fully interactive, supporting:
  - Custom prompting
  - Preset changes
  - Dimension selection
  - Dynamic aspect ratios
  - Generation counts (delivering the selected number of demo cards)
  - Fullscreen zoom preview
  - History logging
  - Image downloads (directly pulling files with attachment headers)

---

## Supported Parameters

- **Aspect Ratios**:
  - `1:1` (1024x1024) - Square / Post
  - `16:9` (1280x720) - Landscape / HD
  - `9:16` (720x1280) - Story / Reel
  - `4:3` (1024x768) - Standard
  - `3:2` (1080x720) - Photography
- **Generation Count**: Choose between 1, 2, 3, or 4 images per generation cycle.
- **Model Engines**:
  - `flux` - Flux.1 Neural HD
  - `turbo` - SDXL Turbo
  - `promptist` - Promptist AI Diffusion
- **Negative Prompting**: Standard excluded descriptors (`blurry, distorted hands, etc.`).
- **Seeds**: Seed configurations (or `-1` for random).

---

## Security Details

1. **Zero Secrets Client-Side**: The compromised key has been completely removed. Browser requests only fetch `/api/generate` and do not hold headers, Bearer tokens, or API credentials.
2. **Storage Cleanliness**: `localStorage` only retains lightweight metadata references (`id`, local image routes, original prompt, parameters), never secret configurations.
3. **No Shell Execution**: Prompt variables are treated strictly as data payloads and never passed to `eval()`, `exec()`, or sub-shell runners.

---

## Project 3 Requirement Mapping

| Requirement | Implementation Detail | Status |
| :--- | :--- | :--- |
| **1. Integrate an Image-Gen API** | Provider abstraction built in `backend/services/image_provider.py` which can invoke external API endpoints. | **PASS** |
| **2. Natural Language Prompting** | Frontend sends text instructions which reach the active generator API securely. | **PASS** |
| **3. Resolution Parameter** | Supported dimensions (1024x1024, 1280x720, etc.) are validated and sent to the API. | **PASS** |
| **4. Aspect Ratio Parameter** | Standard ratios (1:1, 16:9, 9:16) modify request parameters and layout envelopes. | **PASS** |
| **5. Generation Count** | Supports 1 to 4 images, running parallel server-side calls, and returns multiple image objects. | **PASS** |
| **6. Download Resulting Data** | Serves actual file data with attachments and batch download ("Download All"). | **PASS** |
| **7. Clean Image Display** | Dynamically scales single images or responsive grid layouts without distortion. | **PASS** |
| **8. Stream URL/Binary handling** | Downloads image buffers using 64KB HTTPX streaming chunks and validates with Pillow. | **PASS** |
| **9. Clearly Labeled Demo Mode** | Runs local demo assets if `IMAGE_API_KEY` is not present, displaying explicit warning labels. | **PASS** |

---

## Troubleshooting

- **FATAL error: No module named 'encodings'**: This occurs if you run Python using the minimal embedded interpreter of MySQL Workbench instead of MySQL Shell's standard Python. Ensure you follow the path structure verified in setup: `C:\Program Files\MySQL\MySQL Shell 8.0\lib\Python3.13\Lib\venv\scripts\nt\python.exe`.
- **FastAPI Port Conflicts**: If port 8000 is occupied, you can launch Uvicorn on a different port:
  ```bash
  python -m uvicorn backend.main:app --reload --port 8080
  ```
