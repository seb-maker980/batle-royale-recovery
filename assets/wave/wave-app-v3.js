import {
  CHARACTER_FOLDERS,
  DEFAULT_SETTINGS,
  GLOBAL_FOLDERS,
  createFrame,
  getEffectiveFrames,
  getFolderDefinition,
  normalizeHead,
  normalizeSettings,
} from "./wave-config-v2.js";
import {
  getAllCharacterAssets,
  getCharacterAsset,
  getGlobalAssets,
  getWaveSettings,
  imageFileToDataUrl,
  loadBattleRoster,
  mutateCharacterAsset,
  mutateGlobalAssets,
  readClipboardImage,
  saveWaveSettings,
} from "./wave-storage-v2.js";
import { WaveGame } from "./wave-engine-v3.js";

const elements = {
  app: document.getElementById("wave-app"),
  views: new Map(
    [...document.querySelectorAll(".wave-view")].map((view) => [
      view.id.replace("wave-view-", ""),
      view,
    ]),
  ),
  tabs: [...document.querySelectorAll("[data-wave-view]")],
  openSettings: document.getElementById("wave-open-settings"),
  start: document.getElementById("wave-start"),
  includedCount: document.getElementById("wave-included-count"),
  openingCount: document.getElementById("wave-opening-count"),
  characterGrid: document.getElementById("wave-character-grid"),
  openEffects: document.getElementById("wave-open-effects"),
  settingsForm: document.getElementById("wave-settings-form"),
  resetSettings: document.getElementById("wave-reset-settings"),
  settingsStatus: document.getElementById("wave-settings-status"),

  libraryDialog: document.getElementById("wave-library-dialog"),
  libraryKicker: document.getElementById("wave-library-kicker"),
  libraryTitle: document.getElementById("wave-library-title"),
  folderTabs: document.getElementById("wave-folder-tabs"),
  folderTitle: document.getElementById("wave-folder-title"),
  folderDescription: document.getElementById("wave-folder-description"),
  frameUpload: document.getElementById("wave-frame-upload"),
  pasteFrame: document.getElementById("wave-paste-frame"),
  frameDropzone: document.getElementById("wave-frame-dropzone"),
  frameGrid: document.getElementById("wave-frame-grid"),
  libraryStatus: document.getElementById("wave-library-status"),

  calibrationDialog: document.getElementById("wave-calibration-dialog"),
  calibrationStage: document.getElementById("wave-calibration-stage"),
  calibrationImage: document.getElementById("wave-calibration-image"),
  calibrationMarker: document.getElementById("wave-calibration-marker"),
  calibrationRadius: document.getElementById("wave-calibration-radius"),
  saveCalibration: document.getElementById("wave-save-calibration"),

  gameScreen: document.getElementById("wave-game-screen"),
  canvasHost: document.getElementById("wave-canvas-host"),
  hudWave: document.getElementById("wave-hud-wave"),
  hudAlive: document.getElementById("wave-hud-alive"),
  hudHealth: document.getElementById("wave-hud-health"),
  damageFlash: document.getElementById("wave-damage-flash"),
  gameMessage: document.getElementById("wave-game-message"),
  pause: document.getElementById("wave-pause"),
  fullscreen: document.getElementById("wave-fullscreen"),
  launchOverlay: document.getElementById("wave-launch-overlay"),
  overlayTitle: document.getElementById("wave-overlay-title"),
  overlayCopy: document.getElementById("wave-overlay-copy"),
  enterArena: document.getElementById("wave-enter-arena"),
  exitGame: document.getElementById("wave-exit-game"),
};

const state = {
  roster: [],
  assets: new Map(),
  globalAssets: null,
  settings: { ...DEFAULT_SETTINGS },
  library: null,
  calibration: null,
  game: null,
  gameGeneration: 0,
  overlayMode: "ready",
  messageTimer: 0,
};

const MAX_FRAMES_PER_FOLDER = 60;
const MAX_CHARACTER_ART_BYTES = 80 * 1024 * 1024;

const cloneAsset = (asset) => ({
  ...asset,
  folders: Object.fromEntries(
    Object.entries(asset.folders).map(([key, frames]) => [
      key,
      frames.map((frame) => ({
        ...frame,
        head: frame.head ? { ...frame.head } : undefined,
      })),
    ]),
  ),
});

const captureLibraryContext = () =>
  state.library
    ? {
        global: state.library.global,
        characterId: state.library.characterId,
        folderKey: state.library.folderKey,
      }
    : null;

const contextMatchesCurrentLibrary = (context) =>
  Boolean(
    context &&
    state.library &&
    context.global === state.library.global &&
    context.characterId === state.library.characterId &&
    context.folderKey === state.library.folderKey,
  );

const assetForContext = (context) =>
  context.global ? state.globalAssets : state.assets.get(context.characterId);

const mutateAssetForContext = async (context, transform) => {
  const nextAsset = context.global
    ? await mutateGlobalAssets((current) => transform(cloneAsset(current)))
    : await mutateCharacterAsset(context.characterId, (current) =>
        transform(cloneAsset(current)),
      );
  if (context.global) {
    state.globalAssets = nextAsset;
  } else {
    state.assets.set(context.characterId, nextAsset);
  }
  return nextAsset;
};

const approximateAssetBytes = (asset) =>
  Object.values(asset.folders).reduce(
    (total, frames) =>
      total +
      frames.reduce(
        (folderTotal, frame) =>
          folderTotal + Math.ceil((frame.dataUrl?.length ?? 0) * 0.75),
        0,
      ),
    0,
  );

const setStatus = (element, message, error = false) => {
  element.textContent = message;
  element.style.color = error ? "var(--wave-red)" : "";
};

const showView = (name) => {
  for (const [viewName, view] of elements.views) {
    const active = viewName === name;
    view.hidden = !active;
    view.classList.toggle("is-active", active);
  }
  for (const tab of elements.tabs) {
    if (!tab.closest(".wave-tabs")) {
      continue;
    }
    tab.classList.toggle("is-active", tab.dataset.waveView === name);
  }
  if (name === "characters") {
    renderCharacters();
  }
  if (name === "settings") {
    populateSettings();
  }
  history.replaceState(null, "", `#${name}`);
};

const getAsset = (characterId) => state.assets.get(characterId);

const ensureAssets = async () => {
  const missing = state.roster.filter(
    (character) => !state.assets.has(character.id),
  );
  await Promise.all(
    missing.map(async (character) => {
      state.assets.set(character.id, await getCharacterAsset(character.id));
    }),
  );
};

const countCustomFrames = (asset) =>
  Object.values(asset?.folders ?? {}).reduce(
    (total, frames) => total + (Array.isArray(frames) ? frames.length : 0),
    0,
  );

const updateDashboard = () => {
  const included = state.roster.filter(
    (character) => getAsset(character.id)?.included !== false,
  ).length;
  elements.includedCount.textContent = String(included);
  elements.openingCount.textContent = String(state.settings.initialEnemies);
  elements.start.disabled = included === 0;
  elements.start.textContent = included
    ? "Start wave 1"
    : "Include at least one character";
};

const renderCharacters = () => {
  elements.characterGrid.replaceChildren();
  if (state.roster.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "No Battle Royale characters are available.";
    elements.characterGrid.append(empty);
    return;
  }

  for (const character of state.roster) {
    const asset = getAsset(character.id);
    const card = document.createElement("article");
    card.className = "wave-character-card";
    card.classList.toggle("is-excluded", asset?.included === false);

    const portrait = document.createElement("div");
    portrait.className = "wave-character-portrait";
    const image = document.createElement("img");
    image.src = character.portrait;
    image.alt = `${character.name} portrait`;
    portrait.append(image);

    const details = document.createElement("div");
    details.className = "wave-character-details";
    const heading = document.createElement("h3");
    heading.textContent = character.name;
    const summary = document.createElement("div");
    summary.className = "wave-character-summary";
    const customCount = countCustomFrames(asset);
    summary.textContent = customCount
      ? `${customCount} personal frame${customCount === 1 ? "" : "s"}`
      : "Using placeholders in every folder";

    const includeLabel = document.createElement("label");
    includeLabel.className = "wave-toggle";
    const include = document.createElement("input");
    include.type = "checkbox";
    include.checked = asset?.included !== false;
    include.addEventListener("change", async () => {
      const requested = include.checked;
      include.disabled = true;
      try {
        const nextAsset = await mutateCharacterAsset(
          character.id,
          (current) => {
            const next = cloneAsset(current);
            next.included = requested;
            return next;
          },
        );
        state.assets.set(character.id, nextAsset);
        card.classList.toggle("is-excluded", !requested);
        updateDashboard();
      } catch (error) {
        include.checked = !requested;
        console.error("Could not save the wave inclusion setting.", error);
      } finally {
        include.disabled = false;
      }
    });
    includeLabel.append(include, document.createTextNode("Include in waves"));

    const actions = document.createElement("div");
    actions.className = "wave-card-actions";
    const library = document.createElement("button");
    library.type = "button";
    library.className = "wave-button wave-button--secondary";
    library.textContent = "Wave library";
    library.addEventListener("click", () => openCharacterLibrary(character));
    actions.append(library);

    details.append(heading, summary, includeLabel, actions);
    card.append(portrait, details);
    elements.characterGrid.append(card);
  }
};

const folderDefinitions = () =>
  state.library?.global ? GLOBAL_FOLDERS : CHARACTER_FOLDERS;

const currentLibraryAsset = () =>
  state.library?.global
    ? state.globalAssets
    : getAsset(state.library?.characterId);

const currentFolderDefinition = () =>
  getFolderDefinition(state.library?.folderKey, state.library?.global);

const openCharacterLibrary = (character) => {
  state.library = {
    global: false,
    characterId: character.id,
    folderKey: CHARACTER_FOLDERS[0].key,
  };
  elements.libraryKicker.textContent = "Character library";
  elements.libraryTitle.textContent = character.name;
  renderLibrary();
  elements.libraryDialog.showModal();
};

const openEffectsLibrary = () => {
  state.library = {
    global: true,
    characterId: null,
    folderKey: GLOBAL_FOLDERS[0].key,
  };
  elements.libraryKicker.textContent = "Shared effects";
  elements.libraryTitle.textContent = "Blood effects";
  renderLibrary();
  elements.libraryDialog.showModal();
};

const renderFolderTabs = () => {
  elements.folderTabs.replaceChildren();
  for (const definition of folderDefinitions()) {
    const button = document.createElement("button");
    button.type = "button";
    button.role = "tab";
    button.textContent = definition.label;
    button.classList.toggle(
      "is-active",
      definition.key === state.library.folderKey,
    );
    button.setAttribute(
      "aria-selected",
      String(definition.key === state.library.folderKey),
    );
    button.addEventListener("click", () => {
      state.library.folderKey = definition.key;
      renderLibrary();
    });
    elements.folderTabs.append(button);
  }
};

const positionThumbnailHeadMarker = (preview, image, marker, head) => {
  const update = () => {
    const previewRectangle = preview.getBoundingClientRect();
    const imageRectangle = image.getBoundingClientRect();
    if (!imageRectangle.width || !imageRectangle.height) {
      return;
    }
    const left =
      imageRectangle.left -
      previewRectangle.left +
      head.x * imageRectangle.width;
    const top =
      imageRectangle.top -
      previewRectangle.top +
      head.y * imageRectangle.height;
    marker.style.left = `${left}px`;
    marker.style.top = `${top}px`;
    marker.style.width = `${head.radius * 2 * imageRectangle.width}px`;
    marker.style.height = `${head.radius * 2 * imageRectangle.height}px`;
    marker.style.transform = "translate(-50%, -50%)";
  };
  image.addEventListener("load", update, { once: true });
  requestAnimationFrame(update);
};

const moveFrame = async (frameId, direction) => {
  const context = captureLibraryContext();
  if (!context) {
    return;
  }
  try {
    await mutateAssetForContext(context, (nextAsset) => {
      const frames = nextAsset.folders[context.folderKey];
      const index = frames.findIndex((frame) => frame.id === frameId);
      const destination = index + direction;
      if (index >= 0 && destination >= 0 && destination < frames.length) {
        [frames[index], frames[destination]] = [
          frames[destination],
          frames[index],
        ];
      }
      return nextAsset;
    });
    if (contextMatchesCurrentLibrary(context)) {
      renderLibraryFrames();
    }
  } catch (error) {
    setStatus(
      elements.libraryStatus,
      "The frame order could not be saved.",
      true,
    );
    console.error(error);
  }
};

const deleteFrame = async (frameId) => {
  const context = captureLibraryContext();
  if (!context) {
    return;
  }
  try {
    await mutateAssetForContext(context, (nextAsset) => {
      nextAsset.folders[context.folderKey] = nextAsset.folders[
        context.folderKey
      ].filter((frame) => frame.id !== frameId);
      return nextAsset;
    });
    if (contextMatchesCurrentLibrary(context)) {
      renderLibraryFrames();
    }
    renderCharacters();
  } catch (error) {
    setStatus(elements.libraryStatus, "The frame could not be deleted.", true);
    console.error(error);
  }
};

const openCalibration = (frame) => {
  state.calibration = {
    context: captureLibraryContext(),
    frameId: frame.id,
    dataUrl: frame.dataUrl,
    head: normalizeHead(frame.head),
  };
  elements.calibrationImage.src = frame.dataUrl;
  elements.calibrationRadius.value = String(state.calibration.head.radius);
  elements.calibrationDialog.showModal();
  requestAnimationFrame(updateCalibrationMarker);
};

const updateCalibrationMarker = () => {
  if (!state.calibration) {
    return;
  }
  const stageRectangle = elements.calibrationStage.getBoundingClientRect();
  const imageRectangle = elements.calibrationImage.getBoundingClientRect();
  if (!imageRectangle.width || !imageRectangle.height) {
    return;
  }
  const { head } = state.calibration;
  const left =
    imageRectangle.left - stageRectangle.left + head.x * imageRectangle.width;
  const top =
    imageRectangle.top - stageRectangle.top + head.y * imageRectangle.height;
  elements.calibrationMarker.style.left = `${left}px`;
  elements.calibrationMarker.style.top = `${top}px`;
  elements.calibrationMarker.style.width = `${head.radius * 2 * imageRectangle.width}px`;
  elements.calibrationMarker.style.height = `${head.radius * 2 * imageRectangle.height}px`;
  elements.calibrationMarker.style.transform = "translate(-50%, -50%)";
};

const renderLibraryFrames = () => {
  const asset = currentLibraryAsset();
  const definition = currentFolderDefinition();
  const customFrames = asset.folders[definition.key] ?? [];
  const frames = getEffectiveFrames(asset, definition);
  elements.frameGrid.replaceChildren();

  for (const [index, frame] of frames.entries()) {
    const card = document.createElement("article");
    card.className = "wave-frame-card";
    const preview = document.createElement("div");
    preview.className = "wave-frame-preview";
    const image = document.createElement("img");
    image.src = frame.dataUrl;
    image.alt = frame.name;
    preview.append(image);

    if (!state.library.global && frame.head) {
      const marker = document.createElement("span");
      marker.className = "wave-frame-head-marker";
      preview.append(marker);
      positionThumbnailHeadMarker(
        preview,
        image,
        marker,
        normalizeHead(frame.head),
      );
    }

    const metadata = document.createElement("div");
    metadata.className = "wave-frame-meta";
    const name = document.createElement("strong");
    name.textContent = frame.name;
    const detail = document.createElement("small");
    detail.textContent = frame.placeholder
      ? "Built-in placeholder"
      : `Frame ${index + 1} of ${customFrames.length}`;
    metadata.append(name, detail);

    if (!frame.placeholder) {
      const actions = document.createElement("div");
      actions.className = "wave-frame-actions";
      const up = document.createElement("button");
      up.type = "button";
      up.textContent = "↑";
      up.title = "Move earlier";
      up.disabled = index === 0;
      up.addEventListener("click", () => void moveFrame(frame.id, -1));
      const down = document.createElement("button");
      down.type = "button";
      down.textContent = "↓";
      down.title = "Move later";
      down.disabled = index === customFrames.length - 1;
      down.addEventListener("click", () => void moveFrame(frame.id, 1));
      actions.append(up, down);

      if (!state.library.global) {
        const calibrate = document.createElement("button");
        calibrate.type = "button";
        calibrate.textContent = "Calibrate";
        calibrate.addEventListener("click", () => openCalibration(frame));
        actions.append(calibrate);
      }

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.addEventListener("click", () => void deleteFrame(frame.id));
      actions.append(remove);
      metadata.append(actions);
    }

    card.append(preview, metadata);
    elements.frameGrid.append(card);
  }
};

const renderLibrary = () => {
  renderFolderTabs();
  const definition = currentFolderDefinition();
  elements.folderTitle.textContent = definition.label;
  elements.folderDescription.textContent = definition.description;
  elements.frameUpload.value = "";
  setStatus(elements.libraryStatus, "");
  renderLibraryFrames();
};

const addImageEntries = async (context, entries) =>
  mutateAssetForContext(context, (nextAsset) => {
    const definition = getFolderDefinition(context.folderKey, context.global);
    const frames = nextAsset.folders[context.folderKey];
    if (frames.length + entries.length > MAX_FRAMES_PER_FOLDER) {
      throw new Error(
        `A folder can contain at most ${MAX_FRAMES_PER_FOLDER} personal frames.`,
      );
    }
    const previous = frames[frames.length - 1];
    const fallbackHead =
      previous?.head ?? definition.placeholders[0]?.head ?? undefined;
    for (const entry of entries) {
      frames.push(
        createFrame({
          name: entry.name,
          dataUrl: entry.dataUrl,
          head: fallbackHead,
        }),
      );
    }
    if (approximateAssetBytes(nextAsset) > MAX_CHARACTER_ART_BYTES) {
      throw new Error(
        "This library would exceed the 80 MB personal artwork limit.",
      );
    }
    return nextAsset;
  });

const addFiles = async (files) => {
  const context = captureLibraryContext();
  const images = [...files].filter((file) => file.type.startsWith("image/"));
  if (!context || images.length === 0) {
    setStatus(
      elements.libraryStatus,
      "No supported images were selected.",
      true,
    );
    return;
  }
  const current = assetForContext(context);
  const existingFrames = current.folders[context.folderKey];
  if (existingFrames.length + images.length > MAX_FRAMES_PER_FOLDER) {
    setStatus(
      elements.libraryStatus,
      `A folder can contain at most ${MAX_FRAMES_PER_FOLDER} personal frames.`,
      true,
    );
    return;
  }
  const existingBytes = approximateAssetBytes(current);
  const incomingBytes = images.reduce((total, file) => total + file.size, 0);
  if (existingBytes + incomingBytes > MAX_CHARACTER_ART_BYTES) {
    setStatus(
      elements.libraryStatus,
      "These files would exceed the 80 MB personal artwork limit.",
      true,
    );
    return;
  }
  setStatus(
    elements.libraryStatus,
    `Importing ${images.length} image${images.length === 1 ? "" : "s"}…`,
  );
  try {
    const entries = [];
    let convertedBytes = existingBytes;
    for (const file of images) {
      const dataUrl = await imageFileToDataUrl(file);
      convertedBytes += Math.ceil(dataUrl.length * 0.75);
      if (convertedBytes > MAX_CHARACTER_ART_BYTES) {
        throw new Error(
          "These files would exceed the 80 MB personal artwork limit.",
        );
      }
      entries.push({
        dataUrl,
        name: file.name,
      });
    }
    await addImageEntries(context, entries);
    if (contextMatchesCurrentLibrary(context)) {
      setStatus(elements.libraryStatus, "Frames saved locally.");
      renderLibraryFrames();
    }
    renderCharacters();
  } catch (error) {
    if (contextMatchesCurrentLibrary(context)) {
      setStatus(
        elements.libraryStatus,
        error instanceof Error
          ? error.message
          : "The images could not be imported.",
        true,
      );
    }
  }
};

const pasteImage = async () => {
  const context = captureLibraryContext();
  if (!context) {
    return;
  }
  setStatus(elements.libraryStatus, "Reading the clipboard…");
  try {
    const dataUrl = await readClipboardImage();
    await addImageEntries(context, [
      {
        dataUrl,
        name: `Pasted ${new Date().toLocaleTimeString()}`,
      },
    ]);
    if (contextMatchesCurrentLibrary(context)) {
      setStatus(elements.libraryStatus, "Clipboard image saved locally.");
      renderLibraryFrames();
    }
    renderCharacters();
  } catch (error) {
    if (contextMatchesCurrentLibrary(context)) {
      setStatus(
        elements.libraryStatus,
        error instanceof Error
          ? error.message
          : "The clipboard image could not be read.",
        true,
      );
    }
  }
};

const populateSettings = () => {
  for (const [name, value] of Object.entries(state.settings)) {
    const input = elements.settingsForm.elements.namedItem(name);
    if (input) {
      input.value = String(value);
    }
  }
};

const readSettingsForm = () => {
  const values = {};
  for (const name of Object.keys(DEFAULT_SETTINGS)) {
    const input = elements.settingsForm.elements.namedItem(name);
    values[name] = input.valueAsNumber;
  }
  return normalizeSettings(values);
};

const prepareGameCharacters = () =>
  state.roster
    .filter((character) => getAsset(character.id)?.included !== false)
    .map((character) => {
      const asset = getAsset(character.id);
      return {
        ...character,
        frames: Object.fromEntries(
          CHARACTER_FOLDERS.map((definition) => [
            definition.key,
            getEffectiveFrames(asset, definition),
          ]),
        ),
      };
    });

const prepareGlobalFrames = () =>
  Object.fromEntries(
    GLOBAL_FOLDERS.map((definition) => [
      definition.key,
      getEffectiveFrames(state.globalAssets, definition),
    ]),
  );

const updateHud = ({ wave, alive, health }) => {
  elements.hudWave.textContent = String(wave);
  elements.hudAlive.textContent = String(alive);
  elements.hudHealth.textContent = String(Math.round(health));
};

const showGameMessage = (message, seconds = 1) => {
  window.clearTimeout(state.messageTimer);
  elements.gameMessage.textContent = message;
  state.messageTimer = window.setTimeout(() => {
    elements.gameMessage.textContent = "";
  }, seconds * 1000);
};

const showOverlay = ({ title, copy, action, mode }) => {
  state.overlayMode = mode;
  elements.overlayTitle.textContent = title;
  elements.overlayCopy.textContent = copy;
  elements.enterArena.textContent = action;
  elements.enterArena.disabled = mode === "loading";
  elements.launchOverlay.hidden = false;
};

const startGame = async () => {
  const characters = prepareGameCharacters();
  if (characters.length === 0) {
    showView("characters");
    return;
  }

  const generation = ++state.gameGeneration;
  state.game?.dispose();
  state.game = null;
  elements.app.hidden = true;
  elements.gameScreen.hidden = false;
  showOverlay({
    title: "Loading artwork",
    copy: "Preparing your character libraries and arena…",
    action: "Loading…",
    mode: "loading",
  });
  updateHud({ wave: 1, alive: 0, health: state.settings.playerHealth });

  try {
    const game = new WaveGame({
      host: elements.canvasHost,
      settings: state.settings,
      characters,
      globalFrames: prepareGlobalFrames(),
      callbacks: {
        onHud: updateHud,
        onMessage: showGameMessage,
        onDamage: () => {
          elements.damageFlash.classList.add("is-active");
          window.setTimeout(
            () => elements.damageFlash.classList.remove("is-active"),
            130,
          );
        },
        onPause: () =>
          showOverlay({
            title: "Paused",
            copy: "Resume when you are ready.",
            action: "Resume",
            mode: "paused",
          }),
        onGameOver: ({ wave }) =>
          showOverlay({
            title: "Run ended",
            copy: `You reached wave ${wave}. Corpses remain until this run is reset.`,
            action: "Restart run",
            mode: "gameover",
          }),
      },
    });
    state.game = game;
    const initialized = await game.initialize();
    if (
      !initialized ||
      generation !== state.gameGeneration ||
      state.game !== game ||
      game.disposed
    ) {
      game.dispose();
      return;
    }
    showOverlay({
      title: "Ready",
      copy: "Enter the arena. Headshots are fatal; body shots only stagger.",
      action: "Enter arena",
      mode: "ready",
    });
  } catch (error) {
    if (generation !== state.gameGeneration) {
      return;
    }
    console.error(error);
    showOverlay({
      title: "Could not start",
      copy:
        error instanceof Error
          ? error.message
          : "The Wave Survival mode could not be loaded.",
      action: "Try again",
      mode: "gameover",
    });
  }
};

const exitGame = () => {
  state.gameGeneration += 1;
  state.game?.dispose();
  state.game = null;
  elements.gameScreen.hidden = true;
  elements.app.hidden = false;
  elements.launchOverlay.hidden = false;
  showView("home");
};

const toggleGameFullscreen = async () => {
  const fullscreenElement =
    document.fullscreenElement ?? document.webkitFullscreenElement;
  if (fullscreenElement === elements.gameScreen) {
    const exit = document.exitFullscreen ?? document.webkitExitFullscreen;
    await exit?.call(document);
    return;
  }
  const request =
    elements.gameScreen.requestFullscreen ??
    elements.gameScreen.webkitRequestFullscreen;
  try {
    await request?.call(elements.gameScreen);
  } catch {
    // Mobile browsers may provide their own full-screen presentation.
  }
};

const bindEvents = () => {
  for (const input of elements.settingsForm.querySelectorAll(
    'input[type="number"]',
  )) {
    input.required = true;
  }

  for (const trigger of elements.tabs) {
    trigger.addEventListener("click", () => showView(trigger.dataset.waveView));
  }
  elements.openSettings.addEventListener("click", () => showView("settings"));
  elements.start.addEventListener("click", () => void startGame());
  elements.openEffects.addEventListener("click", openEffectsLibrary);

  elements.frameUpload.addEventListener("change", (event) => {
    void addFiles(event.target.files ?? []);
    event.target.value = "";
  });
  elements.pasteFrame.addEventListener("click", () => void pasteImage());

  for (const type of ["dragenter", "dragover"]) {
    elements.frameDropzone.addEventListener(type, (event) => {
      event.preventDefault();
      elements.frameDropzone.classList.add("is-dragging");
    });
  }
  for (const type of ["dragleave", "drop"]) {
    elements.frameDropzone.addEventListener(type, (event) => {
      event.preventDefault();
      elements.frameDropzone.classList.remove("is-dragging");
    });
  }
  elements.frameDropzone.addEventListener("drop", (event) => {
    void addFiles(event.dataTransfer?.files ?? []);
  });

  document.addEventListener("paste", (event) => {
    if (!elements.libraryDialog.open || !event.clipboardData) {
      return;
    }
    const files = [...event.clipboardData.items]
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (files.length) {
      event.preventDefault();
      void addFiles(files);
    }
  });

  elements.calibrationStage.addEventListener("click", (event) => {
    if (!state.calibration) {
      return;
    }
    const imageRectangle = elements.calibrationImage.getBoundingClientRect();
    if (
      event.clientX < imageRectangle.left ||
      event.clientX > imageRectangle.right ||
      event.clientY < imageRectangle.top ||
      event.clientY > imageRectangle.bottom
    ) {
      return;
    }
    state.calibration.head.x = clamp(
      (event.clientX - imageRectangle.left) / imageRectangle.width,
      0,
      1,
    );
    state.calibration.head.y = clamp(
      (event.clientY - imageRectangle.top) / imageRectangle.height,
      0,
      1,
    );
    updateCalibrationMarker();
  });
  elements.calibrationImage.addEventListener("load", updateCalibrationMarker);
  elements.calibrationRadius.addEventListener("input", () => {
    if (!state.calibration) {
      return;
    }
    state.calibration.head.radius = Number(elements.calibrationRadius.value);
    updateCalibrationMarker();
  });
  elements.saveCalibration.addEventListener("click", async () => {
    if (!state.calibration) {
      return;
    }
    const calibration = {
      ...state.calibration,
      context: { ...state.calibration.context },
      head: normalizeHead(state.calibration.head),
    };
    try {
      await mutateAssetForContext(calibration.context, (nextAsset) => {
        const frame = nextAsset.folders[calibration.context.folderKey].find(
          (candidate) => candidate.id === calibration.frameId,
        );
        if (!frame) {
          throw new Error("The frame no longer exists.");
        }
        frame.head = calibration.head;
        return nextAsset;
      });
      state.calibration = null;
      elements.calibrationDialog.close();
      if (contextMatchesCurrentLibrary(calibration.context)) {
        renderLibraryFrames();
      }
    } catch (error) {
      console.error("Could not save head calibration.", error);
    }
  });
  window.addEventListener("resize", () => {
    if (elements.calibrationDialog.open) {
      updateCalibrationMarker();
    }
  });

  elements.settingsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const nextSettings = readSettingsForm();
    try {
      await saveWaveSettings(nextSettings);
      state.settings = nextSettings;
      populateSettings();
      updateDashboard();
      setStatus(elements.settingsStatus, "Settings saved locally.");
    } catch (error) {
      setStatus(elements.settingsStatus, "Settings could not be saved.", true);
      console.error(error);
    }
  });
  elements.resetSettings.addEventListener("click", async () => {
    const nextSettings = { ...DEFAULT_SETTINGS };
    try {
      await saveWaveSettings(nextSettings);
      state.settings = nextSettings;
      populateSettings();
      updateDashboard();
      setStatus(elements.settingsStatus, "Defaults restored.");
    } catch (error) {
      setStatus(elements.settingsStatus, "Defaults could not be saved.", true);
      console.error(error);
    }
  });

  elements.enterArena.addEventListener("click", () => {
    if (state.overlayMode === "loading") {
      return;
    }
    if (state.overlayMode === "gameover") {
      void startGame();
      return;
    }
    elements.launchOverlay.hidden = true;
    state.game?.resume({ requestPointer: true });
  });
  elements.pause.addEventListener("click", () => {
    state.game?.setPaused(true);
    showOverlay({
      title: "Paused",
      copy: "Resume when you are ready.",
      action: "Resume",
      mode: "paused",
    });
  });
  elements.exitGame.addEventListener("click", exitGame);
  elements.fullscreen.addEventListener(
    "click",
    () => void toggleGameFullscreen(),
  );
};

const initialize = async () => {
  bindEvents();
  try {
    [state.roster, state.assets, state.globalAssets, state.settings] =
      await Promise.all([
        loadBattleRoster(),
        getAllCharacterAssets(),
        getGlobalAssets(),
        getWaveSettings(),
      ]);
    await ensureAssets();
    populateSettings();
    renderCharacters();
    updateDashboard();
    const requestedView = location.hash.slice(1);
    showView(elements.views.has(requestedView) ? requestedView : "home");
  } catch (error) {
    console.error(error);
    elements.start.disabled = true;
    elements.start.textContent = "Local storage unavailable";
  }
};

const clamp = (value, minimum, maximum) =>
  Math.min(maximum, Math.max(minimum, value));

void initialize();
