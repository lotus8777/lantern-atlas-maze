// Run state: one expedition across five floors. A floor holds its maze, the
// keeper's smooth position, what the lantern has charted, and the counted run
// (time, steps, oil, shards, score) the judge and the player both read.

import { DIFFICULTIES, FLOORS, SCORE } from "./config.js";
import { generateMaze, placeFeatures, cellKey } from "./maze.js";
import { makeRng, clamp } from "./random.js";

export function createExpedition(seed, difficultyIndex = 1) {
  return {
    seed,
    difficulty: DIFFICULTIES[difficultyIndex],
    difficultyIndex,
    floorIndex: 0,
    totalScore: 0,
    totalTime: 0,
    totalSteps: 0,
    floorsCleared: [],
    screen: "title",
    floor: null,
  };
}

export function startFloor(expedition, floorIndex) {
  const spec = FLOORS[Math.min(floorIndex, FLOORS.length - 1)];
  const deeper = Math.max(0, floorIndex - (FLOORS.length - 1));
  const bonus = expedition.difficulty.sizeBonus + deeper * 2;
  const cols = spec.cols + bonus;
  const rows = spec.rows + Math.floor(bonus / 2);
  const rng = makeRng(expedition.seed + floorIndex * 7919);
  const maze = generateMaze(cols, rows, rng, spec.braid);
  const features = placeFeatures(maze, spec, rng, expedition.difficulty.traps);
  const floor = {
    index: floorIndex,
    spec,
    maze,
    ...features,
    keeper: {
      cell: { ...features.start },
      x: features.start.x,
      y: features.start.y,
      facing: "east",
      moving: null,
      walkPhase: 0,
      hurtFlash: 0,
    },
    charted: new Set(),
    chalk: new Set(),
    chalkLeft: 12,
    route: [],
    hoverRoute: [],
    time: 0,
    steps: 0,
    oil: 100,
    shardsFound: 0,
    firefliesFound: 0,
    score: 0,
    toast: null,
    toastTime: 0,
    gateAnnounced: false,
    finished: null,
    camera: { x: features.start.x, y: features.start.y },
  };
  expedition.floor = floor;
  expedition.floorIndex = floorIndex;
  chartAround(expedition, floor);
  return floor;
}

// The lantern charts every cell it can see; charted cells stay on the atlas
// map for good, which is how the map fills as the keeper goes.
export function chartAround(expedition, floor) {
  const sight = sightRadius(expedition, floor);
  const cx = Math.round(floor.keeper.x);
  const cy = Math.round(floor.keeper.y);
  const reach = Math.ceil(sight);
  for (let y = cy - reach; y <= cy + reach; y++) {
    for (let x = cx - reach; x <= cx + reach; x++) {
      if (x < 0 || y < 0 || x >= floor.maze.cols || y >= floor.maze.rows) continue;
      const distance = Math.hypot(x - floor.keeper.x, y - floor.keeper.y);
      if (distance <= sight) floor.charted.add(cellKey(x, y));
    }
  }
}

export function sightRadius(expedition, floor) {
  const base = expedition.difficulty.sight;
  if (floor.oil > 25) return base;
  return base * (0.55 + 0.45 * (floor.oil / 25));
}

export function exploredPercent(floor) {
  return Math.round((100 * floor.charted.size) / (floor.maze.cols * floor.maze.rows));
}

export function gateOpen(floor) {
  return floor.shardsFound >= floor.shards.length;
}

export function showToast(floor, text, seconds = 2.6) {
  floor.toast = text;
  floor.toastTime = seconds;
}

// Score the finished floor: clear bonus, par-time bonus, charting bonus and
// a star rating the win screen can show at a glance.
export function finishFloor(expedition) {
  const floor = expedition.floor;
  const parBonus = Math.max(0, Math.round((floor.spec.parSeconds - floor.time) * SCORE.parBonusPerSecond));
  const chartBonus = exploredPercent(floor) * SCORE.exploredPercent;
  const total = floor.score + SCORE.floorClear + parBonus + chartBonus;
  const stars = floor.time <= floor.spec.parSeconds && floor.firefliesFound >= floor.fireflies.length * 0.5
    ? 3
    : floor.time <= floor.spec.parSeconds * 1.6
      ? 2
      : 1;
  floor.finished = { total, parBonus, chartBonus, stars, clearBonus: SCORE.floorClear };
  expedition.totalScore += total;
  expedition.totalTime += floor.time;
  expedition.totalSteps += floor.steps;
  expedition.floorsCleared.push(floor.index);
  return floor.finished;
}

export function drainOil(expedition, floor, dt, sprinting) {
  const rate = expedition.difficulty.oilDrain * (sprinting ? 2.4 : 1);
  floor.oil = clamp(floor.oil - rate * dt, 0, 100);
}
