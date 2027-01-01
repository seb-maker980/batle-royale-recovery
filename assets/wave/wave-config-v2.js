const placeholder = (name) =>
  new URL(`./placeholders/${name}`, import.meta.url).href;

export const CHARACTER_FOLDERS = [
  {
    key: "idle",
    label: "Idle",
    description: "Cycles continuously while waiting or moving.",
    placeholders: [
      {
        name: "Idle placeholder",
        src: placeholder("idle.png"),
        head: { x: 0.5, y: 0.145, radius: 0.13 },
      },
    ],
  },
  {
    key: "gunRaised",
    label: "Gun raised",
    description: "Used after the character detects and aims at the player.",
    placeholders: [
      {
        name: "Gun-raised placeholder",
        src: placeholder("gun-raised.png"),
        head: { x: 0.5, y: 0.145, radius: 0.13 },
      },
    ],
  },
  {
    key: "shotFatal",
    label: "Shot · fatal",
    description: "Plays in upload order after a calibrated head hit.",
    placeholders: [
      {
        name: "Fatal placeholder 1",
        src: placeholder("shot-fatal-1.png"),
        head: { x: 0.54, y: 0.13, radius: 0.13 },
      },
      {
        name: "Fatal placeholder 2",
        src: placeholder("shot-fatal-2.png"),
        head: { x: 0.55, y: 0.17, radius: 0.13 },
      },
      {
        name: "Fatal placeholder 3",
        src: placeholder("shot-fatal-3.png"),
        head: { x: 0.57, y: 0.22, radius: 0.13 },
      },
    ],
  },
  {
    key: "shotNonFatal",
    label: "Shot · non-fatal",
    description:
      "Plays in upload order after a body hit, then returns to the previous state.",
    placeholders: [
      {
        name: "Non-fatal placeholder 1",
        src: placeholder("shot-nonfatal-1.png"),
        head: { x: 0.5, y: 0.145, radius: 0.13 },
      },
      {
        name: "Non-fatal placeholder 2",
        src: placeholder("shot-nonfatal-2.png"),
        head: { x: 0.5, y: 0.145, radius: 0.13 },
      },
    ],
  },
  {
    key: "deadUpright",
    label: "Dead upright",
    description:
      "A chance-based permanent upright corpse until it is shot again.",
    placeholders: [
      {
        name: "Dead-upright placeholder",
        src: placeholder("dead-upright.png"),
        head: { x: 0.5, y: 0.22, radius: 0.14 },
      },
    ],
  },
  {
    key: "deadFlat",
    label: "Dead flat",
    description: "Shown horizontally after the physical fall completes.",
    placeholders: [
      {
        name: "Dead-flat placeholder",
        src: placeholder("dead-flat.png"),
        head: { x: 0.15, y: 0.38, radius: 0.1 },
      },
    ],
  },
];

export const GLOBAL_FOLDERS = [
  {
    key: "bloodSpray",
    label: "Blood spray",
    description: "Billboard frames played at a hit point.",
    placeholders: [
      { name: "Blood spray 1", src: placeholder("blood-spray-1.png") },
      { name: "Blood spray 2", src: placeholder("blood-spray-2.png") },
      { name: "Blood spray 3", src: placeholder("blood-spray-3.png") },
    ],
  },
  {
    key: "bloodPool",
    label: "Blood pool",
    description: "Persistent horizontal images beneath corpses.",
    placeholders: [{ name: "Blood pool", src: placeholder("blood-pool.png") }],
  },
];

export const DEFAULT_SETTINGS = Object.freeze({
  initialEnemies: 3,
  enemiesPerWave: 2,
  spawnGap: 0.7,
  playerHealth: 100,
  enemyDamage: 8,
  playerFireGap: 0.16,

  spawnWaitMin: 1.2,
  spawnWaitMax: 3.5,
  detectionMin: 0.45,
  detectionMax: 1.8,
  detectionDistance: 24,
  moveSpeed: 1.15,
  lostSightDelay: 1.1,
  enemyFireMin: 1.2,
  enemyFireMax: 2.5,

  idleFrameMin: 1.8,
  idleFrameMax: 4.2,
  fatalFrameMin: 0.2,
  fatalFrameMax: 0.3,
  nonFatalFrameMin: 0.11,
  nonFatalFrameMax: 0.18,
  uprightChance: 0.5,
  deadUprightOffset: 0,
  deadUprightHeightMultiplier: 1,
  deadFlatHeightMultiplier: 1,
  fallDuration: 0.75,
  spriteHeight: 2.2,
  centerHeightMultiplier: 1,

  mouseSensitivity: 0.0022,
  mobileLookSensitivity: 0.0045,
  arenaSize: 30,
});

export const SETTING_LIMITS = Object.freeze({
  initialEnemies: [1, 50],
  enemiesPerWave: [0, 20],
  spawnGap: [0.1, 10],
  playerHealth: [1, 1000],
  enemyDamage: [0, 100],
  playerFireGap: [0.05, 2],
  spawnWaitMin: [0, 30],
  spawnWaitMax: [0, 30],
  detectionMin: [0, 20],
  detectionMax: [0, 20],
  detectionDistance: [2, 100],
  moveSpeed: [0, 10],
  lostSightDelay: [0, 20],
  enemyFireMin: [0.1, 20],
  enemyFireMax: [0.1, 20],
  idleFrameMin: [0.1, 30],
  idleFrameMax: [0.1, 30],
  fatalFrameMin: [0.05, 3],
  fatalFrameMax: [0.05, 3],
  nonFatalFrameMin: [0.05, 3],
  nonFatalFrameMax: [0.05, 3],
  uprightChance: [0, 1],
  deadUprightOffset: [-5, 5],
  deadUprightHeightMultiplier: [0.1, 3],
  deadFlatHeightMultiplier: [0.1, 3],
  fallDuration: [0.1, 5],
  spriteHeight: [0.5, 10],
  centerHeightMultiplier: [0.5, 2],
  mouseSensitivity: [0.0005, 0.02],
  mobileLookSensitivity: [0.001, 0.03],
  arenaSize: [16, 80],
});

const randomId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `wave-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export const createFolderMap = (definitions) =>
  Object.fromEntries(definitions.map(({ key }) => [key, []]));

export const createCharacterAsset = (characterId) => ({
  characterId,
  included: true,
  folders: createFolderMap(CHARACTER_FOLDERS),
  updatedAt: Date.now(),
});

export const createGlobalAssets = () => ({
  id: "global",
  folders: createFolderMap(GLOBAL_FOLDERS),
  updatedAt: Date.now(),
});

export const normalizeHead = (head) => {
  const x = Number(head?.x);
  const y = Number(head?.y);
  const radius = Number(head?.radius);
  return {
    x: Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0.5)),
    y: Math.min(1, Math.max(0, Number.isFinite(y) ? y : 0.16)),
    radius: Math.min(
      0.45,
      Math.max(0.01, Number.isFinite(radius) ? radius : 0.12),
    ),
  };
};

export const createFrame = ({ name, dataUrl, head }) => ({
  id: randomId(),
  name: String(name || "Frame"),
  dataUrl,
  head: normalizeHead(head),
  createdAt: Date.now(),
});

export const getEffectiveFrames = (asset, definition) => {
  const custom = asset?.folders?.[definition.key];
  if (Array.isArray(custom) && custom.length > 0) {
    return custom.map((frame) => ({
      ...frame,
      head: normalizeHead(frame.head),
    }));
  }
  return definition.placeholders.map((frame, index) => ({
    id: `placeholder-${definition.key}-${index}`,
    name: frame.name,
    dataUrl: frame.src,
    head: normalizeHead(frame.head),
    placeholder: true,
  }));
};

export const normalizeSettings = (input = {}) => {
  const next = { ...DEFAULT_SETTINGS };
  for (const [key, fallback] of Object.entries(DEFAULT_SETTINGS)) {
    const numeric = Number(input[key]);
    const [minimum, maximum] = SETTING_LIMITS[key];
    next[key] = Number.isFinite(numeric)
      ? Math.min(maximum, Math.max(minimum, numeric))
      : fallback;
  }

  const orderedPairs = [
    ["spawnWaitMin", "spawnWaitMax"],
    ["detectionMin", "detectionMax"],
    ["enemyFireMin", "enemyFireMax"],
    ["idleFrameMin", "idleFrameMax"],
    ["fatalFrameMin", "fatalFrameMax"],
    ["nonFatalFrameMin", "nonFatalFrameMax"],
  ];
  for (const [minimumKey, maximumKey] of orderedPairs) {
    if (next[minimumKey] > next[maximumKey]) {
      [next[minimumKey], next[maximumKey]] = [
        next[maximumKey],
        next[minimumKey],
      ];
    }
  }
  return next;
};

export const getFolderDefinition = (key, global = false) =>
  (global ? GLOBAL_FOLDERS : CHARACTER_FOLDERS).find(
    (definition) => definition.key === key,
  );
