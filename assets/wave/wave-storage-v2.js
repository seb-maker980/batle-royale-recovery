import {
  CHARACTER_FOLDERS,
  GLOBAL_FOLDERS,
  createCharacterAsset,
  createFolderMap,
  createGlobalAssets,
  normalizeHead,
  normalizeSettings,
} from "./wave-config-v2.js";

const WAVE_DB_NAME = "wave-survival-local";
const WAVE_DB_VERSION = 1;
const BATTLE_DB_NAME = "battle-royale-local";
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 4096;
const MAX_IMAGE_PIXELS = 12_000_000;
const SUPPORTED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const requestResult = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const transactionDone = (transaction) =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });

let waveDatabasePromise;
const openWaveDatabase = () => {
  if (waveDatabasePromise) {
    return waveDatabasePromise;
  }
  waveDatabasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(WAVE_DB_NAME, WAVE_DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("characterAssets")) {
        database.createObjectStore("characterAssets", {
          keyPath: "characterId",
        });
      }
      if (!database.objectStoreNames.contains("globalAssets")) {
        database.createObjectStore("globalAssets", { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains("settings")) {
        database.createObjectStore("settings", { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return waveDatabasePromise;
};

const normalizeFolders = (folders, definitions) => {
  const result = createFolderMap(definitions);
  for (const { key } of definitions) {
    if (!Array.isArray(folders?.[key])) {
      continue;
    }
    result[key] = folders[key]
      .filter((frame) => frame && typeof frame.dataUrl === "string")
      .map((frame) => ({
        ...frame,
        id:
          frame.id ??
          globalThis.crypto?.randomUUID?.() ??
          `frame-${Date.now()}-${Math.random()}`,
        name: String(frame.name || "Frame"),
        head: normalizeHead(frame.head),
      }));
  }
  return result;
};

export const getCharacterAsset = async (characterId) => {
  const database = await openWaveDatabase();
  const transaction = database.transaction("characterAssets", "readonly");
  const value = await requestResult(
    transaction.objectStore("characterAssets").get(characterId),
  );
  await transactionDone(transaction);
  if (!value) {
    return createCharacterAsset(characterId);
  }
  return {
    ...createCharacterAsset(characterId),
    ...value,
    characterId,
    included: value.included !== false,
    folders: normalizeFolders(value.folders, CHARACTER_FOLDERS),
  };
};

export const getAllCharacterAssets = async () => {
  const database = await openWaveDatabase();
  const transaction = database.transaction("characterAssets", "readonly");
  const values = await requestResult(
    transaction.objectStore("characterAssets").getAll(),
  );
  await transactionDone(transaction);
  return new Map(
    values.map((value) => [
      value.characterId,
      {
        ...createCharacterAsset(value.characterId),
        ...value,
        included: value.included !== false,
        folders: normalizeFolders(value.folders, CHARACTER_FOLDERS),
      },
    ]),
  );
};

export const saveCharacterAsset = async (asset) => {
  const database = await openWaveDatabase();
  const transaction = database.transaction("characterAssets", "readwrite");
  transaction.objectStore("characterAssets").put({
    ...asset,
    folders: normalizeFolders(asset.folders, CHARACTER_FOLDERS),
    updatedAt: Date.now(),
  });
  await transactionDone(transaction);
};

export const mutateCharacterAsset = async (characterId, transform) => {
  const database = await openWaveDatabase();
  const transaction = database.transaction("characterAssets", "readwrite");
  const store = transaction.objectStore("characterAssets");
  let result;
  await new Promise((resolve, reject) => {
    const request = store.get(characterId);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      try {
        const value = request.result;
        const current = value
          ? {
              ...createCharacterAsset(characterId),
              ...value,
              characterId,
              included: value.included !== false,
              folders: normalizeFolders(value.folders, CHARACTER_FOLDERS),
            }
          : createCharacterAsset(characterId);
        result = transform(current);
        store.put({
          ...result,
          characterId,
          folders: normalizeFolders(result.folders, CHARACTER_FOLDERS),
          updatedAt: Date.now(),
        });
        resolve();
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
  });
  await transactionDone(transaction);
  return {
    ...result,
    characterId,
    folders: normalizeFolders(result.folders, CHARACTER_FOLDERS),
  };
};

export const getGlobalAssets = async () => {
  const database = await openWaveDatabase();
  const transaction = database.transaction("globalAssets", "readonly");
  const value = await requestResult(
    transaction.objectStore("globalAssets").get("global"),
  );
  await transactionDone(transaction);
  if (!value) {
    return createGlobalAssets();
  }
  return {
    ...createGlobalAssets(),
    ...value,
    id: "global",
    folders: normalizeFolders(value.folders, GLOBAL_FOLDERS),
  };
};

export const saveGlobalAssets = async (asset) => {
  const database = await openWaveDatabase();
  const transaction = database.transaction("globalAssets", "readwrite");
  transaction.objectStore("globalAssets").put({
    ...asset,
    id: "global",
    folders: normalizeFolders(asset.folders, GLOBAL_FOLDERS),
    updatedAt: Date.now(),
  });
  await transactionDone(transaction);
};

export const mutateGlobalAssets = async (transform) => {
  const database = await openWaveDatabase();
  const transaction = database.transaction("globalAssets", "readwrite");
  const store = transaction.objectStore("globalAssets");
  let result;
  await new Promise((resolve, reject) => {
    const request = store.get("global");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      try {
        const value = request.result;
        const current = value
          ? {
              ...createGlobalAssets(),
              ...value,
              id: "global",
              folders: normalizeFolders(value.folders, GLOBAL_FOLDERS),
            }
          : createGlobalAssets();
        result = transform(current);
        store.put({
          ...result,
          id: "global",
          folders: normalizeFolders(result.folders, GLOBAL_FOLDERS),
          updatedAt: Date.now(),
        });
        resolve();
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
  });
  await transactionDone(transaction);
  return {
    ...result,
    id: "global",
    folders: normalizeFolders(result.folders, GLOBAL_FOLDERS),
  };
};

export const getWaveSettings = async () => {
  const database = await openWaveDatabase();
  const transaction = database.transaction("settings", "readonly");
  const value = await requestResult(
    transaction.objectStore("settings").get("settings"),
  );
  await transactionDone(transaction);
  return normalizeSettings(value?.values);
};

export const saveWaveSettings = async (settings) => {
  const database = await openWaveDatabase();
  const transaction = database.transaction("settings", "readwrite");
  transaction.objectStore("settings").put({
    id: "settings",
    values: normalizeSettings(settings),
    updatedAt: Date.now(),
  });
  await transactionDone(transaction);
};

const openExistingBattleDatabase = async () => {
  if (typeof indexedDB.databases === "function") {
    const databases = await indexedDB.databases();
    if (!databases.some((database) => database.name === BATTLE_DB_NAME)) {
      return null;
    }
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(BATTLE_DB_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const readStore = async (database, storeName, key) => {
  if (!database.objectStoreNames.contains(storeName)) {
    return key === undefined ? [] : undefined;
  }
  const transaction = database.transaction(storeName, "readonly");
  const store = transaction.objectStore(storeName);
  const value = await requestResult(
    key === undefined ? store.getAll() : store.get(key),
  );
  await transactionDone(transaction);
  return value;
};

const fallbackRoster = () =>
  [1, 2, 3, 4].map((number) => ({
    id: `wave-placeholder-${number}`,
    name: `Character ${number}`,
    portrait: new URL(`../../portrait-${number}.svg`, import.meta.url).href,
  }));

export const loadBattleRoster = async () => {
  let database;
  try {
    database = await openExistingBattleDatabase();
    if (!database) {
      return fallbackRoster();
    }

    const campaign = await readStore(database, "campaigns", "current");
    const campaignHasRoster = Array.isArray(campaign?.characters);
    let characters = campaignHasRoster
      ? campaign.characters
      : await readStore(database, "characters");
    if (!Array.isArray(characters)) {
      characters = [];
    }

    const seen = new Set();
    const result = characters
      .filter(
        (character) => character && character.id && !seen.has(character.id),
      )
      .map((character) => {
        seen.add(character.id);
        const activeAttire = character.attires?.find(
          (attire) => attire.id === character.activeAttireId,
        );
        return {
          id: String(character.id),
          name: String(character.name || "Unnamed character"),
          portrait:
            activeAttire?.picture ||
            character.portrait ||
            new URL("../../portrait-1.svg", import.meta.url).href,
        };
      });
    if (result.length > 0) {
      return result;
    }
    return campaignHasRoster ? [] : fallbackRoster();
  } catch (error) {
    console.warn("Could not read the Battle Royale roster.", error);
    return fallbackRoster();
  } finally {
    database?.close();
  }
};

const getImageDimensions = async (file) => {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      const dimensions = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return dimensions;
    } catch {
      throw new Error("The selected file is not a valid image.");
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () =>
        resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () =>
        reject(new Error("The selected file is not a valid image."));
      image.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};

export const imageFileToDataUrl = async (file) => {
  if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
    throw new Error("Choose a PNG, JPEG, or WebP image.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("Choose an image smaller than 15 MB.");
  }
  const { width, height } = await getImageDimensions(file);
  if (
    !width ||
    !height ||
    width > MAX_IMAGE_DIMENSION ||
    height > MAX_IMAGE_DIMENSION ||
    width * height > MAX_IMAGE_PIXELS
  ) {
    throw new Error(
      "Use an image no larger than 4096 px per side and 12 megapixels.",
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(file);
  });
};

export const readClipboardImage = async () => {
  if (!navigator.clipboard || typeof navigator.clipboard.read !== "function") {
    throw new Error("Clipboard image reading is unavailable in this browser.");
  }
  const items = await navigator.clipboard.read();
  for (const item of items) {
    const type = item.types.find((candidate) =>
      SUPPORTED_IMAGE_TYPES.has(candidate),
    );
    if (!type) {
      continue;
    }
    const blob = await item.getType(type);
    return imageFileToDataUrl(
      new File([blob], `pasted-${Date.now()}.${type.split("/")[1]}`, {
        type,
      }),
    );
  }
  throw new Error("The clipboard does not contain a supported image.");
};
