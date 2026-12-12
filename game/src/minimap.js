// The atlas map: a parchment panel that fills in as the lantern charts the
// floor. Only charted cells are inked; the keeper, chalk marks, found shards
// and (once charted) the gate are drawn on top.

import { cellKey } from "./maze.js";
import { gateOpen } from "./state.js";

export function drawAtlasMap(ctx, floor, x, y, w, h, now) {
  ctx.save();
  parchmentPanel(ctx, x, y, w, h);
  const pad = 14;
  const mapW = w - pad * 2;
  const mapH = h - pad * 2 - 26;
  const cellW = mapW / floor.maze.cols;
  const cellH = mapH / floor.maze.rows;
  const cell = Math.min(cellW, cellH);
  const ox = x + pad + (mapW - cell * floor.maze.cols) / 2;
  const oy = y + pad + 22 + (mapH - cell * floor.maze.rows) / 2;

  ctx.fillStyle = "#5a4326";
  ctx.font = "700 15px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("ATLAS MAP — charted as you go", x + pad, y + 24);

  // Uncharted parchment is muted and blank; charted corridors are inked in
  // on warm paper, so the filled part of the map reads at a glance.
  ctx.fillStyle = "rgba(105, 82, 52, 0.38)";
  ctx.fillRect(ox, oy, cell * floor.maze.cols, cell * floor.maze.rows);
  for (let cy = 0; cy < floor.maze.rows; cy++) {
    for (let cx = 0; cx < floor.maze.cols; cx++) {
      if (!floor.charted.has(cellKey(cx, cy))) continue;
      ctx.fillStyle = "rgba(255, 248, 220, 0.88)";
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell, cell);
    }
  }
  ctx.strokeStyle = "#4a351d";
  ctx.lineWidth = Math.max(1.4, cell * 0.22);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let cy = 0; cy < floor.maze.rows; cy++) {
    for (let cx = 0; cx < floor.maze.cols; cx++) {
      if (!floor.charted.has(cellKey(cx, cy))) continue;
      const walls = floor.maze.walls[cy * floor.maze.cols + cx];
      const px = ox + cx * cell;
      const py = oy + cy * cell;
      if (walls & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (cy === floor.maze.rows - 1 && (walls & 4)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (cx === floor.maze.cols - 1 && (walls & 2)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();

  // Chalk marks the keeper left for the way back.
  ctx.strokeStyle = "#b03a2e";
  ctx.lineWidth = 1.8;
  for (const key of floor.chalk) {
    const [cx, cy] = key.split(",").map(Number);
    const px = ox + (cx + 0.5) * cell;
    const py = oy + (cy + 0.5) * cell;
    const r = cell * 0.3;
    ctx.beginPath();
    ctx.moveTo(px - r, py - r); ctx.lineTo(px + r, py + r);
    ctx.moveTo(px + r, py - r); ctx.lineTo(px - r, py + r);
    ctx.stroke();
  }

  // Moon shards already found stay marked; the gate appears once charted.
  for (const shard of floor.shards) {
    if (!floor.charted.has(cellKey(shard.x, shard.y))) continue;
    drawCrescent(ctx, ox + (shard.x + 0.5) * cell, oy + (shard.y + 0.5) * cell,
      Math.max(3.4, cell * 0.34), shard.taken ? "rgba(90,67,38,.45)" : "#7a4fd0");
  }
  if (floor.charted.has(cellKey(floor.exit.x, floor.exit.y))) {
    const gx = ox + (floor.exit.x + 0.5) * cell;
    const gy = oy + (floor.exit.y + 0.5) * cell;
    ctx.fillStyle = gateOpen(floor) ? "#1d8a4e" : "#b03a2e";
    ctx.beginPath();
    ctx.arc(gx, gy, Math.max(4, cell * 0.42), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff7e0";
    ctx.font = `700 ${Math.max(9, cell * 0.8)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.fillText("EXIT", gx, gy - Math.max(7, cell * 0.62));
  }

  // The keeper, pulsing so the eye finds it at screenshot size.
  const kx = ox + (floor.keeper.x + 0.5) * cell;
  const ky = oy + (floor.keeper.y + 0.5) * cell;
  const pulse = 1 + 0.22 * Math.sin(now * 4);
  ctx.fillStyle = "rgba(255, 190, 70, 0.4)";
  ctx.beginPath();
  ctx.arc(kx, ky, Math.max(6, cell * 0.85) * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#d94f30";
  ctx.strokeStyle = "#fff7e0";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(kx, ky, Math.max(3.6, cell * 0.4), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function parchmentPanel(ctx, x, y, w, h) {
  const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
  gradient.addColorStop(0, "#f3e3bc");
  gradient.addColorStop(0.55, "#ecd9ab");
  gradient.addColorStop(1, "#e0c78f");
  ctx.fillStyle = gradient;
  roundedRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(122, 90, 48, 0.65)";
  ctx.lineWidth = 2;
  roundedRect(ctx, x + 4, y + 4, w - 8, h - 8, 9);
  ctx.stroke();
}

export function drawCrescent(ctx, x, y, r, colour) {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.arc(x + r * 0.45, y - r * 0.25, r * 0.82, 0, Math.PI * 2, true);
  ctx.fill("evenodd");
  ctx.restore();
}

export function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
