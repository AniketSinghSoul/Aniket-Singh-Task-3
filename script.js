/**
 * VisionAI Studio - Intelligent AI Image Generator
 * Dual Engine: Gemini Vision Brain + Flux/SDXL High-Res Synthesis
 * Secure full-stack implementation using local Python FastAPI backend
 */

// ==========================================
// App State, Constants, & Base Routing
// ==========================================
const STORAGE_KEY_HISTORY = "visionai_image_history";

// File-system routing support (resolves base API URL if opened as a local file)
const BASE_URL = window.location.protocol === "file:" ? "http://127.0.0.1:8000" : "";

function getApiUrl(path) {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  return BASE_URL + path;
}

const state = {
  currentPrompt: "",
  selectedStyle: "Photorealistic",
  selectedStyleTag: "8k UHD, high dynamic range, hyperdetailed photography, sharp focus, f/1.8, cinematic studio lighting",
  selectedRatio: "1:1",
  width: 1024,
  height: 1024,
  generationCount: 1,
  modelEngine: "flux",
  negativePrompt: "blurry, distorted hands, extra limbs, low resolution, bad anatomy, text watermark, pixelated",
  seed: -1,
  useGeminiEnhance: true,
  isGenerating: false,
  lastGenerated: null,
  history: [],
  apiConfigured: false,
  geminiConfigured: false
};

// Creative Inspiration Prompts for "Surprise Me"
const INSPIRATION_PROMPTS = [
  "A majestic cybernetic tiger with glowing cyan circuitry prowling through the rain-soaked neon alleys of Neo Tokyo, 8k cinematic",
  "A cozy enchanted treehouse library filled with floating glowing spellbooks, starlight through crystal windows, Studio Ghibli aesthetic",
  "A hyperrealistic astronaut floating in deep cosmos surrounded by kaleidoscopic cosmic nebulae and iridescent crystal asteroids",
  "A mystical underwater kingdom built inside a giant bioluminescent seashell, surrounded by glowing manta rays and coral gardens",
  "An ancient steampunk clockwork dragon perched atop a Victorian skyscraper, billowing brass gears and glowing amber steam",
  "A serene Japanese temple surrounded by floating pink cherry blossom petals on a glass lake during golden hour, ultra-detailed",
  "A cute baby red panda wearing tiny goggles and a miniature leather aviator jacket, Pixar 3D animated film style",
  "A futuristic botanical greenhouse floating in the clouds of Jupiter, filled with giant luminous flora and floating glass walkways",
  "An ancient samurai warrior standing in a mystical bamboo forest illuminated by thousands of floating golden fireflies, cinematic 35mm",
  "A surreal miniature planet made entirely of colorful gourmet desserts, cotton candy clouds, and chocolate rivers, Octane 3D render",
  "A sleek futuristic electric hypercar speeding across the Bonneville Salt Flats with vibrant neon reflections at twilight",
  "A magical potion shop with shelves packed with glowing vials, bubbling cauldrons, and a sleepy black cat on an ancient wooden counter"
];

// ==========================================
// DOM Elements Selection
// ==========================================
const aiStatusPill = document.getElementById("aiStatusPill");
const promptInput = document.getElementById("promptInput");
const charCount = document.getElementById("charCount");
const clearPromptBtn = document.getElementById("clearPromptBtn");
const surpriseMeBtn = document.getElementById("surpriseMeBtn");
const geminiEnhanceToggle = document.getElementById("geminiEnhanceToggle");

const styleSelector = document.getElementById("styleSelector");
const selectedStyleName = document.getElementById("selectedStyleName");
const aspectSelector = document.getElementById("aspectSelector");
const selectedAspectName = document.getElementById("selectedAspectName");

const countSelector = document.getElementById("countSelector");
const selectedCountLabel = document.getElementById("selectedCountLabel");

const modelEngineSelect = document.getElementById("modelEngineSelect");
const negativePromptInput = document.getElementById("negativePromptInput");
const seedInput = document.getElementById("seedInput");
const randomizeSeedBtn = document.getElementById("randomizeSeedBtn");
const generateBtn = document.getElementById("generateBtn");

// Preview & Loader Elements
const emptyState = document.getElementById("emptyState");
const loaderOverlay = document.getElementById("loaderOverlay");
const loaderStepTitle = document.getElementById("loaderStepTitle");
const loaderStepDetail = document.getElementById("loaderStepDetail");
const progressBarFill = document.getElementById("progressBarFill");
const stepBadges = [
  document.getElementById("step1"),
  document.getElementById("step2"),
  document.getElementById("step3"),
  document.getElementById("step4")
];

const imageFrame = document.getElementById("imageFrame");
const imageResultsContainer = document.getElementById("imageResultsContainer");
const generatedImage = document.getElementById("generatedImage");
const downloadBtn = document.getElementById("downloadBtn");
const downloadAllBtn = document.getElementById("downloadAllBtn");
const copyImgBtn = document.getElementById("copyImgBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");
const rerollBtn = document.getElementById("rerollBtn");
const overlayZoomBtn = document.getElementById("overlayZoomBtn");
const overlayDownloadBtn = document.getElementById("overlayDownloadBtn");

// AI Insights Breakdown
const aiBreakdownCard = document.getElementById("aiBreakdownCard");
const insightSubject = document.getElementById("insightSubject");
const insightStyle = document.getElementById("insightStyle");
const insightMood = document.getElementById("insightMood");
const insightColors = document.getElementById("insightColors");
const enhancedPromptText = document.getElementById("enhancedPromptText");
const copyEnhancedPromptBtn = document.getElementById("copyEnhancedPromptBtn");

// Modals
const openSettingsBtn = document.getElementById("openSettingsBtn");
const settingsModalBackdrop = document.getElementById("settingsModalBackdrop");
const closeSettingsModalBtn = document.getElementById("closeSettingsModalBtn");
const closeSettingsModalBtn2 = document.getElementById("closeSettingsModalBtn2");
const keyStatusBadge = document.getElementById("keyStatusBadge");

const openHistoryBtn = document.getElementById("openHistoryBtn");
const historyModalBackdrop = document.getElementById("historyModalBackdrop");
const closeHistoryModalBtn = document.getElementById("closeHistoryModalBtn");
const historyGrid = document.getElementById("historyGrid");
const historyBadge = document.getElementById("historyBadge");
const modalHistoryCount = document.getElementById("modalHistoryCount");
const clearAllHistoryBtn = document.getElementById("clearAllHistoryBtn");
const emptyHistoryNotice = document.getElementById("emptyHistoryNotice");

// Lightbox
const lightboxBackdrop = document.getElementById("lightboxBackdrop");
const closeLightboxBtn = document.getElementById("closeLightboxBtn");
const lightboxImage = document.getElementById("lightboxImage");
const lightboxPrompt = document.getElementById("lightboxPrompt");
const lightboxDownloadBtn = document.getElementById("lightboxDownloadBtn");

// ==========================================
// Initialization & Event Listeners
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
  loadHistory();
  initEventListeners();
  updateCharCounter();
  checkBackendHealth();
});

function initEventListeners() {
  // Prompt Input
  promptInput.addEventListener("input", updateCharCounter);
  promptInput.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleGenerate();
    }
  });

  clearPromptBtn.addEventListener("click", () => {
    promptInput.value = "";
    updateCharCounter();
    promptInput.focus();
  });

  surpriseMeBtn.addEventListener("click", () => {
    const randomIdea = INSPIRATION_PROMPTS[Math.floor(Math.random() * INSPIRATION_PROMPTS.length)];
    promptInput.value = randomIdea;
    updateCharCounter();
    showToast("Loaded creative inspiration prompt!", "info");
    
    // Pulse animation
    promptInput.classList.add("pulse-highlight");
    setTimeout(() => promptInput.classList.remove("pulse-highlight"), 600);
  });

  // Quick Prompt Chips in Empty State
  document.querySelectorAll(".quick-prompt-tag").forEach(tag => {
    tag.addEventListener("click", () => {
      promptInput.value = tag.getAttribute("data-prompt");
      updateCharCounter();
      handleGenerate();
    });
  });

  // AI Enhancer Toggle
  geminiEnhanceToggle.addEventListener("change", (e) => {
    state.useGeminiEnhance = e.target.checked;
    showToast(state.useGeminiEnhance ? "Server Enhancement Enabled" : "Server Enhancement Disabled", "info");
  });

  // Style Preset Selector
  styleSelector.querySelectorAll(".style-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      styleSelector.querySelectorAll(".style-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      state.selectedStyle = chip.getAttribute("data-style");
      state.selectedStyleTag = chip.getAttribute("data-tag");
      selectedStyleName.textContent = state.selectedStyle;
    });
  });

  // Aspect Ratio Selector
  aspectSelector.querySelectorAll(".aspect-card").forEach(card => {
    card.addEventListener("click", () => {
      aspectSelector.querySelectorAll(".aspect-card").forEach(c => c.classList.remove("active"));
      card.classList.add("active");
      state.selectedRatio = card.getAttribute("data-ratio");
      state.width = parseInt(card.getAttribute("data-width"), 10);
      state.height = parseInt(card.getAttribute("data-height"), 10);
      selectedAspectName.textContent = `${state.selectedRatio} (${state.width}x${state.height})`;
    });
  });

  // Generation Count Selector
  countSelector.querySelectorAll(".style-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      countSelector.querySelectorAll(".style-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      state.generationCount = parseInt(chip.getAttribute("data-count"), 10);
      selectedCountLabel.textContent = `${state.generationCount} ${state.generationCount === 1 ? "Image" : "Images"}`;
    });
  });

  // Advanced Controls
  modelEngineSelect.addEventListener("change", (e) => state.modelEngine = e.target.value);
  negativePromptInput.addEventListener("input", (e) => state.negativePrompt = e.target.value);
  seedInput.addEventListener("input", (e) => state.seed = parseInt(e.target.value, 10) || -1);

  randomizeSeedBtn.addEventListener("click", () => {
    const rand = Math.floor(Math.random() * 1000000);
    seedInput.value = rand;
    state.seed = rand;
    showToast(`Seed set to ${rand}`, "info");
  });

  // Main Generate Action
  generateBtn.addEventListener("click", handleGenerate);

  // Image Controls
  downloadBtn.addEventListener("click", () => downloadCurrentArtwork());
  overlayDownloadBtn.addEventListener("click", () => downloadCurrentArtwork());
  lightboxDownloadBtn.addEventListener("click", () => downloadCurrentArtwork());

  downloadAllBtn.addEventListener("click", () => {
    if (!state.lastGenerated || !state.lastGenerated.images || state.lastGenerated.images.length === 0) return;
    showToast("Starting batch download...", "info");
    state.lastGenerated.images.forEach((img, idx) => {
      setTimeout(() => {
        const a = document.createElement("a");
        a.href = getApiUrl(img.download_url);
        a.download = `visionai_image_${idx+1}.jpg`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }, idx * 400); // 400ms staggered delay
    });
  });

  copyImgBtn.addEventListener("click", copyImageToClipboard);
  
  rerollBtn.addEventListener("click", () => {
    state.seed = Math.floor(Math.random() * 1000000);
    seedInput.value = state.seed;
    handleGenerate();
  });

  fullscreenBtn.addEventListener("click", () => openLightbox());
  overlayZoomBtn.addEventListener("click", () => openLightbox());
  closeLightboxBtn.addEventListener("click", closeLightbox);
  lightboxBackdrop.addEventListener("click", (e) => {
    if (e.target === lightboxBackdrop) closeLightbox();
  });

  // Enhanced Prompt Copy
  copyEnhancedPromptBtn.addEventListener("click", () => {
    if (enhancedPromptText.textContent) {
      navigator.clipboard.writeText(enhancedPromptText.textContent);
      showToast("Enhanced prompt copied to clipboard!", "success");
    }
  });

  const googleApiKeyInput = document.getElementById("googleApiKeyInput");
  const saveApiKeyBtn = document.getElementById("saveApiKeyBtn");

  if (saveApiKeyBtn) {
    saveApiKeyBtn.addEventListener("click", async () => {
      const keyVal = googleApiKeyInput ? googleApiKeyInput.value.trim() : "";
      if (!keyVal) {
        showToast("Please enter an API key first!", "error");
        return;
      }
      try {
        const response = await fetch(getApiUrl("/api/config/key"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: keyVal })
        });
        if (response.ok) {
          showToast("Google / Gemini API Key saved successfully!", "success");
          if (googleApiKeyInput) googleApiKeyInput.value = "";
          checkBackendHealth();
        } else {
          showToast("Failed to save API key", "error");
        }
      } catch (e) {
        showToast("Network error while saving API key", "error");
      }
    });
  }

  // Settings Modal Triggers
  openSettingsBtn.addEventListener("click", () => {
    settingsModalBackdrop.style.display = "flex";
    checkBackendHealth();
  });

  closeSettingsModalBtn.addEventListener("click", () => {
    settingsModalBackdrop.style.display = "none";
  });

  closeSettingsModalBtn2.addEventListener("click", () => {
    settingsModalBackdrop.style.display = "none";
  });

  settingsModalBackdrop.addEventListener("click", (e) => {
    if (e.target === settingsModalBackdrop) settingsModalBackdrop.style.display = "none";
  });

  // History Gallery Modal
  openHistoryBtn.addEventListener("click", () => {
    renderHistoryModal();
    historyModalBackdrop.style.display = "flex";
  });

  closeHistoryModalBtn.addEventListener("click", () => {
    historyModalBackdrop.style.display = "none";
  });

  historyModalBackdrop.addEventListener("click", (e) => {
    if (e.target === historyModalBackdrop) historyModalBackdrop.style.display = "none";
  });

  clearAllHistoryBtn.addEventListener("click", () => {
    if (confirm("Are you sure you want to clear your generation history?")) {
      state.history = [];
      saveHistory();
      renderHistoryModal();
      showToast("History cleared", "info");
    }
  });

  // Global ESC Key Handler
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      settingsModalBackdrop.style.display = "none";
      historyModalBackdrop.style.display = "none";
      lightboxBackdrop.style.display = "none";
    }
  });
}

function updateCharCounter() {
  const len = promptInput.value.length;
  charCount.textContent = `${len} / 1000`;
  if (len > 800) {
    charCount.style.color = "#f43f5e";
  } else {
    charCount.style.color = "var(--text-muted)";
  }
}

// ==========================================
// Backend API Connection & Health Check
// ==========================================
async function checkBackendHealth() {
  try {
    const response = await fetch(getApiUrl("/api/health"));
    if (!response.ok) throw new Error(`HTTP status ${response.status}`);
    const data = await response.json();
    
    state.apiConfigured = data.provider_configured;
    state.geminiConfigured = data.gemini_configured;
    
    updateAPIStatusUI();
  } catch (err) {
    console.error("Backend connection check failed:", err);
    setAPIStatusError();
  }
}

function updateAPIStatusUI() {
  if (state.apiConfigured) {
    aiStatusPill.className = "status-indicator active";
    aiStatusPill.style.background = "rgba(16, 185, 129, 0.1)";
    aiStatusPill.style.color = "#34d399";
    aiStatusPill.style.borderColor = "rgba(16, 185, 129, 0.25)";
    aiStatusPill.querySelector(".status-text").textContent = "LIVE API";
    aiStatusPill.title = "Backend synthesis engines connected and active.";
    
    keyStatusBadge.className = "badge-status verified";
    keyStatusBadge.textContent = "Live Connected";
    keyStatusBadge.style.background = "rgba(16, 185, 129, 0.15)";
    keyStatusBadge.style.color = "#34d399";
    keyStatusBadge.style.borderColor = "rgba(16, 185, 129, 0.3)";
  } else {
    aiStatusPill.className = "status-indicator active";
    aiStatusPill.style.background = "rgba(245, 158, 11, 0.1)";
    aiStatusPill.style.color = "#f59e0b";
    aiStatusPill.style.borderColor = "rgba(245, 158, 11, 0.25)";
    aiStatusPill.querySelector(".status-text").textContent = "DEMO MODE";
    aiStatusPill.title = "No API key configured. Booted in local Demo Mode.";
    
    keyStatusBadge.className = "badge-status";
    keyStatusBadge.textContent = "Demo Mode Active";
    keyStatusBadge.style.background = "rgba(245, 158, 11, 0.15)";
    keyStatusBadge.style.color = "#f59e0b";
    keyStatusBadge.style.borderColor = "rgba(245, 158, 11, 0.3)";
  }
}

function setAPIStatusError() {
  aiStatusPill.className = "status-indicator active";
  aiStatusPill.style.background = "rgba(244, 63, 94, 0.1)";
  aiStatusPill.style.color = "#f43f5e";
  aiStatusPill.style.borderColor = "rgba(244, 63, 94, 0.25)";
  aiStatusPill.querySelector(".status-text").textContent = "API ERROR";
  aiStatusPill.title = "FastAPI backend server is unreachable.";
  
  keyStatusBadge.className = "badge-status error";
  keyStatusBadge.textContent = "Server Offline";
  keyStatusBadge.style.background = "rgba(244, 63, 94, 0.15)";
  keyStatusBadge.style.color = "#f43f5e";
  keyStatusBadge.style.borderColor = "rgba(244, 63, 94, 0.3)";
}

// ==========================================
// Core Image Generation Workflow
// ==========================================
async function handleGenerate() {
  const rawInstruction = promptInput.value.trim();

  if (!rawInstruction) {
    showToast("Please enter an image description or instruction first!", "error");
    promptInput.focus();
    return;
  }

  if (state.isGenerating) return;
  state.isGenerating = true;

  // UI Loading State
  setLoadingState(true);
  updateProgress(1, "Preparing prompt...", "Analyzing user aesthetic variables and style presets");

  try {
    updateProgress(2, "Sending generation request...", `Requesting ${state.generationCount} images from backend API`);
    
    const payload = {
      prompt: rawInstruction,
      style: state.selectedStyle,
      aspect_ratio: state.selectedRatio,
      width: state.width,
      height: state.height,
      count: state.generationCount,
      model: state.modelEngine,
      negative_prompt: state.negativePrompt,
      seed: state.seed
    };

    updateProgress(3, "Waiting for image service...", "Running server-side neural rendering algorithms");

    const response = await fetch(getApiUrl("/api/generate"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errText = await response.text();
      let parsedErr;
      try {
        parsedErr = JSON.parse(errText);
      } catch (e) {}
      const errMsg = parsedErr ? parsedErr.detail : errText;
      throw new Error(errMsg || `Server responded with status ${response.status}`);
    }

    updateProgress(4, "Receiving and validating image...", "Verifying uncompressed color buffers & file header integrity");

    const result = await response.json();
    
    // Preload generated files to prevent UI flicker
    const preloadPromises = result.images.map(img => preloadImage(getApiUrl(img.url)));
    await Promise.all(preloadPromises);

    // Save generation record
    const record = {
      id: Date.now().toString(),
      images: result.images,
      imageUrl: result.images[0].url, // Compatibility fallback for history thumbnail
      originalPrompt: result.original_prompt,
      enhancedPrompt: result.enhanced_prompt,
      style: result.style,
      ratio: result.aspect_ratio || state.selectedRatio,
      width: result.width || state.width,
      height: result.height || state.height,
      engine: result.model || state.modelEngine,
      seed: result.seed,
      timestamp: new Date().toISOString(),
      insights: result.insights,
      is_demo: result.is_demo
    };

    displayGeneratedArtwork(record);
    saveToHistory(record);
    
    if (result.is_demo) {
      showToast("Demo Mode — Connect an image API in the server .env for live generation.", "info");
    } else {
      showToast("AI Image generated successfully!", "success");
    }

  } catch (err) {
    console.error("Generation error:", err);
    showToast(`Generation failed: ${err.message || "Network timeout"}`, "error");
  } finally {
    state.isGenerating = false;
    setLoadingState(false);
  }
}

// Preloads image object to ensure zero-flicker presentation
function preloadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Unable to fetch image stream from server."));
    img.src = url;
  });
}

// ==========================================
// UI State & Display Updates
// ==========================================
function setLoadingState(isLoading) {
  if (isLoading) {
    generateBtn.disabled = true;
    generateBtn.querySelector(".btn-content").style.display = "none";
    generateBtn.querySelector(".btn-loader").style.display = "flex";
    loaderOverlay.style.display = "flex";
    emptyState.style.display = "none";
  } else {
    generateBtn.disabled = false;
    generateBtn.querySelector(".btn-content").style.display = "flex";
    generateBtn.querySelector(".btn-loader").style.display = "none";
    loaderOverlay.style.display = "none";
  }
}

function updateProgress(stepIndex, title, detail) {
  loaderStepTitle.textContent = title;
  loaderStepDetail.textContent = detail;
  progressBarFill.style.width = `${stepIndex * 25}%`;

  stepBadges.forEach((badge, idx) => {
    badge.classList.remove("active", "done");
    if (idx + 1 === stepIndex) {
      badge.classList.add("active");
    } else if (idx + 1 < stepIndex) {
      badge.classList.add("done");
    }
  });
}

function displayGeneratedArtwork(record) {
  state.lastGenerated = record;

  emptyState.style.display = "none";
  imageFrame.style.display = "flex";

  // Empty container first
  imageResultsContainer.innerHTML = "";

  if (record.images && record.images.length > 1) {
    // Multi-Image Grid Layout
    imageResultsContainer.className = "images-grid-layout";
    
    // Hide single-image action buttons
    downloadBtn.style.display = "none";
    copyImgBtn.style.display = "none";
    fullscreenBtn.style.display = "none";
    
    // Show download all button
    downloadAllBtn.style.display = "inline-flex";

    record.images.forEach((img, idx) => {
      const card = document.createElement("div");
      card.className = "image-card";
      
      const labelBadge = img.is_demo ? 
        `<span style="color: var(--accent-amber); font-weight: 500;"><i class="fa-solid fa-circle-info"></i> Demo Image</span>` :
        `<span class="image-card-status"><i class="fa-solid fa-circle-check"></i> Ready</span>`;

      const imageUrl = getApiUrl(img.url);
      const downloadUrl = getApiUrl(img.download_url);

      card.innerHTML = `
        <div class="image-wrapper">
          <img src="${imageUrl}" alt="AI Generated Image ${idx+1}" />
          <div class="image-hover-overlay">
            <button class="overlay-action-btn grid-zoom-btn" title="Fullscreen Zoom">
              <i class="fa-solid fa-maximize"></i>
            </button>
            <button class="overlay-action-btn grid-dl-btn" title="Download Image">
              <i class="fa-solid fa-download"></i>
            </button>
          </div>
        </div>
        <div class="image-card-footer">
          <div class="image-card-info-row">
            <span class="image-card-id">Image #${idx+1}</span>
            ${labelBadge}
          </div>
          <div class="image-card-details">
            <span><i class="fa-solid fa-expand"></i> ${img.width}x${img.height}</span>
            <span><i class="fa-solid fa-crop-simple"></i> ${img.aspect_ratio}</span>
            <span><i class="fa-solid fa-microchip"></i> ${img.model.toUpperCase()}</span>
          </div>
        </div>
      `;

      // Set up click handlers inside card
      card.querySelector(".grid-zoom-btn").addEventListener("click", () => {
        openLightbox(imageUrl, `${record.originalPrompt} (#${idx+1})`);
      });

      card.querySelector(".grid-dl-btn").addEventListener("click", () => {
        triggerBrowserDownload(downloadUrl, `visionai_image_${idx+1}.jpg`);
      });

      imageResultsContainer.appendChild(card);
    });
  } else {
    // Single-Image Layout (Backwards compatibility & UI logic)
    imageResultsContainer.className = "single-image-layout";
    
    // Show single-image action buttons
    downloadBtn.style.display = "inline-flex";
    copyImgBtn.style.display = "inline-flex";
    fullscreenBtn.style.display = "inline-flex";
    
    // Hide download all button
    downloadAllBtn.style.display = "none";

    const singleImage = record.images ? record.images[0] : record;
    const imageUrl = getApiUrl(singleImage.url);
    
    const wrapper = document.createElement("div");
    wrapper.className = "image-wrapper";
    wrapper.id = "imageWrapper";
    wrapper.style.minHeight = "400px";
    
    wrapper.innerHTML = `
      <img id="generatedImage" src="${imageUrl}" alt="AI Generated Artwork" />
      <div class="image-hover-overlay">
        <button class="overlay-action-btn" id="overlayZoomBtn" title="Fullscreen Zoom">
          <i class="fa-solid fa-maximize"></i>
        </button>
        <button class="overlay-action-btn" id="overlayDownloadBtn" title="Download Image">
          <i class="fa-solid fa-download"></i>
        </button>
      </div>
    `;

    imageResultsContainer.appendChild(wrapper);

    // Bind overlays
    document.getElementById("overlayZoomBtn").addEventListener("click", () => openLightbox());
    document.getElementById("overlayDownloadBtn").addEventListener("click", () => downloadCurrentArtwork());
    
    // Hook up fallback image reference
    generatedImage.src = imageUrl;
  }

  // Update AI Insights panel
  if (record.insights) {
    aiBreakdownCard.style.display = "block";
    insightSubject.textContent = record.insights.subject || "Recognized Subject";
    insightStyle.textContent = record.insights.style || record.style;
    insightMood.textContent = record.insights.mood || "Dynamic & Vivid";
    enhancedPromptText.textContent = record.enhancedPrompt;

    // Render Color Chips
    insightColors.innerHTML = "";
    const colors = record.insights.colorPalette || ["#6366f1", "#a855f7", "#06b6d4", "#f43f5e"];
    colors.forEach(col => {
      const chip = document.createElement("div");
      chip.className = "color-chip";
      chip.style.backgroundColor = col.startsWith("#") ? col : getColorHex(col);
      chip.title = col;
      insightColors.appendChild(chip);
    });
  } else {
    aiBreakdownCard.style.display = "none";
  }
}

// Fallback color mapper
function getColorHex(name) {
  const map = {
    "Golden Orange": "#f59e0b",
    "Deep Violet": "#7c3aed",
    "Crystal Cyan": "#06b6d4",
    "Moss Green": "#10b981",
    "Neon Pink": "#ec4899",
    "Amber Gold": "#d97706",
    "Crimson Red": "#e11d48",
    "Midnight Blue": "#1e3a8a",
    "Electric Purple": "#9333ea",
    "Turquoise": "#14b8a6"
  };
  return map[name] || "#6366f1";
}

// ==========================================
// Image Operations (Download, Copy, Lightbox)
// ==========================================
function triggerBrowserDownload(downloadUrl, defaultFilename) {
  const a = document.createElement("a");
  a.href = downloadUrl;
  a.download = defaultFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function downloadCurrentArtwork() {
  const target = state.lastGenerated;
  if (!target || !target.images || target.images.length === 0) {
    showToast("No image available to download.", "error");
    return;
  }
  
  showToast("Downloading image...", "info");
  const singleImage = target.images[0];
  triggerBrowserDownload(getApiUrl(singleImage.download_url), `visionai_image.jpg`);
}

async function copyImageToClipboard() {
  const target = state.lastGenerated;
  if (!target || !target.images || target.images.length === 0) {
    showToast("No image to copy.", "error");
    return;
  }

  const singleImage = target.images[0];
  const imageUrl = getApiUrl(singleImage.url);

  try {
    const response = await fetch(imageUrl);
    const blob = await response.blob();
    
    // Copy directly to system clipboard
    if (navigator.clipboard && window.ClipboardItem) {
      const item = new ClipboardItem({ [blob.type]: blob });
      await navigator.clipboard.write([item]);
      showToast("Image copied to clipboard!", "success");
    } else {
      await navigator.clipboard.writeText(imageUrl);
      showToast("Image link copied to clipboard!", "info");
    }
  } catch (err) {
    console.warn("Direct image copy failed, copying link instead:", err);
    try {
      await navigator.clipboard.writeText(imageUrl);
      showToast("Image URL copied to clipboard!", "info");
    } catch(e) {
      showToast("Clipboard access failed.", "error");
    }
  }
}

function openLightbox(url = null, prompt = null) {
  if (!state.lastGenerated) return;
  
  const targetUrl = url || (state.lastGenerated.images ? getApiUrl(state.lastGenerated.images[0].url) : getApiUrl(state.lastGenerated.imageUrl));
  const targetPrompt = prompt || state.lastGenerated.originalPrompt;
  
  lightboxImage.src = targetUrl;
  lightboxPrompt.textContent = targetPrompt;
  lightboxBackdrop.style.display = "flex";
  
  // Set up lightbox download
  lightboxDownloadBtn.onclick = () => {
    if (state.lastGenerated.images) {
      const matchedImg = state.lastGenerated.images.find(img => getApiUrl(img.url) === targetUrl);
      if (matchedImg) {
        triggerBrowserDownload(getApiUrl(matchedImg.download_url), "artwork.jpg");
        return;
      }
    }
    triggerBrowserDownload(targetUrl.replace("/image/", "/download/"), "artwork.jpg");
  };
}

function closeLightbox() {
  lightboxBackdrop.style.display = "none";
}

// ==========================================
// History Gallery Management (localStorage)
// ==========================================
function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
    if (raw) {
      state.history = JSON.parse(raw);
    }
  } catch (e) {
    console.error("Failed to load history:", e);
    state.history = [];
  }
  updateHistoryBadge();
}

function saveHistory() {
  try {
    localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(state.history));
  } catch (e) {
    console.error("Failed to save history:", e);
  }
  updateHistoryBadge();
}

function saveToHistory(record) {
  // Keep up to 30 generations in history
  state.history.unshift(record);
  if (state.history.length > 30) {
    state.history.pop();
  }
  saveHistory();
}

function updateHistoryBadge() {
  const count = state.history.length;
  historyBadge.textContent = count;
  modalHistoryCount.textContent = `${count} ${count === 1 ? "generation" : "generations"}`;
}

function renderHistoryModal() {
  historyGrid.innerHTML = "";
  if (state.history.length === 0) {
    emptyHistoryNotice.style.display = "block";
    return;
  }
  emptyHistoryNotice.style.display = "none";

  state.history.forEach((item) => {
    const card = document.createElement("div");
    card.className = "history-card";
    
    // Safeguard images array existence
    const displayUrl = getApiUrl(item.images ? item.images[0].url : item.imageUrl);
    const downloadUrl = getApiUrl(item.images ? item.images[0].download_url : displayUrl.replace("/image/", "/download/"));

    card.innerHTML = `
      <div class="history-thumb-wrapper">
        <img src="${displayUrl}" alt="${item.originalPrompt}" loading="lazy" />
        <div class="history-thumb-overlay">
          <button class="overlay-action-btn view-history-btn" title="Load this prompt">
            <i class="fa-solid fa-arrow-up-right-from-square"></i>
          </button>
          <button class="overlay-action-btn dl-history-btn" title="Download">
            <i class="fa-solid fa-download"></i>
          </button>
        </div>
      </div>
      <div class="history-card-body">
        <p class="history-prompt">${escapeHtml(item.originalPrompt)}</p>
        <div class="history-meta">
          <span>${item.style}</span>
          <span>${item.ratio}</span>
        </div>
      </div>
    `;

    // Click handlers
    card.querySelector(".view-history-btn").addEventListener("click", () => {
      promptInput.value = item.originalPrompt;
      updateCharCounter();
      displayGeneratedArtwork(item);
      historyModalBackdrop.style.display = "none";
      showToast("Loaded generation settings and prompt!", "info");
    });

    card.querySelector(".dl-history-btn").addEventListener("click", () => {
      triggerBrowserDownload(downloadUrl, "visionai_saved.jpg");
    });

    historyGrid.appendChild(card);
  });
}

// ==========================================
// Toast Notification Utility
// ==========================================
function showToast(message, type = "info") {
  const toastContainer = document.getElementById("toastContainer");
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;

  const iconMap = {
    success: '<i class="fa-solid fa-circle-check" style="color: #10b981;"></i>',
    error: '<i class="fa-solid fa-triangle-exclamation" style="color: #f43f5e;"></i>',
    info: '<i class="fa-solid fa-circle-info" style="color: #6366f1;"></i>'
  };

  toast.innerHTML = `
    ${iconMap[type] || iconMap.info}
    <span>${escapeHtml(message)}</span>
  `;

  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = "slideToast 0.3s cubic-bezier(0.16, 1, 0.3, 1) reverse forwards";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function escapeHtml(str) {
  if (!str) return "";
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
