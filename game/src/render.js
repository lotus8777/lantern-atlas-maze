// Maze rendering: stone-and-hedge corridors under lantern light. Charted
// cells stay readable but dim; uncharted cells are ink-dark; the keeper's
// lantern pool, the exit beacon and the dotted click-route sit on top.

import { VIEW } from "./config.js";
import { cellKey } from "./maze.js";
import { gateOpen, sightRadius } from "./state.js";
import { tileNoise, clamp } from "./random.js";
import { drawCrescent, roundedRect } from "./minimap.js";

export function cameraFor(floor) {
  const viewCols = VIEW.mazeW / VIEW.cell;
  const viewRows = VIEW.mazeH / VIEW.cell;
  const clampAxis = (value, size, view) =>
    size <= view ? (size - view) / 2 : clamp(value - view / 2, 0, size - view);
  return {
    x: clampAxis(floor.keeper.x + 0.5, floor.maze.cols, viewCols),
    y: clampAxis(floor.keeper.y + 0.5, floor.maze.rows, viewRows),
  };
}

export function cellToScreen(camera, x, y) {
  return {
    x: VIEW.mazeX + (x - camera.x) * VIEW.cell,
    y: VIEW.mazeY + (y - camera.y) * VIEW.cell,
  };
}

export function screenToCell(camera, px, py) {
  return {
    x: Math.floor(camera.x + (px - VIEW.mazeX) / VIEW.cell),
    y: Math.floor(camera.y + (py - VIEW.mazeY) / VIEW.cell),
  };
}

export function drawMaze(ctx, expedition, floor, now, hoverCell) {
  const palette = floor.spec.palette;
  const camera = cameraFor(floor);
  ctx.save();
  ctx.fillStyle = palette.ink;
  roundedRect(ctx, VIEW.mazeX - 4, VIEW.mazeY - 4, VIEW.mazeW + 8, VIEW.mazeH + 8, 14);
  ctx.fill();
  ctx.beginPath();
  roundedRect(ctx, VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH, 12);
  ctx.clip();
  ctx.fillStyle = palette.ink;
  ctx.fillRect(VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH);

  const x0 = Math.max(0, Math.floor(camera.x) - 1);
  const y0 = Math.max(0, Math.floor(camera.y) - 1);
  const x1 = Math.min(floor.maze.cols - 1, Math.ceil(camera.x + VIEW.mazeW / VIEW.cell) + 1);
  const y1 = Math.min(floor.maze.rows - 1, Math.ceil(camera.y + VIEW.mazeH / VIEW.cell) + 1);
  const sight = sightRadius(expedition, floor);

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) drawFloorTile(ctx, floor, camera, x, y, sight);
  }
  drawRoute(ctx, floor, camera);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) drawWalls(ctx, floor, camera, x, y);
  }
  drawFeatures(ctx, floor, camera, now);
  if (hoverCell) drawHoverCell(ctx, floor, camera, hoverCell);
  drawKeeper(ctx, floor, camera, now);
  drawLanternPool(ctx, floor, camera, sight);
  drawExitBeacon(ctx, floor, camera, now);
  ctx.restore();

  ctx.strokeStyle = "rgba(232,197,120,.45)";
  ctx.lineWidth = 2;
  roundedRect(ctx, VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH, 12);
  ctx.stroke();
  return camera;
}

function tileLight(floor, x, y, sight) {
  if (!floor.charted.has(cellKey(x, y))) return 0;
  const distance = Math.hypot(x - floor.keeper.x, y - floor.keeper.y);
  if (distance <= sight) return 1;
  return 0.42;
}

function drawFloorTile(ctx, floor, camera, x, y, sight) {
  const palette = floor.spec.palette;
  const light = tileLight(floor, x, y, sight);
  const p = cellToScreen(camera, x, y);
  const size = VIEW.cell;
  if (light === 0) {
    ctx.fillStyle = (x + y) % 2 ? "#0a1822" : "#0c1c28";
    ctx.fillRect(p.x, p.y, size + 1, size + 1);
    if (tileNoise(x, y, 31) > 0.86) {
      ctx.fillStyle = "rgba(190,220,255,.28)";
      ctx.beginPath();
      ctx.arc(p.x + 8 + tileNoise(x, y, 32) * 26, p.y + 8 + tileNoise(x, y, 33) * 26, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  ctx.fillStyle = (x + y) % 2 ? palette.floorA : palette.floorB;
  ctx.fillRect(p.x, p.y, size + 1, size + 1);
  // Worn stone path through the middle of every charted corridor.
  ctx.fillStyle = palette.path;
  roundedRect(ctx, p.x + 5, p.y + 5, size - 10, size - 10, 9);
  ctx.fill();
  ctx.strokeStyle = palette.pathEdge;
  ctx.lineWidth = 1.4;
  roundedRect(ctx, p.x + 5, p.y + 5, size - 10, size - 10, 9);
  ctx.stroke();
  // Puddles and pebbles, fixed per tile.
  if (tileNoise(x, y, 41) > 0.78) {
    ctx.fillStyle = palette.water;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(p.x + 13 + tileNoise(x, y, 42) * 16, p.y + 26, 8, 3.6, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = "rgba(70,52,30,.35)";
  for (let i = 0; i < 3; i++) {
    const n = tileNoise(x, y, 50 + i);
    ctx.beginPath();
    ctx.arc(p.x + 9 + n * 24, p.y + 9 + tileNoise(x, y, 60 + i) * 24, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (light < 1) {
    ctx.fillStyle = `rgba(4,14,24,${0.42 * (1 - light) + 0.1})`;
    ctx.fillRect(p.x, p.y, size + 1, size + 1);
  }
}

function drawWalls(ctx, floor, camera, x, y) {
  if (!floor.charted.has(cellKey(x, y))) return;
  const palette = floor.spec.palette;
  const walls = floor.maze.walls[y * floor.maze.cols + x];
  const p = cellToScreen(camera, x, y);
  const size = VIEW.cell;
  const thick = 13;
  const segments = [];
  if (walls & 1) segments.push([p.x - 2, p.y - thick / 2, size + 4, thick]);
  if (walls & 4) segments.push([p.x - 2, p.y + size - thick / 2, size + 4, thick]);
  if (walls & 8) segments.push([p.x - thick / 2, p.y - 2, thick, size + 4]);
  if (walls & 2) segments.push([p.x + size - thick / 2, p.y - 2, thick, size + 4]);
  for (const [sx, sy, sw, sh] of segments) {
    ctx.fillStyle = palette.wallShade;
    roundedRect(ctx, sx, sy + 3, sw, sh, 6);
    ctx.fill();
    ctx.fillStyle = palette.wall;
    roundedRect(ctx, sx, sy, sw, sh, 6);
    ctx.fill();
    ctx.fillStyle = palette.wallTop;
    if (sw > sh) roundedRect(ctx, sx + 2, sy + 1.5, sw - 4, 4.5, 2.5);
    else roundedRect(ctx, sx + 1.5, sy + 2, 4.5, sh - 4, 2.5);
    ctx.fill();
  }
  // Moss and tiny flowers along the wall tops.
  if (walls && tileNoise(x, y, 71) > 0.55) {
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(p.x + 7 + tileNoise(x, y, 72) * 28, p.y + 4, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawRoute(ctx, floor, camera) {
  const route = floor.route.length ? floor.route : floor.hoverRoute;
  if (!route.length) return;
  ctx.save();
  ctx.strokeStyle = floor.route.length ? "rgba(255,217,138,.95)" : "rgba(255,255,255,.55)";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.setLineDash([1, 11]);
  ctx.beginPath();
  const start = cellToScreen(camera, floor.keeper.x, floor.keeper.y);
  ctx.moveTo(start.x + VIEW.cell / 2, start.y + VIEW.cell / 2);
  for (const cell of route) {
    const p = cellToScreen(camera, cell.x, cell.y);
    ctx.lineTo(p.x + VIEW.cell / 2, p.y + VIEW.cell / 2);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFeatures(ctx, floor, camera, now) {
  const centre = (cell) => {
    const p = cellToScreen(camera, cell.x, cell.y);
    return { x: p.x + VIEW.cell / 2, y: p.y + VIEW.cell / 2 };
  };
  const visible = (cell) => floor.charted.has(cellKey(cell.x, cell.y));

  // Start camp flag.
  if (visible(floor.start)) {
    const c = centre(floor.start);
    ctx.strokeStyle = "#6b4a26";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(c.x - 9, c.y + 12); ctx.lineTo(c.x - 9, c.y - 14); ctx.stroke();
    ctx.fillStyle = "#d94f30";
    ctx.beginPath();
    ctx.moveTo(c.x - 9, c.y - 14); ctx.lineTo(c.x + 7, c.y - 9); ctx.lineTo(c.x - 9, c.y - 4);
    ctx.closePath(); ctx.fill();
  }

  for (const trap of floor.traps) {
    if (trap.taken || !visible(trap)) continue;
    const c = centre(trap);
    ctx.strokeStyle = "#3d2b3a";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(c.x + i * 9 - 5, c.y + 11);
      ctx.quadraticCurveTo(c.x + i * 9, c.y - 4, c.x + i * 9 + 6, c.y - 12);
      ctx.stroke();
    }
    ctx.fillStyle = "#c44b6a";
    ctx.beginPath(); ctx.arc(c.x, c.y - 10, 3, 0, Math.PI * 2); ctx.fill();
  }

  for (const flask of floor.flasks) {
    if (flask.taken || !visible(flask)) continue;
    const c = centre(flask);
    const bob = Math.sin(now * 2.4 + flask.x) * 2;
    ctx.fillStyle = "rgba(255,196,106,.3)";
    ctx.beginPath(); ctx.arc(c.x, c.y + bob, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#8a5a2b";
    roundedRect(ctx, c.x - 6, c.y - 6 + bob, 12, 17, 5); ctx.fill();
    ctx.fillStyle = "#ffd98a";
    roundedRect(ctx, c.x - 4, c.y - 1 + bob, 8, 10, 4); ctx.fill();
    ctx.fillStyle = "#5a3a1a";
    ctx.fillRect(c.x - 3, c.y - 11 + bob, 6, 6);
  }

  for (const fly of floor.fireflies) {
    if (fly.taken || !visible(fly)) continue;
    const c = centre(fly);
    const flutter = Math.sin(now * 5 + fly.x * 2.1 + fly.y) * 4;
    ctx.fillStyle = "rgba(255,240,170,.35)";
    ctx.beginPath(); ctx.arc(c.x + flutter, c.y - 4, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff3b0";
    ctx.beginPath(); ctx.arc(c.x + flutter, c.y - 4, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.8)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(c.x + flutter - 6, c.y - 9); ctx.lineTo(c.x + flutter - 1, c.y - 5);
    ctx.moveTo(c.x + flutter + 6, c.y - 9); ctx.lineTo(c.x + flutter + 1, c.y - 5);
    ctx.stroke();
  }

  for (const shard of floor.shards) {
    if (shard.taken || !visible(shard)) continue;
    const c = centre(shard);
    const bob = Math.sin(now * 2 + shard.y) * 3;
    ctx.fillStyle = "rgba(165,120,255,.32)";
    ctx.beginPath(); ctx.arc(c.x, c.y + bob, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(217,184,255,.85)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(c.x, c.y + bob, 14 + Math.sin(now * 3) * 1.6, 0, Math.PI * 2); ctx.stroke();
    drawCrescent(ctx, c.x, c.y + bob, 10, "#c9a6ff");
  }

  drawExitGate(ctx, floor, centre(floor.exit), now);

  ctx.strokeStyle = "#e8e3d5";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  for (const key of floor.chalk) {
    const [cx, cy] = key.split(",").map(Number);
    const c = centre({ x: cx, y: cy });
    ctx.beginPath();
    ctx.moveTo(c.x - 8, c.y - 8); ctx.lineTo(c.x + 8, c.y + 8);
    ctx.moveTo(c.x + 8, c.y - 8); ctx.lineTo(c.x - 8, c.y + 8);
    ctx.stroke();
  }
}

function drawExitGate(ctx, floor, c, now) {
  const open = gateOpen(floor);
  const pulse = 0.5 + 0.5 * Math.sin(now * 2.6);
  ctx.save();
  const glow = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, 54);
  glow.addColorStop(0, open ? "rgba(120,255,180,.75)" : "rgba(255,205,110,.7)");
  glow.addColorStop(1, "rgba(255,205,110,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(c.x, c.y, 54, 0, Math.PI * 2); ctx.fill();
  // Stone arch with a swirling portal.
  ctx.fillStyle = "#4a3a28";
  roundedRect(ctx, c.x - 17, c.y - 20, 8, 36, 4); ctx.fill();
  roundedRect(ctx, c.x + 9, c.y - 20, 8, 36, 4); ctx.fill();
  ctx.beginPath(); ctx.arc(c.x, c.y - 18, 17, Math.PI, 0); ctx.lineTo(c.x + 17, c.y - 10);
  ctx.lineTo(c.x - 17, c.y - 10); ctx.closePath();
  ctx.fillStyle = "#6b5334"; ctx.fill();
  ctx.fillStyle = open ? "#37d67a" : "#8a6a3a";
  ctx.beginPath(); ctx.ellipse(c.x, c.y - 1, 9.5, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = open ? "#d8ffe9" : "#ffe9a8";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y - 1, 5.5 + pulse * 1.6, 10 + pulse * 2.4, now * 0.7, 0, Math.PI * 1.55);
  ctx.stroke();
  // Shard pips over the arch show what the gate still wants.
  floor.shards.forEach((shard, i) => {
    const px = c.x + (i - (floor.shards.length - 1) / 2) * 13;
    drawCrescent(ctx, px, c.y - 27, 5.2, shard.taken ? "#ffe9a8" : "rgba(60,44,24,.85)");
  });
  ctx.font = "800 13px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#10222e";
  const label = open ? "EXIT OPEN" : "EXIT — LOCKED";
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = open ? "#8ff0b3" : "#ffd98a";
  roundedRect(ctx, c.x - w / 2, c.y + 17, w, 19, 9); ctx.fill();
  ctx.fillStyle = "#17301f";
  ctx.fillText(label, c.x, c.y + 31);
  ctx.restore();
}

function drawHoverCell(ctx, floor, camera, cell) {
  if (cell.x < 0 || cell.y < 0 || cell.x >= floor.maze.cols || cell.y >= floor.maze.rows) return;
  const p = cellToScreen(camera, cell.x, cell.y);
  ctx.strokeStyle = "rgba(255,255,255,.75)";
  ctx.lineWidth = 2;
  roundedRect(ctx, p.x + 3, p.y + 3, VIEW.cell - 6, VIEW.cell - 6, 8);
  ctx.stroke();
}

function drawKeeper(ctx, floor, camera, now) {
  const keeper = floor.keeper;
  const p = cellToScreen(camera, keeper.x, keeper.y);
  const cx = p.x + VIEW.cell / 2;
  const bob = keeper.moving ? Math.abs(Math.sin(keeper.walkPhase * 9)) * 3 : Math.sin(now * 2) * 1.2;
  const cy = p.y + VIEW.cell / 2 - bob;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.35)";
  ctx.beginPath(); ctx.ellipse(cx, p.y + VIEW.cell - 7, 13, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.fillStyle = keeper.hurtFlash > 0 ? "#e05a4a" : "#31556e";
  ctx.beginPath();
  ctx.moveTo(cx, cy - 13);
  ctx.quadraticCurveTo(cx + 14, cy + 2, cx + 11, cy + 16);
  ctx.quadraticCurveTo(cx, cy + 20, cx - 11, cy + 16);
  ctx.quadraticCurveTo(cx - 14, cy + 2, cx, cy - 13);
  ctx.fill();
  ctx.fillStyle = "#e8c578";
  ctx.fillRect(cx - 8, cy + 9, 16, 3.4);
  // Face and wide keeper's hat.
  ctx.fillStyle = "#f2c99a";
  ctx.beginPath(); ctx.arc(cx, cy - 11, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#22384a";
  ctx.beginPath(); ctx.arc(cx - 2.6, cy - 11, 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 2.6, cy - 11, 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#7a4a2b";
  ctx.beginPath(); ctx.ellipse(cx, cy - 16, 13.5, 4.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx, cy - 19, 7.6, 5.4, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#ffd98a";
  ctx.fillRect(cx - 7.6, cy - 18.4, 15.2, 2.6);
  // Lantern arm, swinging as the keeper walks.
  const swing = keeper.moving ? Math.sin(keeper.walkPhase * 9) * 3.4 : Math.sin(now * 2) * 1.4;
  const lx = cx + 15;
  const ly = cy + 6 + swing;
  ctx.strokeStyle = "#31556e";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(cx + 8, cy + 1); ctx.lineTo(lx, ly - 5); ctx.stroke();
  ctx.fillStyle = "rgba(255,205,110,.4)";
  ctx.beginPath(); ctx.arc(lx, ly + 3, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3a2c1a";
  roundedRect(ctx, lx - 5.5, ly - 4, 11, 14, 3); ctx.fill();
  ctx.fillStyle = "#ffd166";
  roundedRect(ctx, lx - 3.4, ly - 1.4, 6.8, 8.6, 2.4); ctx.fill();
  ctx.restore();
}

function drawLanternPool(ctx, floor, camera, sight) {
  const p = cellToScreen(camera, floor.keeper.x, floor.keeper.y);
  const cx = p.x + VIEW.cell / 2;
  const cy = p.y + VIEW.cell / 2;
  const radius = sight * VIEW.cell * 1.18;
  const gradient = ctx.createRadialGradient(cx, cy, radius * 0.25, cx, cy, radius);
  gradient.addColorStop(0, "rgba(255,205,110,0.16)");
  gradient.addColorStop(0.72, "rgba(255,190,90,0.05)");
  gradient.addColorStop(1, "rgba(3,12,20,0.42)");
  ctx.fillStyle = gradient;
  ctx.fillRect(VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH);
}

// A golden beacon at the viewport edge always points at the gate, so the way
// out is marked and worth finding even before it is charted.
function drawExitBeacon(ctx, floor, camera, now) {
  const exitScreen = cellToScreen(camera, floor.exit.x, floor.exit.y);
  const ex = exitScreen.x + VIEW.cell / 2;
  const ey = exitScreen.y + VIEW.cell / 2;
  const inside = ex > VIEW.mazeX + 40 && ex < VIEW.mazeX + VIEW.mazeW - 40 &&
    ey > VIEW.mazeY + 40 && ey < VIEW.mazeY + VIEW.mazeH - 40;
  if (inside) return;
  const keeperScreen = cellToScreen(camera, floor.keeper.x, floor.keeper.y);
  const kx = keeperScreen.x + VIEW.cell / 2;
  const ky = keeperScreen.y + VIEW.cell / 2;
  const angle = Math.atan2(ey - ky, ex - kx);
  const bx = clamp(kx + Math.cos(angle) * 330, VIEW.mazeX + 52, VIEW.mazeX + VIEW.mazeW - 52);
  const by = clamp(ky + Math.sin(angle) * 230, VIEW.mazeY + 44, VIEW.mazeY + VIEW.mazeH - 44);
  const steps = Math.abs(floor.exit.x - Math.round(floor.keeper.x)) +
    Math.abs(floor.exit.y - Math.round(floor.keeper.y));
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(angle);
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.font = "800 14px Georgia, serif";
  ctx.textAlign = "center";
  const label = `EXIT ${steps}`;
  const w = ctx.measureText(label).width + 18;
  ctx.fillStyle = "rgba(16,34,46,.88)";
  roundedRect(ctx, bx - w / 2, by + 14, w, 22, 11); ctx.fill();
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = 1.6;
  roundedRect(ctx, bx - w / 2, by + 14, w, 22, 11); ctx.stroke();
  ctx.fillStyle = "#ffe9a8";
  ctx.fillText(label, bx, by + 29);
  void now;
}
