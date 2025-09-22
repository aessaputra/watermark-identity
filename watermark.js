const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB limit
const SUPPORTED_TYPES = ["image/png", "image/jpeg"];
const MAX_OUTPUT_SIZE = 1024 * 1024; // 1 MB limit for exported file
const EXPORT_MIME_TYPE = "image/jpeg";
const EXPORT_QUALITIES = [
  0.92,
  0.85,
  0.75,
  0.65,
  0.55,
  0.45,
  0.35,
  0.25,
  0.2,
  0.15,
  0.1,
  0.08,
  0.05,
];
const MAX_DOWNSCALE_STEPS = 20;
const DOWNSCALE_FACTOR = 0.85;

const elements = {
  fileInput: document.querySelector("#file-input"),
  selectButtons: document.querySelectorAll('[data-select-file]'),
  fileInfo: document.querySelector("#file-info"),
  dropPrompt: document.querySelector("#drop-prompt"),
  dropOverlay: document.querySelector("#drop-overlay"),
  previewCanvas: document.querySelector("#preview-canvas"),
  previewImage: document.querySelector("#preview-image"),
  changeImageButton: document.querySelector("#change-image"),
  watermarkOverlay: document.querySelector("#watermark-overlay"),
  watermarkWrapper: document.querySelector("#watermark-wrapper"),
  watermarkText: document.querySelector("#watermark-text"),
  rotateHandle: document.querySelector("#rotate-handle"),
  colorPreview: document.querySelector("#color-preview"),
  colorSwatches: document.querySelectorAll("[data-color-swatch]"),
  controls: {
    watermark: document.querySelector("#watermark-input"),
    automatic: document.querySelector("#automatic-watermark"),
    font: document.querySelector("#font-select"),
    position: document.querySelector("#position-select"),
    size: document.querySelector("#size-select"),
    colorPicker: document.querySelector("#color-picker"),
    colorInput: document.querySelector("#color-input"),
    rotateRange: document.querySelector("#rotate-range"),
    rotateNumber: document.querySelector("#rotate-number"),
    opacityRange: document.querySelector("#opacity-range"),
    opacityNumber: document.querySelector("#opacity-number"),
    reset: document.querySelector("#reset-btn"),
    download: document.querySelector("#download-btn"),
  },
};

const dragState = {
  isDragging: false,
  currentX: 0,
  currentY: 0,
  offsetX: 0,
  offsetY: 0,
  startX: 0,
  startY: 0,
};

const rotationState = {
  isRotating: false,
  centerX: 0,
  centerY: 0,
};

const reader = new FileReader();
let hasImageLoaded = false;
let fileName = "";
let dragOverlayCounter = 0;
let automaticBackup = null;
let currentColor = "#0f172a";

reader.addEventListener("load", (event) => {
  elements.previewImage.src = event.target.result;
});

elements.previewImage.addEventListener("load", handleImageLoad);

function initialize() {
  bindEvents();
  resetWorkspace();
  applyTransform();
  updateRotationCenter();
}

function bindEvents() {
  elements.selectButtons.forEach((button) =>
    button.addEventListener("click", (event) => {
      event.preventDefault();
      elements.fileInput.click();
    }),
  );
  elements.fileInput.addEventListener("change", handleFileInputChange);

  elements.previewCanvas.addEventListener("dragover", preventDefault);
  elements.previewCanvas.addEventListener("drop", handleDrop);
  elements.dropPrompt.addEventListener("dragover", preventDefault);
  elements.dropPrompt.addEventListener("drop", handleDrop);
  elements.dropPrompt.addEventListener("click", (event) => {
    if (event.target.closest('[data-select-file]')) return;
    if (!hasImageLoaded) {
      elements.fileInput.click();
    }
  });
  elements.previewCanvas.addEventListener("click", (event) => {
    if (!hasImageLoaded) {
      event.preventDefault();
      elements.fileInput.click();
    }
  });

  document.addEventListener("dragenter", handleGlobalDragEnter);
  document.addEventListener("dragleave", handleGlobalDragLeave);
  document.addEventListener("dragover", preventDefault);
  document.addEventListener("drop", handleGlobalDrop);

  elements.controls.watermark.addEventListener("input", handleWatermarkInput);
  elements.controls.font.addEventListener("change", () => {
    elements.watermarkText.style.fontFamily = elements.controls.font.value;
    focusWatermark(true);
  });
  elements.controls.position.addEventListener("change", () => {
    applyPresetPosition(elements.controls.position.value);
  });
  elements.controls.size.addEventListener("change", () => {
    elements.watermarkText.style.fontSize = `${elements.controls.size.value}px`;
    applyTransform();
  });

  elements.controls.colorPicker.addEventListener("input", (event) => {
    applyColor(event.target.value);
  });
  elements.controls.colorInput.addEventListener("input", handleColorTextInput);
  elements.controls.colorInput.addEventListener("blur", () => {
    elements.controls.colorInput.value = currentColor;
  });
  elements.colorSwatches.forEach((swatch) =>
    swatch.addEventListener("click", (event) => {
      const color = event.currentTarget.getAttribute("data-color-swatch");
      applyColor(color);
    }),
  );

  elements.controls.rotateRange.addEventListener("input", (event) => {
    setRotation(event.target.value);
  });
  elements.controls.rotateNumber.addEventListener("input", (event) => {
    setRotation(event.target.value);
  });

  elements.controls.opacityRange.addEventListener("input", (event) => {
    setOpacity(event.target.value);
  });
  elements.controls.opacityNumber.addEventListener("input", (event) => {
    setOpacity(event.target.value);
  });

  elements.controls.automatic.addEventListener("change", toggleAutomaticWatermark);
  elements.controls.reset.addEventListener("click", resetWorkspace);
  elements.controls.download.addEventListener("click", downloadSnapshot);

  elements.previewCanvas.addEventListener("mousedown", startDrag);
  elements.previewCanvas.addEventListener("mousemove", moveDrag);
  elements.previewCanvas.addEventListener("mouseup", endDrag);
  elements.previewCanvas.addEventListener("mouseleave", endDrag);
  elements.previewCanvas.addEventListener("touchstart", startDrag, { passive: false });
  elements.previewCanvas.addEventListener("touchmove", moveDrag, { passive: false });
  elements.previewCanvas.addEventListener("touchend", endDrag);

  elements.rotateHandle.addEventListener("mousedown", startRotate);
  elements.rotateHandle.addEventListener("touchstart", startRotate, { passive: false });
  document.addEventListener("mousemove", rotateWatermark);
  document.addEventListener("touchmove", rotateWatermark, { passive: false });
  document.addEventListener("mouseup", stopRotate);
  document.addEventListener("touchend", stopRotate);

  window.addEventListener("resize", () => {
    updateImageSizing();
    updateRotationCenter();
    applyTransform();
  });

  document.addEventListener("mousedown", (event) => {
    if (!elements.watermarkOverlay.contains(event.target)) {
      focusWatermark(false);
    }
  });
  elements.watermarkWrapper.addEventListener("mousedown", () => focusWatermark(true));
}

function handleFileInputChange(event) {
  const [file] = event.target.files;
  if (!file) return;

  if (!processSelectedFile(file)) {
    event.target.value = "";
    return;
  }

  event.target.value = "";
}

function handleDrop(event) {
  event.preventDefault();
  hideDragOverlay();
  const file = getFileFromDataTransfer(event.dataTransfer);
  processSelectedFile(file);
}

function processSelectedFile(file) {
  if (!file) {
    return false;
  }

  if (!validateFileType(file)) {
    alert("Unsupported image format. Please use a JPG or PNG file.");
    return false;
  }

  if (file.size > MAX_FILE_SIZE) {
    alert("The maximum file size is 5 MB.");
    return false;
  }

  fileName = file.name;
  hasImageLoaded = false;
  elements.previewImage.style.opacity = "0";
  updateFileInfo(file.name, true);
  toggleDropPrompt(false);
  reader.readAsDataURL(file);
  elements.controls.download.disabled = true;

  return true;
}

function validateFileType(file) {
  if (SUPPORTED_TYPES.includes(file.type)) return true;
  return /\.(png|jpe?g)$/i.test(file.name);
}

function getFileFromDataTransfer(dataTransfer) {
  if (!dataTransfer) return null;
  if (dataTransfer.items) {
    for (const item of dataTransfer.items) {
      if (item.kind === "file") {
        return item.getAsFile();
      }
    }
  }

  if (dataTransfer.files && dataTransfer.files.length) {
    return dataTransfer.files[0];
  }
  return null;
}

function handleImageLoad() {
  hasImageLoaded = true;
  elements.previewImage.style.opacity = "1";
  elements.previewImage.alt = fileName ? `Preview ${fileName}` : "Image preview";
  updateImageSizing();
  resetTransform();
  applyPresetPosition(elements.controls.position.value || "center");
  updateDownloadAvailability();
  focusWatermark(true);
  if (elements.changeImageButton) {
    elements.changeImageButton.classList.remove("hidden");
  }
}

function updateImageSizing() {
  const image = elements.previewImage;
  const canvas = elements.previewCanvas;
  if (!image.naturalWidth || !image.naturalHeight) return;

  const widthRatio = canvas.offsetWidth / image.naturalWidth;
  const heightRatio = canvas.offsetHeight / image.naturalHeight;
  const ratio = Math.min(widthRatio, heightRatio);

  image.width = image.naturalWidth * ratio;
  image.height = image.naturalHeight * ratio;
}

function resetTransform() {
  dragState.currentX = 0;
  dragState.currentY = 0;
  dragState.offsetX = 0;
  dragState.offsetY = 0;
  applyTransform();
}

function applyTransform() {
  const rotation = Number(elements.controls.rotateRange.value || 0);
  elements.watermarkOverlay.style.transform = `translate(-50%, -50%) translate3d(${dragState.currentX}px, ${dragState.currentY}px, 0) rotate(${rotation}deg)`;
  updateRotationCenter();
}

function updateRotationCenter() {
  const rect = elements.watermarkWrapper.getBoundingClientRect();
  rotationState.centerX = rect.left + rect.width / 2;
  rotationState.centerY = rect.top + rect.height / 2;
}

function applyPresetPosition(position) {
  const canvasWidth = elements.previewCanvas.offsetWidth;
  const canvasHeight = elements.previewCanvas.offsetHeight;
  const overlayWidth = elements.watermarkWrapper.offsetWidth;
  const overlayHeight = elements.watermarkWrapper.offsetHeight;
  const halfCanvasWidth = canvasWidth / 2;
  const halfCanvasHeight = canvasHeight / 2;
  const margin = 32;

  let targetX = 0;
  let targetY = 0;

  switch (position) {
    case "top":
      targetY = -(halfCanvasHeight - overlayHeight / 2 - margin);
      break;
    case "top-left":
      targetX = -(halfCanvasWidth - overlayWidth / 2 - margin);
      targetY = -(halfCanvasHeight - overlayHeight / 2 - margin);
      break;
    case "top-right":
      targetX = halfCanvasWidth - overlayWidth / 2 - margin;
      targetY = -(halfCanvasHeight - overlayHeight / 2 - margin);
      break;
    case "center":
      targetX = 0;
      targetY = 0;
      break;
    case "center-left":
      targetX = -(halfCanvasWidth - overlayWidth / 2 - margin);
      break;
    case "center-right":
      targetX = halfCanvasWidth - overlayWidth / 2 - margin;
      break;
    case "bottom":
      targetY = halfCanvasHeight - overlayHeight / 2 - margin;
      break;
    case "bottom-left":
      targetX = -(halfCanvasWidth - overlayWidth / 2 - margin);
      targetY = halfCanvasHeight - overlayHeight / 2 - margin;
      break;
    case "bottom-right":
      targetX = halfCanvasWidth - overlayWidth / 2 - margin;
      targetY = halfCanvasHeight - overlayHeight / 2 - margin;
      break;
    default:
      break;
  }

  setDragPosition(targetX, targetY);
}

function setDragPosition(x, y) {
  const constrained = constrainPosition(x, y);
  dragState.currentX = constrained.x;
  dragState.currentY = constrained.y;
  dragState.offsetX = constrained.x;
  dragState.offsetY = constrained.y;
  applyTransform();
}

function constrainPosition(x, y) {
  const canvasWidth = elements.previewCanvas.offsetWidth;
  const canvasHeight = elements.previewCanvas.offsetHeight;
  const overlayWidth = elements.watermarkWrapper.offsetWidth;
  const overlayHeight = elements.watermarkWrapper.offsetHeight;

  const maxX = canvasWidth / 2 - overlayWidth / 2;
  const maxY = canvasHeight / 2 - overlayHeight / 2;

  return {
    x: clamp(x, -maxX, maxX),
    y: clamp(y, -maxY, maxY),
  };
}

function startDrag(event) {
  if (!hasImageLoaded) return;
  if (!isWatermarkTarget(event.target)) {
    focusWatermark(false);
    return;
  }

  event.preventDefault();
  const pointer = getPointer(event);
  dragState.isDragging = true;
  dragState.startX = pointer.x - dragState.offsetX;
  dragState.startY = pointer.y - dragState.offsetY;
  focusWatermark(true);
}

function moveDrag(event) {
  if (!dragState.isDragging) return;
  event.preventDefault();
  const pointer = getPointer(event);
  const newX = pointer.x - dragState.startX;
  const newY = pointer.y - dragState.startY;
  const constrained = constrainPosition(newX, newY);

  dragState.currentX = constrained.x;
  dragState.currentY = constrained.y;
  applyTransform();
}

function endDrag() {
  if (!dragState.isDragging) return;
  dragState.isDragging = false;
  dragState.offsetX = dragState.currentX;
  dragState.offsetY = dragState.currentY;
}

function startRotate(event) {
  if (!hasImageLoaded) return;
  event.preventDefault();
  rotationState.isRotating = true;
  updateRotationCenter();
  focusWatermark(true);
}

function rotateWatermark(event) {
  if (!rotationState.isRotating) return;
  event.preventDefault();
  const pointer = getPointer(event);
  const radians = Math.atan2(pointer.x - rotationState.centerX, pointer.y - rotationState.centerY);
  const degrees = radians * (180 / Math.PI) * -1;
  setRotation(Math.round(degrees));
}

function stopRotate() {
  rotationState.isRotating = false;
}

function handleWatermarkInput(event) {
  const value = event.target.value;
  elements.watermarkText.textContent = value;
}

function setRotation(value) {
  const rotation = clamp(Number(value) || 0, -180, 180);
  elements.controls.rotateRange.value = rotation;
  elements.controls.rotateNumber.value = rotation;
  applyTransform();
}

function setOpacity(value) {
  const opacity = clamp(Number(value) || 0, 0, 100);
  elements.controls.opacityRange.value = opacity;
  elements.controls.opacityNumber.value = opacity;
  elements.watermarkText.style.opacity = opacity / 100;
}

function toggleAutomaticWatermark(event) {
  const { checked } = event.target;

  if (checked) {
    if (!hasImageLoaded) {
      alert("Please add an image before enabling the automatic watermark.");
      elements.controls.automatic.checked = false;
      return;
    }

    automaticBackup = captureCurrentSettings();
    const now = new Date();
    const formatted = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "numeric",
      year: "numeric",
    }).format(now);

    const autoMessage = `Verification, ${formatted}`;
    elements.controls.watermark.value = autoMessage;
    elements.watermarkText.textContent = autoMessage;
    applyColor("#0f172a");
    setRotation(-15);
    setOpacity(30);
    elements.controls.font.value = "Times New Roman";
    elements.watermarkText.style.fontFamily = "Times New Roman";
    elements.controls.size.value = "36";
    elements.watermarkText.style.fontSize = "36px";
    elements.controls.position.value = "center";
    applyPresetPosition("center");
  } else if (automaticBackup) {
    restoreSettings(automaticBackup);
    automaticBackup = null;
  }
}

function captureCurrentSettings() {
  return {
    text: elements.controls.watermark.value,
    color: currentColor,
    rotation: elements.controls.rotateRange.value,
    opacity: elements.controls.opacityRange.value,
    font: elements.controls.font.value,
    size: elements.controls.size.value,
    position: {
      x: dragState.currentX,
      y: dragState.currentY,
      option: elements.controls.position.value,
    },
  };
}

function restoreSettings(settings) {
  elements.controls.watermark.value = settings.text;
  elements.watermarkText.textContent = settings.text;
  applyColor(settings.color);
  setRotation(settings.rotation);
  setOpacity(settings.opacity);
  elements.controls.font.value = settings.font;
  elements.watermarkText.style.fontFamily = settings.font;
  elements.controls.size.value = settings.size;
  elements.watermarkText.style.fontSize = `${settings.size}px`;
  elements.controls.position.value = settings.position.option;
  setDragPosition(settings.position.x, settings.position.y);
}

function resetWorkspace() {
  elements.controls.watermark.value = "";
  elements.watermarkText.textContent = "";
  elements.controls.font.value = "Times New Roman";
  elements.watermarkText.style.fontFamily = "Times New Roman";
  elements.controls.position.value = "center";
  elements.controls.size.value = "36";
  elements.watermarkText.style.fontSize = "36px";
  applyColor("#0f172a");
  setRotation(0);
  setOpacity(50);
  elements.controls.automatic.checked = false;
  automaticBackup = null;

  fileName = "";
  hasImageLoaded = false;
  elements.previewImage.removeAttribute("src");
  elements.previewImage.style.opacity = "0";
  updateFileInfo("No file selected", false);
  toggleDropPrompt(true);
  resetTransform();
  focusWatermark(false);
  updateDownloadAvailability();
  if (elements.changeImageButton) {
    elements.changeImageButton.classList.add("hidden");
  }
}

function downloadSnapshot() {
  if (!hasImageLoaded) {
    alert("Please add an image before downloading.");
    return;
  }

  elements.controls.download.disabled = true;
  renderWatermarkedImage()
    .then((blob) => {
      const baseName = fileName.replace(/\.[^/.]+$/, "");
      const filename = `${baseName || "watermark-identity"}-watermark.jpg`;
      triggerDownload(blob, filename);
    })
    .catch((error) => {
      console.error(error);
      alert("Failed to create the watermarked image. Please try again.");
    })
    .finally(() => {
      updateDownloadAvailability();
    });
}

function triggerDownload(blob, filename) {
  if (!blob) return;

  if (typeof window.navigator?.msSaveOrOpenBlob === "function") {
    window.navigator.msSaveOrOpenBlob(blob, filename);
    return;
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const supportsDownloadAttribute = typeof anchor.download !== "undefined";

  anchor.href = url;
  anchor.rel = "noopener";

  if (supportsDownloadAttribute) {
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, view: window }),
    );
    anchor.remove();
  } else {
    window.open(url, "_blank");
  }

  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function updateFileInfo(text, highlight) {
  elements.fileInfo.textContent = text;
  elements.fileInfo.classList.toggle("text-cyan-200", !!highlight);
  elements.fileInfo.classList.toggle("text-slate-400", !highlight);
  elements.fileInfo.classList.toggle("border-cyan-400/60", !!highlight);
  elements.fileInfo.classList.toggle("border-slate-700/60", !highlight);
}

function toggleDropPrompt(visible) {
  elements.dropPrompt.classList.toggle("hidden", !visible);
  elements.dropPrompt.classList.toggle("pointer-events-none", !visible);
}

function updateDownloadAvailability() {
  elements.controls.download.disabled = !hasImageLoaded;
}

function focusWatermark(isFocused) {
  elements.watermarkWrapper.classList.toggle("active", isFocused);
  elements.rotateHandle.classList.toggle("hidden", !isFocused || !hasImageLoaded);
}

async function renderWatermarkedImage() {
  const image = elements.previewImage;
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error("Image not ready");
  }

  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");

  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const text = elements.controls.watermark.value;
  if (text.trim() !== "") {
    context.save();

    const displayWidth = elements.previewCanvas.offsetWidth;
    const displayHeight = elements.previewCanvas.offsetHeight;
    const scaleX = canvas.width / displayWidth;
    const scaleY = canvas.height / displayHeight;

    const centerDisplayX = displayWidth / 2 + dragState.currentX;
    const centerDisplayY = displayHeight / 2 + dragState.currentY;
    const centerX = centerDisplayX * scaleX;
    const centerY = centerDisplayY * scaleY;

    const displayFontSize = parseFloat(window.getComputedStyle(elements.watermarkText).fontSize);
    const fontSize = displayFontSize * scaleX;
    const fontFamily = elements.controls.font.value;
    const rotationRadians = (Number(elements.controls.rotateRange.value || 0) * Math.PI) / 180;
    const opacity = Number(elements.controls.opacityRange.value || 0) / 100;

    context.translate(centerX, centerY);
    context.rotate(rotationRadians);
    context.font = `${fontSize}px ${fontFamily}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = currentColor;
    context.globalAlpha = opacity;

    const lines = text.split(/\n/);
    const lineHeight = fontSize * 1.25;
    lines.forEach((line, index) => {
      const offset = (index - (lines.length - 1) / 2) * lineHeight;
      context.fillText(line, 0, offset);
    });

    context.restore();
    context.globalAlpha = 1;
  }

  return exportCanvasUnderLimit(canvas);
}

async function exportCanvasUnderLimit(sourceCanvas) {
  let workingCanvas = sourceCanvas;
  let downscaleStep = 0;

  while (true) {
    const blob = await exportWithQualitySteps(workingCanvas);
    if (blob.size <= MAX_OUTPUT_SIZE) {
      return blob;
    }

    if (downscaleStep >= MAX_DOWNSCALE_STEPS && workingCanvas.width <= 1 && workingCanvas.height <= 1) {
      return blob;
    }

    const nextCanvas = downscaleCanvas(workingCanvas, DOWNSCALE_FACTOR);
    if (nextCanvas.width === workingCanvas.width && nextCanvas.height === workingCanvas.height) {
      return blob;
    }

    workingCanvas = nextCanvas;
    downscaleStep += 1;
  }
}

async function exportWithQualitySteps(canvas) {
  let smallestBlob = null;
  for (const quality of EXPORT_QUALITIES) {
    const blob = await exportCanvasBlob(canvas, quality);
    if (!smallestBlob || blob.size < smallestBlob.size) {
      smallestBlob = blob;
    }
    if (blob.size <= MAX_OUTPUT_SIZE) {
      return blob;
    }
  }
  return smallestBlob;
}

function exportCanvasBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    const handleBlob = (blob) => {
      if (!blob) {
        reject(new Error("Blob creation failed"));
        return;
      }
      resolve(blob);
    };

    if (typeof canvas.toBlob === "function") {
      canvas.toBlob((blob) => handleBlob(blob), EXPORT_MIME_TYPE, quality);
      return;
    }

    try {
      const dataUrl = canvas.toDataURL(EXPORT_MIME_TYPE, quality);
      handleBlob(dataURLToBlob(dataUrl));
    } catch (error) {
      reject(error);
    }
  });
}

function downscaleCanvas(canvas, factor) {
  const width = Math.max(1, Math.round(canvas.width * factor));
  const height = Math.max(1, Math.round(canvas.height * factor));
  const resizedCanvas = document.createElement("canvas");
  resizedCanvas.width = width;
  resizedCanvas.height = height;
  const context = resizedCanvas.getContext("2d");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, width, height);
  return resizedCanvas;
}

function dataURLToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(",");
  const mimeMatch = /data:(.*?);/.exec(header);
  const mime = mimeMatch ? mimeMatch[1] : EXPORT_MIME_TYPE;
  const binary = atob(base64);
  const length = binary.length;
  const array = new Uint8Array(length);
  for (let index = 0; index < length; index += 1) {
    array[index] = binary.charCodeAt(index);
  }
  return new Blob([array], { type: mime });
}

function handleGlobalDragEnter(event) {
  if (!isFileDrag(event)) return;
  dragOverlayCounter += 1;
  elements.dropOverlay.classList.remove("hidden");
}

function handleGlobalDragLeave(event) {
  if (!isFileDrag(event)) return;
  dragOverlayCounter = Math.max(0, dragOverlayCounter - 1);
  if (dragOverlayCounter === 0) {
    hideDragOverlay();
  }
}

function handleGlobalDrop(event) {
  if (!isFileDrag(event)) return;
  hideDragOverlay();
}

function hideDragOverlay() {
  dragOverlayCounter = 0;
  elements.dropOverlay.classList.add("hidden");
}

function isFileDrag(event) {
  if (!event.dataTransfer) return false;
  const types = event.dataTransfer.types;
  return types && (types.includes("Files") || types.contains?.("Files"));
}

function preventDefault(event) {
  event.preventDefault();
}

function isWatermarkTarget(target) {
  return target === elements.watermarkText || target === elements.watermarkWrapper;
}

function getPointer(event) {
  if (event.touches && event.touches[0]) {
    return { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }
  return { x: event.clientX, y: event.clientY };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function handleColorTextInput(event) {
  let value = event.target.value.trim();
  if (!value.startsWith("#")) {
    value = `#${value}`;
  }

  event.target.value = value;

  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value)) {
    const normalized = normalizeHex(value);
    applyColor(normalized);
  }
}

function applyColor(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) return;
  currentColor = normalized;
  elements.controls.colorPicker.value = normalized;
  elements.controls.colorInput.value = normalized;
  if (elements.colorPreview) {
    elements.colorPreview.style.backgroundColor = normalized;
  }
  elements.watermarkText.style.color = normalized;
  highlightActiveSwatch(normalized);
}

function normalizeHex(value) {
  if (!value) return null;
  const hex = value.trim().toLowerCase();
  if (!/^#?[0-9a-f]{3}([0-9a-f]{3})?$/.test(hex)) return null;
  const withoutHash = hex.startsWith("#") ? hex.slice(1) : hex;
  const expanded = withoutHash.length === 3
    ? withoutHash
        .split("")
        .map((char) => char + char)
        .join("")
    : withoutHash;
  return `#${expanded}`;
}

function highlightActiveSwatch(selectedHex) {
  const target = selectedHex.toLowerCase();
  elements.colorSwatches.forEach((swatch) => {
    const swatchColor = normalizeHex(swatch.getAttribute("data-color-swatch")) || "";
    const isActive = swatchColor === target;
    swatch.classList.toggle("color-swatch--active", isActive);
    swatch.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
}

initialize();
