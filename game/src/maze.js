// Maze generation and route-finding. A floor is a grid of cells; each cell
// stores a wall bitmask (1 north, 2 east, 4 south, 8 west). Floors are carved
// with a recursive backtracker, then braided: some dead ends are opened into
// loops so a wrong turn is a detour with a price, not a dead stop.

import { DIRS } from "./config.js";

export const cellKey = (x, y) => `${x},${y}`;

export function generateMaze(cols, rows, rng, braidRatio) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }];
  visited[(rows - 1) * cols] = 1;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny * cols + nx];
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const dir = rng.pick(options);
    const nx = current.x + dir.dx;
    const ny = current.y + dir.dy;
    walls[current.y * cols + current.x] &= ~dir.bit;
    walls[ny * cols + nx] &= ~dir.opposite;
    visited[ny * cols + nx] = 1;
    stack.push({ x: nx, y: ny });
  }
  braidDeadEnds(walls, cols, rows, rng, braidRatio);
  return { cols, rows, walls };
}

function braidDeadEnds(walls, cols, rows, rng, ratio) {
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const open = DIRS.filter((dir) => !(walls[y * cols + x] & dir.bit)).length;
      if (open !== 1 || rng() > ratio) continue;
      const closed = DIRS.filter((dir) => {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows && (walls[y * cols + x] & dir.bit);
      });
      if (!closed.length) continue;
      const dir = rng.pick(closed);
      walls[y * cols + x] &= ~dir.bit;
      walls[(y + dir.dy) * cols + (x + dir.dx)] &= ~dir.opposite;
    }
  }
}

export function canWalk(maze, x, y, dir) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return false;
  return !(maze.walls[y * maze.cols + x] & dir.bit);
}

export function neighbours(maze, x, y) {
  const result = [];
  for (const dir of DIRS) {
    if (canWalk(maze, x, y, dir)) result.push({ x: x + dir.dx, y: y + dir.dy, dir });
  }
  return result;
}

// Breadth-first distances from one cell to every reachable cell.
export function distanceField(maze, start) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[start.y * maze.cols + start.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of neighbours(maze, current.x, current.y)) {
      const index = next.y * maze.cols + next.x;
      if (dist[index] === -1) {
        dist[index] = dist[current.y * maze.cols + current.x] + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest route as a list of cells (excluding the start, including the goal).
export function findPath(maze, start, goal) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const parent = new Map();
  const seen = new Set([cellKey(start.x, start.y)]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of neighbours(maze, current.x, current.y)) {
      const key = cellKey(next.x, next.y);
      if (seen.has(key)) continue;
      seen.add(key);
      parent.set(key, current);
      if (next.x === goal.x && next.y === goal.y) {
        const path = [next];
        let cursor = current;
        while (!(cursor.x === start.x && cursor.y === start.y)) {
          path.unshift(cursor);
          cursor = parent.get(cellKey(cursor.x, cursor.y));
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

export function deadEnds(maze) {
  const result = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (neighbours(maze, x, y).length === 1) result.push({ x, y });
    }
  }
  return result;
}

// Scatter features with intent: moon shards sit in dead ends far from the
// start and off the direct route, so earning the gate means exploring;
// fireflies reward detours; oil flasks hide mid-maze; thorn traps guard
// junctions where a hurried keeper cuts corners.
export function placeFeatures(maze, floor, rng, trapScale) {
  const start = { x: 0, y: maze.rows - 1 };
  const fromStart = distanceField(maze, start);
  let exit = start;
  let best = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = fromStart[y * maze.cols + x];
      if (d > best) {
        best = d;
        exit = { x, y };
      }
    }
  }
  const solution = findPath(maze, start, exit) || [];
  const onSolution = new Set(solution.map((c) => cellKey(c.x, c.y)));
  onSolution.add(cellKey(start.x, start.y));
  const taken = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);
  const claim = (cell) => taken.add(cellKey(cell.x, cell.y));
  const free = (cell) => !taken.has(cellKey(cell.x, cell.y));

  const ends = rng.shuffle(deadEnds(maze).filter(free));
  ends.sort((a, b) => fromStart[b.y * maze.cols + b.x] - fromStart[a.y * maze.cols + a.x]);
  const shards = [];
  for (const cell of ends) {
    if (shards.length >= floor.shards) break;
    if (shards.some((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) < 5)) continue;
    shards.push({ ...cell, taken: false });
    claim(cell);
  }
  while (shards.length < floor.shards) {
    const cell = { x: rng.int(maze.cols), y: rng.int(maze.rows) };
    if (!free(cell) || fromStart[cell.y * maze.cols + cell.x] < 6) continue;
    shards.push({ ...cell, taken: false });
    claim(cell);
  }

  const scatter = (count, predicate) => {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard++ < 4000) {
      const cell = { x: rng.int(maze.cols), y: rng.int(maze.rows) };
      if (!free(cell) || !predicate(cell)) continue;
      placed.push({ ...cell, taken: false });
      claim(cell);
    }
    return placed;
  };

  const fireflies = scatter(floor.fireflies, (cell) =>
    fromStart[cell.y * maze.cols + cell.x] > 3 && rng() < (onSolution.has(cellKey(cell.x, cell.y)) ? 0.35 : 0.9));
  const flasks = scatter(floor.flasks, (cell) =>
    fromStart[cell.y * maze.cols + cell.x] > maze.cols * 0.45);
  const trapCount = Math.round(floor.traps * trapScale);
  const traps = scatter(trapCount, (cell) =>
    fromStart[cell.y * maze.cols + cell.x] > 5 && neighbours(maze, cell.x, cell.y).length >= 2);

  return { start, exit, solution, shards, fireflies, flasks, traps, parSteps: solution.length };
}
