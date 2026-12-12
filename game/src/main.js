// Lantern Atlas — entry point. Wires input, state, rendering and sound into
// one expedition: walk the maze, chart the atlas, gather moon shards, and
// leave through the gate before the lantern gutters.

import { VIEW, SCORE } from "./config.js";
import { canWalk, findPath, cellKey } from "./maze.js";
import {
  createExpedition, startFloor, chartAround, gateOpen,
  showToast, finishFloor, drainOil,
} from "./state.js";
import { drawMaze, screenToCell, cameraFor } from "./render.js";
import { drawHud, HUD_BUTTONS } from "./hud.js";
import {
  drawTitleScreen, drawFloorClearScreen, drawPauseScreen, drawHelpScreen,
} from "./screens.js";
import { Input, hitButton } from "./input.js";
import { LanternAudio } from "./audio.js";
import { Particles } from "./particles.js";
import { hashSeed, clamp } from "./random.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const seed = params.has("seed")
  ? hashSeed(params.get("seed"))
  : hashSeed(`lantern-atlas-${new Date().toISOString().slice(0, 10)}-${Math.random()}`);

const expedition = createExpedition(seed, 1);
const audio = new LanternAudio();
const particles = new Particles();
const input = new Input(canvas);

let screenButtons = [];
let helpReturn = "playing";
let bumpCooldown = 0;
let lockedCooldown = 0;
let moteTimer = 0;

startFloor(expedition, 0);
applyShotMode(params.get("shot"));

input.onAnyInput = () => {
  audio.ensureStarted();
  if (audio.context && audio.context.state === "suspended") audio.context.resume();
  audio.startAmbient();
};
input.onAction = (action) => handleAction(action);
input.onCellClick = (point) => handleClick(point);

function handleAction(action) {
  const screen = expedition.screen;
  if (action === "mute") {
    audio.ensureStarted();
    showToast(expedition.floor, audio.toggleMute() ? "Sound off" : "Sound on", 1.4);
    return;
  }
  if (action === "confirm") {
    if (screen === "title") beginExpedition();
    else if (screen === "clear") nextFloor();
    else if (screen === "paused") expedition.screen = "playing";
    else if (screen === "help") expedition.screen = helpReturn;
    return;
  }
  if (action === "pause") {
    if (screen === "playing") expedition.screen = "paused";
    else if (screen === "paused") expedition.screen = "playing";
    else if (screen === "help") expedition.screen = helpReturn;
    return;
  }
  if (action === "help") {
    if (screen === "playing" || screen === "paused" || screen === "title") {
      helpReturn = screen;
      expedition.screen = "help";
    } else if (screen === "help") expedition.screen = helpReturn;
    return;
  }
  if (action === "restart" && screen !== "title") {
    startFloor(expedition, expedition.floorIndex);
    expedition.screen = "playing";
    showToast(expedition.floor, "A fresh chart of this floor", 1.8);
    return;
  }
  if (action === "chalk" && screen === "playing") leaveChalkMark();
}

function handleClick(point) {
  const button = hitButton(screenButtons, point) ||
    (expedition.screen === "playing" ? hitButton(HUD_BUTTONS, point) : null);
  if (button) {
    pressButton(button.id);
    return;
  }
  if (expedition.screen !== "playing") return;
  const floor = expedition.floor;
  const cell = screenToCell(cameraFor(floor), point.x, point.y);
  if (cell.x < 0 || cell.y < 0 || cell.x >= floor.maze.cols || cell.y >= floor.maze.rows) return;
  if (!floor.charted.has(cellKey(cell.x, cell.y))) {
    showToast(floor, "Uncharted — walk the lantern there first", 1.8);
    audio.bump();
    return;
  }
  const route = findPath(floor.maze, floor.keeper.cell, cell);
  if (route && route.length) {
    floor.route = route;
    showToast(floor, `Walking ${route.length} steps`, 1.2);
  }
}

function pressButton(id) {
  if (id.startsWith("difficulty-")) {
    expedition.difficultyIndex = Number(id.split("-")[1]);
    const fresh = createExpedition(seed, expedition.difficultyIndex);
    expedition.difficulty = fresh.difficulty;
    startFloor(expedition, 0);
    expedition.screen = "title";
    return;
  }
  if (id === "start") beginExpedition();
  else if (id === "next-floor") nextFloor();
  else if (id === "resume") expedition.screen = "playing";
  else if (id === "close-help") expedition.screen = helpReturn;
  else handleAction(id);
}

function beginExpedition() {
  expedition.totalScore = 0;
  expedition.totalTime = 0;
  expedition.totalSteps = 0;
  expedition.floorsCleared = [];
  const floor = startFloor(expedition, 0);
  expedition.screen = "playing";
  showToast(floor, "Find 3 moon shards, then reach the EXIT gate", 3.4);
}

function nextFloor() {
  const floor = startFloor(expedition, expedition.floorIndex + 1);
  expedition.screen = "playing";
  showToast(floor, `${floor.spec.name} — ${floor.shards.length} moon shards`, 3.2);
}

function leaveChalkMark() {
  const floor = expedition.floor;
  const key = cellKey(floor.keeper.cell.x, floor.keeper.cell.y);
  if (floor.chalk.has(key)) {
    floor.chalk.delete(key);
    floor.chalkLeft++;
    showToast(floor, "Chalk mark rubbed out", 1.2);
  } else if (floor.chalkLeft > 0) {
    floor.chalk.add(key);
    floor.chalkLeft--;
    audio.chalk();
    showToast(floor, `Chalk mark left (${floor.chalkLeft} remain)`, 1.4);
  } else {
    showToast(floor, "No chalk left on this floor", 1.6);
    audio.bump();
  }
}

function update(dt, now) {
  const floor = expedition.floor;
  particles.update(dt);
  if (floor.toastTime > 0) floor.toastTime -= dt;
  bumpCooldown = Math.max(0, bumpCooldown - dt);
  lockedCooldown = Math.max(0, lockedCooldown - dt);
  floor.keeper.hurtFlash = Math.max(0, floor.keeper.hurtFlash - dt * 2);
  if (expedition.screen !== "playing" || params.has("shot")) return;

  floor.time += dt;
  drainOil(expedition, floor, dt, input.sprinting && Boolean(floor.keeper.moving));
  updateHoverRoute();
  updateKeeper(dt);
  moteTimer -= dt;
  if (moteTimer <= 0) {
    moteTimer = 0.16;
    const camera = cameraFor(floor);
    particles.mote(
      VIEW.mazeX + (floor.keeper.x - camera.x + 0.5) * VIEW.cell,
      VIEW.mazeY + (floor.keeper.y - camera.y + 0.5) * VIEW.cell,
      floor.spec.palette.glow);
  }
  void now;
}

function updateHoverRoute() {
  const floor = expedition.floor;
  floor.hoverRoute = [];
  if (!input.pointer || floor.route.length) return;
  const cell = screenToCell(cameraFor(floor), input.pointer.x, input.pointer.y);
  if (!floor.charted.has(cellKey(cell.x, cell.y))) return;
  const route = findPath(floor.maze, floor.keeper.cell, cell);
  if (route && route.length <= 40) floor.hoverRoute = route;
}

function updateKeeper(dt) {
  const floor = expedition.floor;
  const keeper = floor.keeper;
  if (!keeper.moving) {
    const dir = chooseDirection();
    if (dir) beginStep(dir);
  }
  if (!keeper.moving) return;
  const move = keeper.moving;
  const speed = input.sprinting ? 7.4 : 4.6;
  move.t += dt * speed;
  keeper.walkPhase += dt * speed;
  const t = clamp(move.t, 0, 1);
  keeper.x = move.from.x + (move.to.x - move.from.x) * t;
  keeper.y = move.from.y + (move.to.y - move.from.y) * t;
  chartAround(expedition, floor);
  if (move.t >= 1) {
    keeper.cell = { ...move.to };
    keeper.x = move.to.x;
    keeper.y = move.to.y;
    keeper.moving = null;
    floor.steps++;
    audio.step(input.sprinting);
    arriveAtCell();
  }
}

function chooseDirection() {
  const floor = expedition.floor;
  const keeper = floor.keeper;
  if (input.direction) {
    floor.route = [];
    const dir = input.direction;
    keeper.facing = dir.name;
    if (canWalk(floor.maze, keeper.cell.x, keeper.cell.y, dir)) return dir;
    if (bumpCooldown <= 0) {
      bumpCooldown = 0.34;
      audio.bump();
    }
    return null;
  }
  while (floor.route.length) {
    const next = floor.route[0];
    const dx = next.x - keeper.cell.x;
    const dy = next.y - keeper.cell.y;
    if (Math.abs(dx) + Math.abs(dy) !== 1) {
      floor.route = findPath(floor.maze, keeper.cell, floor.route[floor.route.length - 1]) || [];
      continue;
    }
    floor.route.shift();
    return { dx, dy, name: dx > 0 ? "east" : dx < 0 ? "west" : dy > 0 ? "south" : "north" };
  }
  return null;
}

function beginStep(dir) {
  const keeper = expedition.floor.keeper;
  keeper.facing = dir.name;
  keeper.moving = {
    from: { ...keeper.cell },
    to: { x: keeper.cell.x + dir.dx, y: keeper.cell.y + dir.dy },
    t: 0,
  };
}

function arriveAtCell() {
  const floor = expedition.floor;
  const cell = floor.keeper.cell;
  chartAround(expedition, floor);
  const camera = cameraFor(floor);
  const screenX = VIEW.mazeX + (cell.x - camera.x + 0.5) * VIEW.cell;
  const screenY = VIEW.mazeY + (cell.y - camera.y + 0.5) * VIEW.cell;

  for (const fly of floor.fireflies) {
    if (!fly.taken && fly.x === cell.x && fly.y === cell.y) {
      fly.taken = true;
      floor.firefliesFound++;
      floor.score += SCORE.firefly;
      audio.firefly();
      particles.burst(screenX, screenY, "#fff3b0", 16, 70);
      showToast(floor, `Firefly gathered  +${SCORE.firefly}`, 1.3);
    }
  }
  for (const flask of floor.flasks) {
    if (!flask.taken && flask.x === cell.x && flask.y === cell.y) {
      flask.taken = true;
      floor.oil = clamp(floor.oil + 38, 0, 100);
      floor.score += SCORE.flask;
      audio.flask();
      particles.burst(screenX, screenY, "#ffc46a", 18, 80);
      showToast(floor, "Lantern oil refilled  +38%", 2);
    }
  }
  for (const shard of floor.shards) {
    if (!shard.taken && shard.x === cell.x && shard.y === cell.y) {
      shard.taken = true;
      floor.shardsFound++;
      floor.score += SCORE.shard;
      audio.shard(floor.shardsFound, floor.shards.length);
      particles.burst(screenX, screenY, "#c9a6ff", 34, 120);
      showToast(floor, gateOpen(floor)
        ? "Every shard found — the EXIT gate stands open!"
        : `Moon shard found — gate ${floor.shardsFound}/${floor.shards.length}`, 3);
    }
  }
  for (const trap of floor.traps) {
    if (!trap.taken && trap.x === cell.x && trap.y === cell.y) {
      trap.taken = true;
      floor.oil = clamp(floor.oil - 12, 0, 100);
      floor.keeper.hurtFlash = 1;
      audio.thorn();
      particles.burst(screenX, screenY, "#c44b6a", 20, 90);
      showToast(floor, "Thorns! Lantern oil spilled  −12%", 2.2);
    }
  }
  if (cell.x === floor.exit.x && cell.y === floor.exit.y) {
    if (gateOpen(floor)) {
      finishFloor(expedition);
      expedition.screen = "clear";
      audio.floorClear();
      particles.burst(screenX, screenY, "#8ff0b3", 60, 170);
    } else if (lockedCooldown <= 0) {
      lockedCooldown = 2.4;
      audio.locked();
      showToast(floor, `The gate is locked — ${floor.shards.length - floor.shardsFound} moon shard(s) still hidden`, 3);
    }
  }
}

// Deterministic screenshot states (?shot=cover|title|deep|win&seed=1): real
// renders of the game mid-expedition, used for the entry's screenshots.
function applyShotMode(shot) {
  if (!shot) return;
  if (shot === "title") {
    const floor = startFloor(expedition, 0);
    walkCharting(floor, floor.solution.slice(0, 26));
    expedition.screen = "title";
    return;
  }
  if (shot === "cover") {
    const floor = startFloor(expedition, 1);
    const upto = Math.floor(floor.solution.length * 0.42);
    walkCharting(floor, floor.solution.slice(0, upto));
    markShards(floor, 2);
    floor.time = 107;
    floor.steps = 128;
    floor.oil = 68;
    floor.firefliesFound = 9;
    floor.score = 760;
    floor.route = floor.solution.slice(upto, upto + 9);
    showToast(floor, "Moon shard found — gate 2/3", 99);
    expedition.screen = "playing";
    return;
  }
  if (shot === "deep") {
    const floor = startFloor(expedition, 3);
    const upto = Math.floor(floor.solution.length * 0.72);
    walkCharting(floor, floor.solution.slice(0, upto));
    markShards(floor, 3);
    floor.chalk.add(cellKey(floor.solution[8].x, floor.solution[8].y));
    floor.chalk.add(cellKey(floor.solution[24].x, floor.solution[24].y));
    floor.chalkLeft = 10;
    floor.time = 284;
    floor.steps = 231;
    floor.oil = 34;
    floor.firefliesFound = 15;
    floor.score = 1240;
    expedition.totalScore = 2860;
    showToast(floor, "One shard left — the compass needle swings east", 99);
    expedition.screen = "playing";
    return;
  }
  if (shot === "win") {
    const floor = startFloor(expedition, 0);
    walkCharting(floor, floor.solution);
    markShards(floor, floor.shards.length);
    floor.time = 132;
    floor.steps = 96;
    floor.oil = 57;
    floor.firefliesFound = 11;
    floor.score = 915;
    finishFloor(expedition);
    expedition.screen = "clear";
  }
}

function walkCharting(floor, cells) {
  for (const cell of cells) {
    floor.keeper.cell = { ...cell };
    floor.keeper.x = cell.x;
    floor.keeper.y = cell.y;
    chartAround(expedition, floor);
  }
  const last = cells[cells.length - 1] || floor.start;
  floor.keeper.cell = { ...last };
  floor.keeper.x = last.x;
  floor.keeper.y = last.y;
  chartAround(expedition, floor);
}

function markShards(floor, count) {
  floor.shards.forEach((shard, i) => {
    shard.taken = i < count;
  });
  floor.shardsFound = count;
}

function draw(now) {
  const floor = expedition.floor;
  ctx.fillStyle = "#07131c";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawMaze(ctx, expedition, floor, now, hoverCell());
  particles.draw(ctx);
  drawHud(ctx, expedition, floor, now, audio.muted);
  screenButtons = [];
  if (expedition.screen === "title") screenButtons = drawTitleScreen(ctx, expedition, now);
  else if (expedition.screen === "clear") screenButtons = drawFloorClearScreen(ctx, expedition, floor, now);
  else if (expedition.screen === "paused") screenButtons = drawPauseScreen(ctx);
  else if (expedition.screen === "help") screenButtons = drawHelpScreen(ctx);
}

function hoverCell() {
  if (!input.pointer || expedition.screen !== "playing") return null;
  return screenToCell(cameraFor(expedition.floor), input.pointer.x, input.pointer.y);
}

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = clamp((timestamp - lastTimestamp) / 1000, 0, 0.05);
  lastTimestamp = timestamp;
  update(dt, timestamp / 1000);
  draw(timestamp / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for play-testing in the browser console.
window.__lanternAtlas = { expedition, beginExpedition, nextFloor };
