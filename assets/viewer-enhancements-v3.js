const supportedImageTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

const mapRotationStorageKey = "battle-royale-map-quarter-turns";
let mapQuarterTurns = 0;
try {
  mapQuarterTurns = Number.parseInt(
    window.localStorage.getItem(mapRotationStorageKey) ?? "0",
    10,
  );
} catch {
  // Rotation still works for this page when persistent storage is unavailable.
}
if (!Number.isFinite(mapQuarterTurns)) {
  mapQuarterTurns = 0;
}
mapQuarterTurns = ((mapQuarterTurns % 4) + 4) % 4;

let updateFrame = 0;
let observedMapPanel;
let mapResizeObserver;

const currentFullscreenElement = () =>
  document.fullscreenElement ?? document.webkitFullscreenElement ?? null;

const getMapPanel = () => document.querySelector(".game-screen .map-panel");

const isMapFullscreen = (panel) =>
  Boolean(
    panel &&
    (currentFullscreenElement() === panel ||
      panel.classList.contains("is-fullscreen") ||
      panel.classList.contains("is-enhanced-fullscreen")),
  );

const clearMapLayout = (stage, image) => {
  Object.assign(stage.style, {
    position: "",
    left: "",
    top: "",
    width: "",
    height: "",
    marginLeft: "",
    marginTop: "",
    marginBottom: "",
    transform: "",
    transformOrigin: "",
  });
  Object.assign(image.style, {
    width: "",
    height: "",
    objectFit: "",
  });
};

const fitInside = (availableWidth, availableHeight, aspectRatio) => {
  if (availableWidth / availableHeight > aspectRatio) {
    return {
      width: availableHeight * aspectRatio,
      height: availableHeight,
    };
  }
  return {
    width: availableWidth,
    height: availableWidth / aspectRatio,
  };
};

const applyMapRotation = () => {
  const panel = getMapPanel();
  const stage = panel?.querySelector(".map-stage");
  const image = stage?.querySelector(".map-image");
  if (!panel || !stage || !image) {
    return;
  }

  if (image.dataset.mapRotationLoadBound !== "true") {
    image.dataset.mapRotationLoadBound = "true";
    image.addEventListener("load", scheduleMapUpdate);
  }

  if (!image.complete || !image.naturalWidth || !image.naturalHeight) {
    return;
  }

  const quarterTurns = ((mapQuarterTurns % 4) + 4) % 4;
  const angle = quarterTurns * 90;
  const sourceRatio = image.naturalWidth / image.naturalHeight;
  const turnsSideways = quarterTurns % 2 === 1;

  stage.dataset.mapRotation = String(quarterTurns);
  panel.classList.toggle("is-map-rotated", quarterTurns !== 0);
  clearMapLayout(stage, image);

  if (isMapFullscreen(panel)) {
    const availableWidth = Math.max(1, panel.clientWidth);
    const availableHeight = Math.max(1, panel.clientHeight);
    const displayedRatio = turnsSideways ? 1 / sourceRatio : sourceRatio;
    const displayed = fitInside(
      availableWidth,
      availableHeight,
      displayedRatio,
    );
    const sourceWidth = turnsSideways ? displayed.height : displayed.width;
    const sourceHeight = turnsSideways ? displayed.width : displayed.height;

    Object.assign(stage.style, {
      position: "absolute",
      left: "50%",
      top: "50%",
      width: `${sourceWidth}px`,
      height: `${sourceHeight}px`,
      marginLeft: `${-sourceWidth / 2}px`,
      marginTop: `${-sourceHeight / 2}px`,
      marginBottom: "0px",
      transform: `rotate(${angle}deg)`,
      transformOrigin: "center center",
    });
    Object.assign(image.style, {
      width: "100%",
      height: "100%",
      objectFit: "fill",
    });
    return;
  }

  if (quarterTurns === 0) {
    return;
  }

  if (quarterTurns === 2) {
    Object.assign(stage.style, {
      transform: "rotate(180deg)",
      transformOrigin: "center center",
    });
    return;
  }

  const panelStyle = getComputedStyle(panel);
  const contentWidth = Math.max(
    1,
    panel.clientWidth -
      Number.parseFloat(panelStyle.paddingLeft) -
      Number.parseFloat(panelStyle.paddingRight),
  );
  const sourceHeight = contentWidth;
  const sourceWidth = sourceHeight * sourceRatio;
  const extraHeight = Math.max(0, sourceWidth - sourceHeight);

  Object.assign(stage.style, {
    position: "relative",
    left: "50%",
    width: `${sourceWidth}px`,
    height: `${sourceHeight}px`,
    marginLeft: `${-sourceWidth / 2}px`,
    marginTop: `${extraHeight / 2}px`,
    marginBottom: `${extraHeight / 2}px`,
    transform: `rotate(${angle}deg)`,
    transformOrigin: "center center",
  });
  Object.assign(image.style, {
    width: "100%",
    height: "100%",
    objectFit: "fill",
  });
};

const createControlButton = (control, floating = false) => {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.mapControl = control;
  button.className = floating
    ? `map-float-button map-control-button map-${control}-button`
    : `dock-mini-button map-control-button map-${control}-button`;

  const icon = document.createElement("span");
  icon.className = "map-control-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = control === "rotate" ? "↻" : "⛶";
  button.append(icon);

  if (!floating) {
    const label = document.createElement("small");
    button.append(label);
  }

  return button;
};

const updateControlLabels = () => {
  const panel = getMapPanel();
  const fullscreen = isMapFullscreen(panel);
  const angle = mapQuarterTurns * 90;

  document.querySelectorAll('[data-map-control="rotate"]').forEach((button) => {
    button.setAttribute(
      "aria-label",
      `Rotate map 90 degrees clockwise. Current rotation: ${angle} degrees.`,
    );
    button.title = `Rotate map 90° clockwise (currently ${angle}°)`;
    const label = button.querySelector("small");
    if (label) {
      label.textContent = "Rotate 90°";
    }
  });

  document
    .querySelectorAll('[data-map-control="fullscreen"]')
    .forEach((button) => {
      const label = fullscreen ? "Exit full screen" : "Full screen";
      button.setAttribute("aria-label", label);
      button.title = label;
      const small = button.querySelector("small");
      if (small) {
        small.textContent = label;
      }
    });
};

const ensureWaveSurvivalLauncher = () => {
  const container = document.querySelector(
    ".setup-header-actions, .game-header-actions",
  );
  if (!container || container.querySelector(".wave-survival-launcher")) {
    return;
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "secondary-button wave-survival-launcher";
  button.textContent = "Wave Survival";
  button.addEventListener("click", () => {
    window.location.assign(new URL("./wave.html", document.baseURI));
  });
  container.prepend(button);
};

const ensureMapControls = () => {
  ensureWaveSurvivalLauncher();
  const panel = getMapPanel();
  if (!panel) {
    return;
  }

  if (document.body.classList.contains("map-enhanced-fullscreen-open")) {
    panel.classList.add("is-fullscreen", "is-enhanced-fullscreen");
  }

  const dock = panel.querySelector(".dock-mini-row");
  if (dock && !dock.querySelector('[data-map-control="rotate"]')) {
    dock.append(createControlButton("rotate"));
  }
  if (dock && !dock.querySelector('[data-map-control="fullscreen"]')) {
    dock.append(createControlButton("fullscreen"));
  }

  let floatingControls = panel.querySelector(".map-float-controls");
  if (!floatingControls && panel.classList.contains("is-enhanced-fullscreen")) {
    floatingControls = document.createElement("div");
    floatingControls.className =
      "map-float-controls map-enhancement-fallback-controls";
    panel.append(floatingControls);
  }
  if (
    floatingControls &&
    !floatingControls.querySelector('[data-map-control="rotate"]')
  ) {
    floatingControls.append(createControlButton("rotate", true));
  }
  if (
    floatingControls &&
    !floatingControls.querySelector('[data-map-control="fullscreen"]')
  ) {
    floatingControls.append(createControlButton("fullscreen", true));
  }

  if (observedMapPanel !== panel && "ResizeObserver" in window) {
    mapResizeObserver?.disconnect();
    observedMapPanel = panel;
    mapResizeObserver = new ResizeObserver(scheduleMapUpdate);
    mapResizeObserver.observe(panel);
  }

  updateControlLabels();
  applyMapRotation();
};

function scheduleMapUpdate() {
  if (updateFrame) {
    return;
  }
  updateFrame = window.requestAnimationFrame(() => {
    updateFrame = 0;
    ensureMapControls();
  });
}

const exitEnhancedFullscreen = () => {
  document.body.classList.remove("map-enhanced-fullscreen-open");
  const panel = getMapPanel();
  panel?.classList.remove("is-enhanced-fullscreen", "is-fullscreen");
  panel?.querySelector(".map-enhancement-fallback-controls")?.remove();
  scheduleMapUpdate();
};

const enterEnhancedFullscreen = (panel) => {
  document.body.classList.add("map-enhanced-fullscreen-open");
  panel.classList.add("is-fullscreen", "is-enhanced-fullscreen");
  scheduleMapUpdate();
};

const toggleMapFullscreen = async () => {
  const panel = getMapPanel();
  if (!panel) {
    return;
  }

  if (panel.classList.contains("is-enhanced-fullscreen")) {
    exitEnhancedFullscreen();
    return;
  }

  if (currentFullscreenElement() === panel) {
    const exit = document.exitFullscreen ?? document.webkitExitFullscreen;
    await exit?.call(document);
    return;
  }

  const request = panel.requestFullscreen ?? panel.webkitRequestFullscreen;
  if (request) {
    try {
      await request.call(panel);
      return;
    } catch {
      enterEnhancedFullscreen(panel);
      return;
    }
  }

  enterEnhancedFullscreen(panel);
};

/**
 * Let a keyboard paste replace the currently inspected grayscale death image.
 * The existing hidden input feeds the image into the recovered React state,
 * so it follows the same validation, persistence, and backup path as a swipe.
 */
document.addEventListener("paste", (event) => {
  const grayscaleDeathImage = document.querySelector(
    ".cell-viewer-image.is-defeated",
  );
  if (!grayscaleDeathImage || !event.clipboardData) {
    return;
  }

  const imageItem = Array.from(event.clipboardData.items).find(
    (item) => item.kind === "file" && supportedImageTypes.has(item.type),
  );
  const imageFile = imageItem?.getAsFile();
  const imageInput = document.querySelector(
    '.cell-viewer input[type="file"].visually-hidden-input',
  );

  if (!imageFile || !imageInput) {
    return;
  }

  const transfer = new DataTransfer();
  transfer.items.add(imageFile);
  imageInput.files = transfer.files;
  imageInput.dispatchEvent(new Event("change", { bubbles: true }));
  event.preventDefault();
});

document.addEventListener("click", (event) => {
  const target = event.target;
  const control =
    target instanceof Element ? target.closest("[data-map-control]") : null;
  if (!control) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  if (control.dataset.mapControl === "rotate") {
    mapQuarterTurns = (mapQuarterTurns + 1) % 4;
    try {
      window.localStorage.setItem(
        mapRotationStorageKey,
        String(mapQuarterTurns),
      );
    } catch {
      // Keep the rotation for this page even if storage is unavailable.
    }
    scheduleMapUpdate();
    return;
  }

  if (control.dataset.mapControl === "fullscreen") {
    void toggleMapFullscreen();
  }
});

document.addEventListener("fullscreenchange", scheduleMapUpdate);
document.addEventListener("webkitfullscreenchange", scheduleMapUpdate);
window.addEventListener("resize", scheduleMapUpdate);
window.addEventListener("orientationchange", scheduleMapUpdate);
window.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    document.body.classList.contains("map-enhanced-fullscreen-open")
  ) {
    exitEnhancedFullscreen();
  }
});

new MutationObserver(scheduleMapUpdate).observe(document.body, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ["class"],
});

scheduleMapUpdate();
