import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js";
import { FACE_DEFINITIONS, parseMove, rotateGridVector } from "./cube-logic.mjs";

const CUBELET_SIZE = 0.96;
const CUBELET_SPACING = 1.02;
const TURN_DURATION = 320;
const MOVE_PAUSE = 120;
const SCRAMBLE_LENGTH = 20;

const container = document.querySelector("#scene-container");
const loading = document.querySelector("#scene-loading");
const scrambleButton = document.querySelector("#scramble-button");
const solveButton = document.querySelector("#solve-button");
const playButton = document.querySelector("#play-button");
const playIcon = document.querySelector("#play-icon");
const stepButton = document.querySelector("#step-button");
const speedSlider = document.querySelector("#speed-slider");
const speedLabel = document.querySelector("#speed-label");
const stateBadge = document.querySelector("#state-badge");
const moveCount = document.querySelector("#move-count");
const queueStatus = document.querySelector("#queue-status");
const nextMove = document.querySelector("#next-move");
const remainingMoves = document.querySelector("#remaining-moves");
const progressTrack = document.querySelector(".progress-track");
const progressBar = document.querySelector("#progress-bar");

const scene = new THREE.Scene();
scene.background = new THREE.Color("#171914");
scene.fog = new THREE.Fog("#171914", 11, 23);

const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
camera.position.set(6.7, 5.2, 8.2);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 5;
controls.maxDistance = 13;
controls.target.set(0, 0, 0);

scene.add(new THREE.AmbientLight("#ffffff", 1.55));
const keyLight = new THREE.DirectionalLight("#fff5d9", 3.2);
keyLight.position.set(4, 8, 6);
keyLight.castShadow = true;
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight("#c9d8ff", 1.35);
fillLight.position.set(-5, 2, -4);
scene.add(fillLight);
const rimLight = new THREE.PointLight("#d7f47b", 35, 18);
rimLight.position.set(-4, 1, 5);
scene.add(rimLight);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(7, 64),
  new THREE.MeshStandardMaterial({ color: "#20231b", roughness: 0.9, metalness: 0.05 }),
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -2.35;
floor.receiveShadow = true;
scene.add(floor);

const cube = new THREE.Group();
scene.add(cube);
const cubelets = [];
const dark = new THREE.MeshStandardMaterial({ color: "#11120f", roughness: 0.43, metalness: 0.08 });
const stickerMaterials = {
  right: new THREE.MeshStandardMaterial({ color: "#d83e35", roughness: 0.34 }),
  left: new THREE.MeshStandardMaterial({ color: "#ed812f", roughness: 0.34 }),
  top: new THREE.MeshStandardMaterial({ color: "#f4f0dc", roughness: 0.34 }),
  bottom: new THREE.MeshStandardMaterial({ color: "#f2d93e", roughness: 0.34 }),
  front: new THREE.MeshStandardMaterial({ color: "#31a968", roughness: 0.34 }),
  back: new THREE.MeshStandardMaterial({ color: "#3478d3", roughness: 0.34 }),
};

function createCube() {
  for (let x = -1; x <= 1; x += 1) {
    for (let y = -1; y <= 1; y += 1) {
      for (let z = -1; z <= 1; z += 1) {
        const materials = [
          x === 1 ? stickerMaterials.right : dark,
          x === -1 ? stickerMaterials.left : dark,
          y === 1 ? stickerMaterials.top : dark,
          y === -1 ? stickerMaterials.bottom : dark,
          z === 1 ? stickerMaterials.front : dark,
          z === -1 ? stickerMaterials.back : dark,
        ];
        const cubelet = new THREE.Mesh(
          new THREE.BoxGeometry(CUBELET_SIZE, CUBELET_SIZE, CUBELET_SIZE),
          materials,
        );
        cubelet.position.set(x * CUBELET_SPACING, y * CUBELET_SPACING, z * CUBELET_SPACING);
        cubelet.castShadow = true;
        cubelet.receiveShadow = true;
        cubelet.userData.grid = { x, y, z };
        cube.add(cubelet);
        cubelets.push(cubelet);
      }
    }
  }
}

createCube();

const state = {
  queue: [],
  history: [],
  running: false,
  paused: false,
  animating: false,
  stepRequested: false,
  timer: null,
  completed: 0,
  total: 0,
  mode: "idle",
};

function resizeRenderer() {
  const { width, height } = container.getBoundingClientRect();
  if (!width || !height) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

const resizeObserver = new ResizeObserver(resizeRenderer);
resizeObserver.observe(container);
resizeRenderer();

function render() {
  requestAnimationFrame(render);
  controls.update();
  renderer.render(scene, camera);
}
render();

function invertMove(move) {
  if (move.endsWith("2")) return move;
  return move.endsWith("'") ? move[0] : `${move[0]}'`;
}

function selectLayer(move) {
  const { axis, layer } = parseMove(move);
  return cubelets.filter((cubelet) => cubelet.userData.grid[axis] === layer);
}

function applyMoveToHistory(move) {
  const previous = state.history.at(-1);
  if (!previous || previous[0] !== move[0]) {
    state.history.push(move);
    return;
  }

  const previousTurns = previous.endsWith("2") ? 2 : previous.endsWith("'") ? 3 : 1;
  const nextTurns = move.endsWith("2") ? 2 : move.endsWith("'") ? 3 : 1;
  const turns = previousTurns + nextTurns;
  state.history.pop();
  if (turns % 4 === 1) state.history.push(move[0]);
  if (turns % 4 === 3) state.history.push(`${move[0]}'`);
  if (turns % 4 === 2) state.history.push(`${move[0]}2`);
}

function playNextMove() {
  if (state.paused || state.animating || state.queue.length === 0) {
    if (state.queue.length === 0 && !state.animating) finishSequence();
    return;
  }

  const move = state.queue.shift();
  const parsed = parseMove(move);
  const layer = selectLayer(move);
  const pivot = new THREE.Group();
  cube.add(pivot);
  // Reparenting to a temporary pivot lets the whole face turn as one animated layer.
  for (const cubelet of layer) pivot.attach(cubelet);

  state.animating = true;
  updateUI();
  const startedAt = performance.now();
  const duration = TURN_DURATION / Number(speedSlider.value);

  function animateTurn(now) {
    const progress = Math.min((now - startedAt) / duration, 1);
    const eased = 1 - (1 - progress) ** 3;
    pivot.rotation[parsed.axis] = parsed.angle * eased;

    if (progress < 1) {
      requestAnimationFrame(animateTurn);
      return;
    }

    for (const cubelet of layer) {
      cube.attach(cubelet);
      // Keep the logical grid exact after the visual rotation, avoiding floating-point drift.
      cubelet.userData.grid = rotateGridVector(cubelet.userData.grid, parsed.axis, parsed.quarterTurns);
      cubelet.position.set(
        cubelet.userData.grid.x * CUBELET_SPACING,
        cubelet.userData.grid.y * CUBELET_SPACING,
        cubelet.userData.grid.z * CUBELET_SPACING,
      );
    }
    cube.remove(pivot);
    state.animating = false;
    state.completed += 1;
    applyMoveToHistory(move);
    updateUI();

    if (state.stepRequested) {
      state.stepRequested = false;
      state.paused = true;
      updateUI();
      return;
    }
    if (state.paused) return;
    state.timer = window.setTimeout(playNextMove, MOVE_PAUSE / Number(speedSlider.value));
  }

  requestAnimationFrame(animateTurn);
}

function startSequence(moves, mode) {
  if (state.animating || state.running || moves.length === 0) return;
  window.clearTimeout(state.timer);
  state.queue = [...moves];
  state.completed = 0;
  state.total = moves.length;
  state.mode = mode;
  state.running = true;
  state.paused = false;
  state.stepRequested = false;
  updateUI();
  playNextMove();
}

function finishSequence() {
  state.running = false;
  state.paused = false;
  state.mode = "idle";
  state.queue = [];
  updateUI();
}

function randomScramble(length) {
  const faces = Object.keys(FACE_DEFINITIONS);
  const moves = [];
  while (moves.length < length) {
    const face = faces[Math.floor(Math.random() * faces.length)];
    if (moves.at(-1)?.[0] === face) continue;
    moves.push(Math.random() < 0.5 ? face : `${face}'`);
  }
  return moves;
}

function formatMoveCount(count) {
  return String(count).padStart(2, "0");
}

function updateUI() {
  const inMotion = state.running;
  scrambleButton.disabled = inMotion || state.animating;
  solveButton.disabled = inMotion || state.animating || state.history.length === 0;
  playButton.disabled = !state.running && state.queue.length === 0;
  stepButton.disabled = !state.running || state.animating || state.queue.length === 0;
  playIcon.textContent = state.paused ? "▶" : "Ⅱ";
  playButton.setAttribute("aria-label", state.paused ? "Resume moves" : "Pause moves");
  playButton.title = state.paused ? "Resume" : "Pause";

  const solved = state.history.length === 0;
  stateBadge.classList.toggle("is-active", !solved);
  stateBadge.innerHTML = `<span></span> ${solved ? "SOLVED" : state.running ? "IN PROGRESS" : "SCRAMBLED"}`;
  moveCount.textContent = formatMoveCount(state.history.length);
  queueStatus.textContent = state.running
    ? state.paused ? "PLAYBACK PAUSED" : state.mode === "solve" ? "SOLVING" : "SCRAMBLING"
    : solved ? "READY WHEN YOU ARE" : "PUZZLE IN PROGRESS";

  const upcoming = state.queue[0];
  nextMove.textContent = upcoming ?? "—";
  nextMove.classList.toggle("is-empty", !upcoming);
  remainingMoves.textContent = state.queue.length
    ? `${state.queue.length} move${state.queue.length === 1 ? "" : "s"} remaining`
    : state.animating ? "Turning..." : "No moves queued";

  const progress = state.total ? Math.round((state.completed / state.total) * 100) : 0;
  progressBar.style.width = `${progress}%`;
  progressTrack.setAttribute("aria-valuenow", String(progress));
}

scrambleButton.addEventListener("click", () => {
  startSequence(randomScramble(SCRAMBLE_LENGTH), "scramble");
});

solveButton.addEventListener("click", () => {
  startSequence([...state.history].reverse().map(invertMove), "solve");
});

playButton.addEventListener("click", () => {
  if (!state.running) return;
  state.paused = !state.paused;
  if (!state.paused && !state.animating) playNextMove();
  updateUI();
});

stepButton.addEventListener("click", () => {
  if (!state.running || state.animating || state.queue.length === 0) return;
  state.paused = false;
  state.stepRequested = true;
  window.clearTimeout(state.timer);
  playNextMove();
});

speedSlider.addEventListener("input", () => {
  const speed = Number(speedSlider.value);
  speedLabel.textContent = speed < 0.9 ? "SLOW" : speed > 1.1 ? "FAST" : "NORMAL";
});

updateUI();
loading.classList.add("is-hidden");
