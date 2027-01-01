import * as THREE from "../vendor/three.module.js";
import { CHARACTER_FOLDERS, GLOBAL_FOLDERS } from "./wave-config-v2.js";

const clamp = (value, minimum, maximum) =>
  Math.min(maximum, Math.max(minimum, value));
const randomBetween = (minimum, maximum) =>
  minimum + Math.random() * (maximum - minimum);
const randomItem = (items) => items[Math.floor(Math.random() * items.length)];
const easeIn = (value) => value * value;

const createAlphaSample = (image) => {
  try {
    const sourceWidth = image.naturalWidth || image.videoWidth || image.width;
    const sourceHeight =
      image.naturalHeight || image.videoHeight || image.height;
    if (!sourceWidth || !sourceHeight) {
      return null;
    }
    const maximum = 256;
    const scale = Math.min(1, maximum / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, width, height);
    return {
      width,
      height,
      data: context.getImageData(0, 0, width, height).data,
    };
  } catch {
    return null;
  }
};

class WaveEnemy {
  constructor(game, character, spawnPosition, now) {
    this.game = game;
    this.character = character;
    this.frames = character.frames;
    this.height = game.settings.spriteHeight;
    this.mirrored = Math.random() < 0.5;
    this.state = "waiting";
    this.resumeState = "moving";
    this.alive = true;
    this.hasSeenPlayer = false;
    this.detectReadyAt = null;
    this.lostSightAt = null;
    this.waitUntil =
      now +
      randomBetween(game.settings.spawnWaitMin, game.settings.spawnWaitMax);
    this.nextShotAt = Infinity;
    this.nextFrameAt = now;
    this.frameIndex = 0;
    this.sequence = null;
    this.sequenceIndex = 0;
    this.sequenceFrameEndsAt = 0;
    this.sequenceMinimum = 0;
    this.sequenceMaximum = 0;
    this.fallStartedAt = 0;
    this.frozenYaw = 0;
    this.hasBloodPool = false;
    this.strafeDirection = Math.random() < 0.5 ? -1 : 1;
    this.strafeChangeAt = now + randomBetween(1.5, 4);

    this.root = new THREE.Group();
    this.root.position.copy(spawnPosition);
    this.root.position.y = 0;
    this.pivot = new THREE.Group();
    this.root.add(this.pivot);

    this.material = new THREE.MeshBasicMaterial({
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      depthWrite: true,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(game.sharedPlaneGeometry, this.material);
    this.mesh.userData.enemy = this;
    this.mesh.renderOrder = 2;
    this.pivot.add(this.mesh);
    game.scene.add(this.root);
    game.enemyMeshes.push(this.mesh);

    this.setFrame(randomItem(this.frames.idle));
    this.mesh.position.y = this.height * game.settings.centerHeightMultiplier;
    this.scheduleIdleFrame(now);
  }

  setFrame(frame, heightMultiplier = 1) {
    if (!frame) {
      return;
    }
    this.currentFrame = frame;
    this.material.map = frame.texture;
    this.material.needsUpdate = true;
    this.currentDisplayHeight = this.height * heightMultiplier;
    const horizontalScale = this.currentDisplayHeight * frame.aspect;
    this.mesh.scale.set(
      this.mirrored ? -horizontalScale : horizontalScale,
      this.currentDisplayHeight,
      1,
    );
  }

  scheduleIdleFrame(now) {
    this.nextFrameAt =
      now +
      randomBetween(
        this.game.settings.idleFrameMin,
        this.game.settings.idleFrameMax,
      );
  }

  cycleFrames(folder, now, minimum, maximum) {
    const frames = this.frames[folder];
    if (!frames?.length || now < this.nextFrameAt) {
      return;
    }
    this.frameIndex = (this.frameIndex + 1) % frames.length;
    this.setFrame(frames[this.frameIndex]);
    this.nextFrameAt = now + randomBetween(minimum, maximum);
  }

  facePlayer() {
    if (this.state === "falling" || this.state === "deadFlat") {
      this.root.rotation.y = this.frozenYaw;
      return;
    }
    const camera = this.game.camera.position;
    const dx = camera.x - this.root.position.x;
    const dz = camera.z - this.root.position.z;
    this.root.rotation.y = Math.atan2(dx, dz);
  }

  update(now, delta) {
    this.facePlayer();

    if (this.state === "dying") {
      this.updateFatalSequence(now);
      return;
    }
    if (this.state === "falling") {
      this.updateFall(now);
      return;
    }
    if (this.state === "deadUpright" || this.state === "deadFlat") {
      return;
    }
    if (this.state === "hit") {
      this.updateNonFatalSequence(now);
      return;
    }

    if (now < this.waitUntil) {
      this.state = "waiting";
      this.cycleFrames(
        "idle",
        now,
        this.game.settings.idleFrameMin,
        this.game.settings.idleFrameMax,
      );
      return;
    }

    const canSeePlayer = this.game.hasLineOfSight(this);

    if (!this.hasSeenPlayer) {
      if (canSeePlayer) {
        if (this.detectReadyAt === null) {
          this.detectReadyAt =
            now +
            randomBetween(
              this.game.settings.detectionMin,
              this.game.settings.detectionMax,
            );
        }
        if (now >= this.detectReadyAt) {
          this.hasSeenPlayer = true;
          this.state = "aiming";
          this.nextShotAt =
            now +
            randomBetween(
              this.game.settings.enemyFireMin,
              this.game.settings.enemyFireMax,
            );
          this.frameIndex = 0;
          this.nextFrameAt = now;
        }
      } else {
        this.detectReadyAt = null;
      }
    }

    if (this.hasSeenPlayer && canSeePlayer) {
      this.lostSightAt = null;
      this.state = "aiming";
      this.cycleFrames("gunRaised", now, 0.25, 0.55);
      if (now >= this.nextShotAt) {
        this.game.enemyFire(this);
        this.nextShotAt =
          now +
          randomBetween(
            this.game.settings.enemyFireMin,
            this.game.settings.enemyFireMax,
          );
      }
      return;
    }

    if (this.hasSeenPlayer && !canSeePlayer) {
      this.lostSightAt ??= now;
      if (now - this.lostSightAt < this.game.settings.lostSightDelay) {
        this.state = "aiming";
        this.cycleFrames("gunRaised", now, 0.25, 0.55);
        return;
      }
    }

    this.state = "moving";
    this.cycleFrames(
      "idle",
      now,
      this.game.settings.idleFrameMin,
      this.game.settings.idleFrameMax,
    );
    this.moveTowardPlayer(now, delta);
  }

  moveTowardPlayer(now, delta) {
    const player = this.game.camera.position;
    const dx = player.x - this.root.position.x;
    const dz = player.z - this.root.position.z;
    const distance = Math.hypot(dx, dz) || 1;
    if (now >= this.strafeChangeAt) {
      this.strafeDirection = Math.random() < 0.5 ? -1 : 1;
      this.strafeChangeAt = now + randomBetween(1.5, 4);
    }

    const approach = distance > 4.2 ? 1 : distance < 2.7 ? -0.45 : 0.15;
    const forwardX = dx / distance;
    const forwardZ = dz / distance;
    const sideX = -forwardZ * this.strafeDirection;
    const sideZ = forwardX * this.strafeDirection;
    const amount = this.game.settings.moveSpeed * delta;
    const candidateX =
      this.root.position.x + (forwardX * approach + sideX * 0.24) * amount;
    const candidateZ =
      this.root.position.z + (forwardZ * approach + sideZ * 0.24) * amount;

    const radius = Math.max(0.25, this.height * 0.17);
    if (!this.game.isBlocked(candidateX, this.root.position.z, radius)) {
      this.root.position.x = candidateX;
    } else {
      this.strafeDirection *= -1;
    }
    if (!this.game.isBlocked(this.root.position.x, candidateZ, radius)) {
      this.root.position.z = candidateZ;
    } else {
      this.strafeDirection *= -1;
    }
  }

  beginNonFatal(now, hitPoint) {
    if (!this.alive || this.state === "dying") {
      return;
    }
    this.game.spawnBloodSpray(hitPoint, 0.75);
    this.resumeState = this.state === "aiming" ? "aiming" : "moving";
    this.state = "hit";
    this.sequence = this.frames.shotNonFatal;
    this.sequenceIndex = 0;
    this.sequenceMinimum = this.game.settings.nonFatalFrameMin;
    this.sequenceMaximum = this.game.settings.nonFatalFrameMax;
    this.setFrame(this.sequence[0]);
    this.sequenceFrameStartedAt = now;
    this.sequenceFrameEndsAt =
      now + randomBetween(this.sequenceMinimum, this.sequenceMaximum);
  }

  updateNonFatalSequence(now) {
    if (now < this.sequenceFrameEndsAt) {
      return;
    }
    this.sequenceIndex += 1;
    if (this.sequenceIndex >= this.sequence.length) {
      this.state = this.resumeState;
      this.frameIndex = 0;
      this.nextFrameAt = now;
      this.setFrame(
        this.state === "aiming"
          ? this.frames.gunRaised[0]
          : this.frames.idle[0],
      );
      return;
    }
    this.setFrame(this.sequence[this.sequenceIndex]);
    this.sequenceFrameEndsAt =
      now + randomBetween(this.sequenceMinimum, this.sequenceMaximum);
  }

  beginFatal(now, hitPoint) {
    if (!this.alive) {
      return;
    }
    this.alive = false;
    this.state = "dying";
    this.sequence = this.frames.shotFatal;
    this.sequenceIndex = 0;
    this.sequenceMinimum = this.game.settings.fatalFrameMin;
    this.sequenceMaximum = this.game.settings.fatalFrameMax;
    this.setFrame(this.sequence[0]);
    this.sequenceFrameStartedAt = now;
    this.sequenceFrameEndsAt =
      now + randomBetween(this.sequenceMinimum, this.sequenceMaximum);
    this.fatalStartY = this.mesh.position.y;
    this.game.spawnBloodSpray(hitPoint, 1.15);
    this.game.onEnemyDeath();
  }

  updateFatalSequence(now) {
    const frameDuration = Math.max(
      0.001,
      this.sequenceFrameEndsAt -
        (this.sequenceFrameStartedAt ??
          this.sequenceFrameEndsAt - this.sequenceMinimum),
    );
    const frameProgress = clamp(
      1 - (this.sequenceFrameEndsAt - now) / frameDuration,
      0,
      1,
    );
    const progress = clamp(
      (this.sequenceIndex + frameProgress) / this.sequence.length,
      0,
      1,
    );
    this.mesh.position.y = THREE.MathUtils.lerp(
      this.fatalStartY,
      this.height / 2,
      progress,
    );

    if (now < this.sequenceFrameEndsAt) {
      return;
    }
    this.sequenceIndex += 1;
    if (this.sequenceIndex >= this.sequence.length) {
      this.mesh.position.y = this.height / 2;
      if (Math.random() < this.game.settings.uprightChance) {
        this.state = "deadUpright";
        this.setFrame(
          randomItem(this.frames.deadUpright),
          this.game.settings.deadUprightHeightMultiplier,
        );
        this.mesh.position.y =
          this.currentDisplayHeight / 2 + this.game.settings.deadUprightOffset;
        this.ensureBloodPool();
      } else {
        this.beginFall(now);
      }
      return;
    }
    this.setFrame(this.sequence[this.sequenceIndex]);
    this.sequenceFrameStartedAt = now;
    this.sequenceFrameEndsAt =
      now + randomBetween(this.sequenceMinimum, this.sequenceMaximum);
  }

  beginFall(now, hitPoint) {
    if (this.state === "deadFlat" || this.state === "falling") {
      return;
    }
    if (hitPoint) {
      this.game.spawnBloodSpray(hitPoint, 0.7);
    }
    this.state = "falling";
    this.fallStartedAt = now;
    this.frozenYaw = this.root.rotation.y;
    // The pivot stays at floor level. Preserving the frame center means the
    // fall rotates around the exact floor/frame intersection, including any
    // configured upright-corpse vertical offset.
    this.pivot.rotation.x = 0;
  }

  updateFall(now) {
    const progress = clamp(
      (now - this.fallStartedAt) / this.game.settings.fallDuration,
      0,
      1,
    );
    this.pivot.rotation.x = -Math.PI * 0.5 * easeIn(progress);
    if (progress < 1) {
      return;
    }
    this.pivot.rotation.x = -Math.PI * 0.5;
    this.root.position.y = 0.025;
    this.state = "deadFlat";
    this.setFrame(
      randomItem(this.frames.deadFlat),
      this.game.settings.deadFlatHeightMultiplier,
    );
    this.mesh.position.y = this.currentDisplayHeight / 2;
    this.ensureBloodPool();
  }

  ensureBloodPool() {
    if (this.hasBloodPool) {
      return;
    }
    this.hasBloodPool = true;
    this.game.spawnBloodPool(this.root.position, this.root.rotation.y);
  }

  // Mirroring uses a negative mesh scale. Raycaster UV coordinates remain in the
  // source image space, so alpha and calibrated head checks need no inversion.
  isOpaqueAt(uv) {
    const sample = this.currentFrame?.alpha;
    if (!sample || !uv) {
      return true;
    }
    const x = clamp(Math.floor(uv.x * sample.width), 0, sample.width - 1);
    const y = clamp(
      Math.floor((1 - uv.y) * sample.height),
      0,
      sample.height - 1,
    );
    return sample.data[(y * sample.width + x) * 4 + 3] > 28;
  }

  isHeadHit(uv) {
    if (!uv || !this.currentFrame?.head) {
      return false;
    }
    const x = uv.x;
    const y = 1 - uv.y;
    const head = this.currentFrame.head;
    return Math.hypot(x - head.x, y - head.y) <= head.radius;
  }

  dispose() {
    this.game.scene.remove(this.root);
    this.material.dispose();
  }
}

export class WaveGame {
  constructor({ host, settings, characters, globalFrames, callbacks = {} }) {
    this.host = host;
    this.settings = settings;
    this.characterSources = characters;
    this.globalFrameSources = globalFrames;
    this.callbacks = callbacks;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x071017);
    this.scene.fog = new THREE.Fog(0x071017, 15, 52);

    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 120);
    this.camera.position.set(0, 1.7, 0);
    this.camera.rotation.order = "YXZ";
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.domElement.tabIndex = 0;
    this.host.replaceChildren(this.renderer.domElement);

    this.lastFrameTime = performance.now() / 1000;
    this.simulationTime = 0;
    this.textureLoader = new THREE.TextureLoader();
    this.textureCache = new Map();
    this.texturePromises = new Map();
    this.sharedPlaneGeometry = new THREE.PlaneGeometry(1, 1);
    this.enemies = [];
    this.enemyMeshes = [];
    this.obstacleMeshes = [];
    this.obstacles = [];
    this.transientObjects = [];
    this.bloodPools = [];
    this.keys = new Set();
    this.mobileMove = { x: 0, y: 0 };
    this.mobileFiring = false;
    this.yaw = 0;
    this.pitch = 0;
    this.playerRadius = 0.34;
    this.health = settings.playerHealth;
    this.wave = 0;
    this.spawnRemaining = 0;
    this.nextSpawnAt = 0;
    this.nextWaveAt = null;
    this.lastPlayerShotAt = -Infinity;
    this.running = false;
    this.paused = true;
    this.disposed = false;
    this.animationFrame = 0;
    this.listeners = [];
    this.raycaster = new THREE.Raycaster();
    this.lineOfSightRaycaster = new THREE.Raycaster();
    this.centerPointer = new THREE.Vector2(0, 0);

    this.buildArena();
    this.attachControls();
    this.resize();
    this.animate = this.animate.bind(this);
    this.animationFrame = requestAnimationFrame(this.animate);
  }

  async initialize() {
    const preparedCharacters = [];
    for (const character of this.characterSources) {
      if (this.disposed) {
        return false;
      }
      const frames = {};
      for (const definition of CHARACTER_FOLDERS) {
        frames[definition.key] = await this.prepareFolderFrames(
          character.frames[definition.key] ?? [],
          definition,
        );
      }
      if (
        frames.idle.length &&
        frames.gunRaised.length &&
        frames.shotFatal.length &&
        frames.shotNonFatal.length &&
        frames.deadUpright.length &&
        frames.deadFlat.length
      ) {
        preparedCharacters.push({ ...character, frames });
      }
    }
    if (this.disposed) {
      return false;
    }
    this.characters = preparedCharacters;

    this.globalFrames = {};
    for (const definition of GLOBAL_FOLDERS) {
      this.globalFrames[definition.key] = await this.prepareFolderFrames(
        this.globalFrameSources[definition.key] ?? [],
        definition,
      );
    }

    if (this.disposed) {
      return false;
    }
    if (this.characters.length === 0) {
      throw new Error("No playable character libraries could be loaded.");
    }
    this.callbacks.onReady?.();
    return true;
  }

  async prepareFolderFrames(sources, definition) {
    let frames = (
      await Promise.all(sources.map((source) => this.prepareFrame(source)))
    ).filter(Boolean);
    if (frames.length > 0 || this.disposed) {
      return frames;
    }
    const fallbackSources = definition.placeholders.map((frame, index) => ({
      id: `engine-placeholder-${definition.key}-${index}`,
      name: frame.name,
      dataUrl: frame.src,
      head: frame.head,
      placeholder: true,
    }));
    frames = (
      await Promise.all(
        fallbackSources.map((source) => this.prepareFrame(source)),
      )
    ).filter(Boolean);
    return frames;
  }

  async loadPreparedTexture(dataUrl) {
    const cached = this.textureCache.get(dataUrl);
    if (cached) {
      return cached;
    }
    const inFlight = this.texturePromises.get(dataUrl);
    if (inFlight) {
      return inFlight;
    }

    const promise = (async () => {
      const texture = await this.textureLoader.loadAsync(dataUrl);
      if (this.disposed) {
        texture.dispose();
        return null;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      const image = texture.image;
      const width = image.naturalWidth || image.width || 1;
      const height = image.naturalHeight || image.height || 1;
      const prepared = {
        texture,
        aspect: width / height,
        alpha: createAlphaSample(image),
      };
      this.textureCache.set(dataUrl, prepared);
      return prepared;
    })();
    this.texturePromises.set(dataUrl, promise);
    try {
      return await promise;
    } finally {
      if (this.texturePromises.get(dataUrl) === promise) {
        this.texturePromises.delete(dataUrl);
      }
    }
  }

  async prepareFrame(source) {
    if (this.disposed) {
      return null;
    }
    try {
      const prepared = await this.loadPreparedTexture(source.dataUrl);
      if (this.disposed || !prepared) {
        return null;
      }
      return { ...source, ...prepared };
    } catch (error) {
      if (!this.disposed) {
        console.warn(`Could not load frame ${source.name}.`, error);
      }
      return null;
    }
  }

  buildArena() {
    const size = this.settings.arenaSize;
    this.arenaHalfSize = size / 2;

    const hemisphere = new THREE.HemisphereLight(0xa8fff3, 0x15202b, 1.25);
    this.scene.add(hemisphere);
    const directional = new THREE.DirectionalLight(0xffffff, 1.5);
    directional.position.set(8, 14, 5);
    this.scene.add(directional);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshStandardMaterial({
        color: 0x1b2730,
        roughness: 0.92,
        metalness: 0.02,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const grid = new THREE.GridHelper(
      size,
      Math.round(size),
      0x4a8190,
      0x263e49,
    );
    grid.position.y = 0.006;
    grid.material.opacity = 0.32;
    grid.material.transparent = true;
    this.scene.add(grid);

    const wallColor = 0x29404c;
    const accentColor = 0x315866;
    const addBox = (x, z, width, depth, height, color = wallColor) => {
      const geometry = new THREE.BoxGeometry(width, height, depth);
      const material = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.82,
        flatShading: true,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, height / 2, z);
      mesh.userData.blocksShots = true;
      this.scene.add(mesh);
      this.obstacleMeshes.push(mesh);
      this.obstacles.push({
        minX: x - width / 2,
        maxX: x + width / 2,
        minZ: z - depth / 2,
        maxZ: z + depth / 2,
      });
      return mesh;
    };

    const thickness = 0.65;
    const height = 3.3;
    addBox(0, -this.arenaHalfSize, size + thickness, thickness, height);
    addBox(0, this.arenaHalfSize, size + thickness, thickness, height);
    addBox(-this.arenaHalfSize, 0, thickness, size, height);
    addBox(this.arenaHalfSize, 0, thickness, size, height);

    const scale = size / 30;
    addBox(-6 * scale, -4 * scale, 5 * scale, 1.4 * scale, 2.6, accentColor);
    addBox(5.5 * scale, -4.5 * scale, 1.5 * scale, 6 * scale, 2.2, wallColor);
    addBox(-5.5 * scale, 5 * scale, 1.4 * scale, 6.5 * scale, 2.8, wallColor);
    addBox(
      4.5 * scale,
      5.2 * scale,
      5.5 * scale,
      1.5 * scale,
      2.5,
      accentColor,
    );
    addBox(0, 1.5 * scale, 3.2 * scale, 3.2 * scale, 1.5, 0x3c4d50);
    addBox(0, -8 * scale, 4 * scale, 1.2 * scale, 1.2, 0x43626d);

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0x65d9cf,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
    });
    for (let radius = 4; radius < this.arenaHalfSize; radius += 4) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.018, radius + 0.018, 96),
        ringMaterial,
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.012;
      this.scene.add(ring);
    }

    this.camera.position.set(0, 1.7, this.arenaHalfSize * 0.48);
  }

  listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    this.listeners.push(() =>
      target.removeEventListener(type, handler, options),
    );
  }

  attachControls() {
    const canvas = this.renderer.domElement;
    this.listen(window, "resize", () => this.resize());
    this.listen(window, "keydown", (event) => {
      this.keys.add(event.code);
      if (event.code === "Escape" && this.running && !this.paused) {
        this.setPaused(true);
        this.callbacks.onPause?.();
      }
    });
    this.listen(window, "keyup", (event) => this.keys.delete(event.code));
    this.listen(document, "mousemove", (event) => {
      if (
        document.pointerLockElement !== canvas ||
        this.paused ||
        !this.running
      ) {
        return;
      }
      this.look(
        -event.movementX * this.settings.mouseSensitivity,
        -event.movementY * this.settings.mouseSensitivity,
      );
    });
    this.listen(canvas, "mousedown", (event) => {
      if (event.button !== 0 || this.paused || !this.running) {
        return;
      }
      if (document.pointerLockElement === canvas) {
        this.shoot(this.simulationTime);
      } else {
        canvas.requestPointerLock?.();
      }
    });
    this.listen(document, "pointerlockchange", () => {
      if (
        this.running &&
        !this.paused &&
        document.pointerLockElement !== canvas &&
        !matchMedia("(pointer: coarse)").matches
      ) {
        this.setPaused(true);
        this.callbacks.onPause?.();
      }
    });

    const pauseForLostFocus = () => {
      if (this.running && !this.paused) {
        this.setPaused(true);
        this.callbacks.onPause?.();
      }
    };
    this.listen(document, "visibilitychange", () => {
      if (document.hidden) {
        pauseForLostFocus();
      }
    });
    this.listen(window, "blur", pauseForLostFocus);

    this.attachMobileControls();
  }

  attachMobileControls() {
    const movePad = document.getElementById("wave-move-pad");
    const moveKnob = movePad?.querySelector("span");
    const lookPad = document.getElementById("wave-look-pad");
    const fireButton = document.getElementById("wave-fire");
    if (!movePad || !lookPad || !fireButton) {
      return;
    }

    let movePointer = null;
    const updateMove = (event) => {
      const rectangle = movePad.getBoundingClientRect();
      const centerX = rectangle.left + rectangle.width / 2;
      const centerY = rectangle.top + rectangle.height / 2;
      const radius = rectangle.width * 0.36;
      let x = (event.clientX - centerX) / radius;
      let y = (event.clientY - centerY) / radius;
      const length = Math.hypot(x, y);
      if (length > 1) {
        x /= length;
        y /= length;
      }
      this.mobileMove = { x, y: -y };
      moveKnob.style.transform = `translate(calc(-50% + ${x * radius}px), calc(-50% + ${y * radius}px))`;
    };
    this.listen(movePad, "pointerdown", (event) => {
      movePointer = event.pointerId;
      updateMove(event);
      try {
        movePad.setPointerCapture(event.pointerId);
      } catch {
        // Some embedded browsers omit pointer capture; movement still works.
      }
    });
    this.listen(movePad, "pointermove", (event) => {
      if (event.pointerId === movePointer) {
        updateMove(event);
      }
    });
    const stopMove = (event) => {
      if (event.pointerId !== movePointer) {
        return;
      }
      movePointer = null;
      this.mobileMove = { x: 0, y: 0 };
      moveKnob.style.transform = "translate(-50%, -50%)";
    };
    this.listen(movePad, "pointerup", stopMove);
    this.listen(movePad, "pointercancel", stopMove);

    let lookPointer = null;
    let lookX = 0;
    let lookY = 0;
    this.listen(lookPad, "pointerdown", (event) => {
      lookPointer = event.pointerId;
      lookX = event.clientX;
      lookY = event.clientY;
      try {
        lookPad.setPointerCapture(event.pointerId);
      } catch {
        // Looking still works when pointer capture is unavailable.
      }
    });
    this.listen(lookPad, "pointermove", (event) => {
      if (event.pointerId !== lookPointer || this.paused) {
        return;
      }
      const deltaX = event.clientX - lookX;
      const deltaY = event.clientY - lookY;
      lookX = event.clientX;
      lookY = event.clientY;
      this.look(
        -deltaX * this.settings.mobileLookSensitivity,
        -deltaY * this.settings.mobileLookSensitivity,
      );
    });
    const stopLook = (event) => {
      if (event.pointerId === lookPointer) {
        lookPointer = null;
      }
    };
    this.listen(lookPad, "pointerup", stopLook);
    this.listen(lookPad, "pointercancel", stopLook);

    this.listen(fireButton, "pointerdown", (event) => {
      event.preventDefault();
      this.mobileFiring = true;
      try {
        fireButton.setPointerCapture(event.pointerId);
      } catch {
        // Firing does not depend on pointer capture.
      }
      this.shoot(this.simulationTime);
    });
    const stopFiring = () => {
      this.mobileFiring = false;
    };
    this.listen(fireButton, "pointerup", stopFiring);
    this.listen(fireButton, "pointercancel", stopFiring);

    this.resetMobileControls = () => {
      movePointer = null;
      lookPointer = null;
      this.mobileMove = { x: 0, y: 0 };
      this.mobileFiring = false;
      moveKnob.style.transform = "translate(-50%, -50%)";
    };
  }

  look(deltaYaw, deltaPitch) {
    this.yaw += deltaYaw;
    this.pitch = clamp(this.pitch + deltaPitch, -1.45, 1.45);
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }

  resize() {
    const width = Math.max(1, this.host.clientWidth || innerWidth);
    const height = Math.max(1, this.host.clientHeight || innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  start() {
    this.running = true;
    this.paused = false;
    this.simulationTime = 0;
    this.lastFrameTime = performance.now() / 1000;
    this.beginWave(1, this.simulationTime);
  }

  resume({ requestPointer = false } = {}) {
    if (!this.running) {
      this.start();
    }
    this.paused = false;
    this.lastFrameTime = performance.now() / 1000;
    if (requestPointer && !matchMedia("(pointer: coarse)").matches) {
      this.renderer.domElement.requestPointerLock?.();
    }
  }

  setPaused(value) {
    this.paused = value;
    this.lastFrameTime = performance.now() / 1000;
    if (value) {
      this.keys.clear();
      this.resetMobileControls?.();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
  }

  beginWave(number, now) {
    this.wave = number;
    this.spawnRemaining =
      this.settings.initialEnemies +
      (number - 1) * this.settings.enemiesPerWave;
    this.nextSpawnAt = now + 0.35;
    this.nextWaveAt = null;
    this.callbacks.onMessage?.(`Wave ${number}`, 1.5);
    this.updateHud();
  }

  spawnEnemy(now) {
    const character = randomItem(this.characters);
    const position = this.findSpawnPosition();
    const enemy = new WaveEnemy(this, character, position, now);
    this.enemies.push(enemy);
    this.spawnRemaining -= 1;
    this.nextSpawnAt = now + this.settings.spawnGap;
    this.updateHud();
  }

  findSpawnPosition() {
    const half = this.arenaHalfSize - 1.4;
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const edge = Math.floor(Math.random() * 4);
      const along = randomBetween(-half, half);
      const inset = randomBetween(0.4, 3.2);
      let x;
      let z;
      if (edge === 0) {
        x = along;
        z = -half + inset;
      } else if (edge === 1) {
        x = half - inset;
        z = along;
      } else if (edge === 2) {
        x = along;
        z = half - inset;
      } else {
        x = -half + inset;
        z = along;
      }
      if (
        !this.isBlocked(x, z, 0.6) &&
        Math.hypot(x - this.camera.position.x, z - this.camera.position.z) > 7
      ) {
        return new THREE.Vector3(x, 0, z);
      }
    }
    return new THREE.Vector3(0, 0, -half + 1);
  }

  isBlocked(x, z, radius = this.playerRadius) {
    const boundary = this.arenaHalfSize - 0.75;
    if (
      x - radius < -boundary ||
      x + radius > boundary ||
      z - radius < -boundary ||
      z + radius > boundary
    ) {
      return true;
    }
    return this.obstacles.some(
      (obstacle) =>
        x + radius > obstacle.minX &&
        x - radius < obstacle.maxX &&
        z + radius > obstacle.minZ &&
        z - radius < obstacle.maxZ,
    );
  }

  hasLineOfSight(enemy) {
    const origin = new THREE.Vector3(
      enemy.root.position.x,
      Math.max(1, enemy.mesh.position.y),
      enemy.root.position.z,
    );
    const target = this.camera.position.clone();
    const direction = target.sub(origin);
    const distance = direction.length();
    if (distance > this.settings.detectionDistance) {
      return false;
    }
    direction.normalize();
    this.lineOfSightRaycaster.set(origin, direction);
    this.lineOfSightRaycaster.far = distance;
    const hits = this.lineOfSightRaycaster.intersectObjects(
      this.obstacleMeshes,
      false,
    );
    return hits.length === 0;
  }

  enemyFire(enemy) {
    if (this.paused || !this.running || this.health <= 0) {
      return;
    }
    const distance = enemy.root.position.distanceTo(this.camera.position);
    const hitChance = clamp(0.85 - distance * 0.018, 0.34, 0.78);
    const origin = new THREE.Vector3(
      enemy.root.position.x,
      enemy.mesh.position.y,
      enemy.root.position.z,
    );
    this.spawnTracer(origin, this.camera.position, 0xff5f58);
    if (Math.random() <= hitChance) {
      this.health = Math.max(0, this.health - this.settings.enemyDamage);
      this.callbacks.onDamage?.(this.health);
      this.updateHud();
      if (this.health <= 0) {
        this.running = false;
        this.setPaused(true);
        this.callbacks.onGameOver?.({ wave: this.wave });
      }
    }
  }

  shoot(now) {
    if (
      this.paused ||
      !this.running ||
      now - this.lastPlayerShotAt < this.settings.playerFireGap
    ) {
      return;
    }
    this.lastPlayerShotAt = now;
    this.scene.updateMatrixWorld(true);
    this.raycaster.setFromCamera(this.centerPointer, this.camera);
    const intersections = this.raycaster.intersectObjects(
      [...this.enemyMeshes, ...this.obstacleMeshes],
      false,
    );
    let selected;
    for (const intersection of intersections) {
      if (intersection.object.userData.blocksShots) {
        break;
      }
      const enemy = intersection.object.userData.enemy;
      if (!enemy || !enemy.isOpaqueAt(intersection.uv)) {
        continue;
      }
      selected = { enemy, intersection };
      break;
    }

    const origin = this.camera.position.clone();
    const direction = new THREE.Vector3();
    this.camera.getWorldDirection(direction);
    const end = selected
      ? selected.intersection.point
      : origin.clone().add(direction.multiplyScalar(35));
    this.spawnTracer(origin, end, 0xa8fff3);

    if (!selected) {
      return;
    }
    const { enemy, intersection } = selected;
    if (enemy.state === "deadUpright") {
      enemy.beginFall(now, intersection.point);
      this.callbacks.onMessage?.("Upright corpse knocked flat", 0.8);
      return;
    }
    if (enemy.state === "deadFlat" || enemy.state === "falling") {
      this.spawnBloodSpray(intersection.point, 0.45);
      return;
    }
    if (!enemy.alive) {
      return;
    }
    if (enemy.isHeadHit(intersection.uv)) {
      enemy.beginFatal(now, intersection.point);
      this.callbacks.onMessage?.("Fatal head hit", 0.65);
    } else {
      enemy.beginNonFatal(now, intersection.point);
      this.callbacks.onMessage?.("Body hit", 0.45);
    }
  }

  spawnTracer(from, to, color) {
    const geometry = new THREE.BufferGeometry().setFromPoints([
      from.clone(),
      to.clone(),
    ]);
    const material = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
    });
    const line = new THREE.Line(geometry, material);
    this.scene.add(line);
    this.transientObjects.push({
      object: line,
      expiresAt: this.simulationTime + 0.07,
      dispose: () => {
        geometry.dispose();
        material.dispose();
      },
    });
  }

  spawnBloodSpray(point, scale = 1) {
    const frames = this.globalFrames.bloodSpray;
    if (!frames?.length) {
      return;
    }
    const material = new THREE.MeshBasicMaterial({
      map: frames[0].texture,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.sharedPlaneGeometry, material);
    mesh.position.copy(point);
    mesh.scale.set(scale, scale, 1);
    mesh.renderOrder = 5;
    this.scene.add(mesh);
    const startedAt = this.simulationTime;
    this.transientObjects.push({
      object: mesh,
      expiresAt: startedAt + frames.length * 0.07 + 0.05,
      update: (now) => {
        const camera = this.camera.position;
        mesh.rotation.y = Math.atan2(
          camera.x - mesh.position.x,
          camera.z - mesh.position.z,
        );
        const index = Math.min(
          frames.length - 1,
          Math.floor((now - startedAt) / 0.07),
        );
        material.map = frames[index].texture;
      },
      dispose: () => material.dispose(),
    });
  }

  spawnBloodPool(position, rotation) {
    const frames = this.globalFrames.bloodPool;
    if (!frames?.length) {
      return;
    }
    const frame = randomItem(frames);
    const material = new THREE.MeshBasicMaterial({
      map: frame.texture,
      transparent: true,
      alphaTest: 0.03,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const geometry = new THREE.PlaneGeometry(2.2 * frame.aspect, 2.2);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rotation + randomBetween(-0.5, 0.5);
    mesh.position.set(
      position.x,
      0.018 + this.bloodPools.length * 0.00001,
      position.z,
    );
    mesh.renderOrder = 1;
    this.scene.add(mesh);
    this.bloodPools.push({ mesh, geometry, material });
  }

  onEnemyDeath() {
    this.updateHud();
  }

  updateHud() {
    const alive = this.enemies.filter((enemy) => enemy.alive).length;
    this.callbacks.onHud?.({
      wave: this.wave,
      alive: alive + this.spawnRemaining,
      health: this.health,
    });
  }

  updatePlayer(delta) {
    let forwardAmount = 0;
    let rightAmount = 0;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) forwardAmount += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) forwardAmount -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) rightAmount += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) rightAmount -= 1;
    forwardAmount += this.mobileMove.y;
    rightAmount += this.mobileMove.x;

    const length = Math.hypot(forwardAmount, rightAmount);
    if (length === 0) {
      return;
    }
    forwardAmount /= Math.max(1, length);
    rightAmount /= Math.max(1, length);

    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const speed = (this.keys.has("ShiftLeft") ? 5.4 : 3.7) * delta;
    const dx = (forwardX * forwardAmount + rightX * rightAmount) * speed;
    const dz = (forwardZ * forwardAmount + rightZ * rightAmount) * speed;
    const nextX = this.camera.position.x + dx;
    const nextZ = this.camera.position.z + dz;
    if (!this.isBlocked(nextX, this.camera.position.z)) {
      this.camera.position.x = nextX;
    }
    if (!this.isBlocked(this.camera.position.x, nextZ)) {
      this.camera.position.z = nextZ;
    }
  }

  updateTransient(now) {
    for (let index = this.transientObjects.length - 1; index >= 0; index -= 1) {
      const transient = this.transientObjects[index];
      transient.update?.(now);
      if (now < transient.expiresAt) {
        continue;
      }
      this.scene.remove(transient.object);
      transient.dispose?.();
      this.transientObjects.splice(index, 1);
    }
  }

  updateWave(now) {
    if (this.spawnRemaining > 0 && now >= this.nextSpawnAt) {
      this.spawnEnemy(now);
    }
    const alive = this.enemies.some((enemy) => enemy.alive);
    if (this.spawnRemaining === 0 && !alive) {
      this.nextWaveAt ??= now + 2.6;
      if (now >= this.nextWaveAt) {
        this.beginWave(this.wave + 1, now);
      }
    }
  }

  animate() {
    if (this.disposed) {
      return;
    }
    this.animationFrame = requestAnimationFrame(this.animate);
    const realNow = performance.now() / 1000;
    const delta = this.paused
      ? 0
      : Math.min(Math.max(0, realNow - this.lastFrameTime), 0.05);
    this.lastFrameTime = realNow;

    if (this.running && !this.paused) {
      this.simulationTime += delta;
      const now = this.simulationTime;
      this.updatePlayer(delta);
      if (this.mobileFiring) {
        this.shoot(now);
      }
      for (const enemy of this.enemies) {
        enemy.update(now, delta);
      }
      this.updateWave(now);
      this.updateTransient(now);
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    for (const remove of this.listeners) {
      remove();
    }
    for (const enemy of this.enemies) {
      enemy.dispose();
    }
    for (const transient of this.transientObjects) {
      this.scene.remove(transient.object);
      transient.dispose?.();
    }
    for (const pool of this.bloodPools) {
      pool.geometry.dispose();
      pool.material.dispose();
    }
    this.scene.traverse((object) => {
      if (object.isMesh && object.geometry !== this.sharedPlaneGeometry) {
        object.geometry.dispose?.();
      }
      if (object.isMesh && object.material) {
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of materials) {
          material.dispose?.();
        }
      }
    });
    for (const prepared of this.textureCache.values()) {
      prepared.texture.dispose();
    }
    this.sharedPlaneGeometry.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
