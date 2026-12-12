// Full-screen moments: the title with its difficulty choice, the floor-clear
// tally with stars, pause and help. Each returns its clickable buttons.

import { VIEW, DIFFICULTIES, FLOORS } from "./config.js";
import { exploredPercent } from "./state.js";
import { formatTime } from "./random.js";
import { drawButton } from "./hud.js";
import { drawCrescent, roundedRect } from "./minimap.js";

function dimBackdrop(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(5,16,24,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function panel(ctx, x, y, w, h) {
  const gradient = ctx.createLinearGradient(x, y, x, y + h);
  gradient.addColorStop(0, "#14303c");
  gradient.addColorStop(1, "#0d2233");
  ctx.fillStyle = gradient;
  roundedRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = "rgba(232,197,120,.65)";
  ctx.lineWidth = 2.2;
  roundedRect(ctx, x, y, w, h, 18);
  ctx.stroke();
}

export function drawTitleScreen(ctx, expedition, now) {
  dimBackdrop(ctx, 0.5);
  const x = 250, y = 58, w = 780, h = 604;
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.textAlign = "center";
  drawCrescent(ctx, x + w / 2, y + 62, 26, "#ffd98a");
  ctx.fillStyle = "#ffd98a";
  ctx.font = "800 64px Georgia, serif";
  ctx.fillText("LANTERN ATLAS", x + w / 2, y + 138);
  ctx.fillStyle = "#cfe3d8";
  ctx.font = "italic 600 21px Georgia, serif";
  ctx.fillText("Chart the drowned maze. Gather the moon shards. Open the gate.", x + w / 2, y + 172);

  const features = [
    ["✦", "A map that fills as you go — every lantern-lit corridor is inked in"],
    ["☾", "Moon shards hide in dead ends; the gate opens only for a full set"],
    ["◷", "Every run is timed and counted: steps, charted %, oil and score"],
    ["✦", "Fireflies, oil flasks, thorn traps and chalk marks for the way back"],
  ];
  ctx.textAlign = "left";
  features.forEach(([icon, text], i) => {
    const fy = y + 216 + i * 36;
    ctx.fillStyle = "#ffd98a";
    ctx.font = "700 20px Georgia, serif";
    ctx.fillText(icon, x + 92, fy);
    ctx.fillStyle = "#e8dcc0";
    ctx.font = "600 18.5px Georgia, serif";
    ctx.fillText(text, x + 128, fy);
  });

  ctx.textAlign = "center";
  ctx.fillStyle = "#8fb8a8";
  ctx.font = "700 13px Georgia, serif";
  ctx.fillText("CHOOSE YOUR EXPEDITION", x + w / 2, y + 386);
  const buttons = DIFFICULTIES.map((difficulty, i) => ({
    id: `difficulty-${i}`,
    label: difficulty.label,
    x: x + 70 + i * 222,
    y: y + 400,
    w: 202,
    h: 46,
  }));
  buttons.forEach((button, i) =>
    drawButton(ctx, button, button.label, expedition.difficultyIndex === i));
  ctx.fillStyle = "#cfe3d8";
  ctx.font = "italic 600 16.5px Georgia, serif";
  ctx.fillText(expedition.difficulty.blurb, x + w / 2, y + 474);

  const start = { id: "start", label: "▶  Begin Floor I — Mosslight Entry", x: x + 190, y: y + 492, w: 400, h: 56 };
  const pulse = 0.5 + 0.5 * Math.sin(now * 3);
  ctx.fillStyle = `rgba(255,209,102,${0.16 + pulse * 0.14})`;
  roundedRect(ctx, start.x - 6, start.y - 6, start.w + 12, start.h + 12, 16);
  ctx.fill();
  drawButton(ctx, start, start.label, true);
  ctx.fillStyle = "rgba(207,227,216,.8)";
  ctx.font = "600 15px Georgia, serif";
  ctx.fillText("WASD / arrows or click to walk · Shift sprint · Space chalk · M sound", x + w / 2, y + 580);
  ctx.restore();
  return [...buttons, start];
}

export function drawFloorClearScreen(ctx, expedition, floor, now) {
  dimBackdrop(ctx, 0.55);
  const x = 330, y = 76, w = 620, h = 568;
  panel(ctx, x, y, w, h);
  const result = floor.finished;
  const lastFloor = floor.index >= FLOORS.length - 1;
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "#8ff0b3";
  ctx.font = "800 44px Georgia, serif";
  ctx.fillText(lastFloor ? "THE CROWN IS YOURS" : "FLOOR CHARTED!", x + w / 2, y + 72);
  ctx.fillStyle = "#cfe3d8";
  ctx.font = "italic 600 19px Georgia, serif";
  ctx.fillText(floor.spec.name, x + w / 2, y + 104);

  for (let i = 0; i < 3; i++) {
    drawStar(ctx, x + w / 2 + (i - 1) * 76, y + 158, 30, i < result.stars ? "#ffd166" : "rgba(255,255,255,.18)");
  }

  const rows = [
    ["Time", `${formatTime(floor.time)}  (par ${formatTime(floor.spec.parSeconds)})`],
    ["Steps counted", String(floor.steps)],
    ["Maze charted", `${exploredPercent(floor)}% of ${floor.maze.cols}×${floor.maze.rows}`],
    ["Moon shards", `${floor.shardsFound} / ${floor.shards.length}`],
    ["Fireflies", `${floor.firefliesFound} / ${floor.fireflies.length}`],
    ["Par bonus", `+${result.parBonus}`],
    ["Charting bonus", `+${result.chartBonus}`],
    ["Floor score", String(result.total)],
    ["Expedition total", String(expedition.totalScore)],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 210 + i * 30;
    const strong = i >= rows.length - 2;
    ctx.textAlign = "left";
    ctx.fillStyle = strong ? "#ffd98a" : "#a9c6b8";
    ctx.font = `${strong ? "800" : "600"} 18px Georgia, serif`;
    ctx.fillText(label, x + 90, ry);
    ctx.textAlign = "right";
    ctx.fillStyle = strong ? "#fff7e0" : "#e8dcc0";
    ctx.fillText(value, x + w - 90, ry);
  });

  const next = {
    id: "next-floor",
    label: lastFloor ? "▶  Descend deeper (endless)" : `▶  ${FLOORS[floor.index + 1].name}`,
    x: x + 110, y: y + h - 76, w: 400, h: 54,
  };
  drawButton(ctx, next, next.label, true);
  void now;
  ctx.restore();
  return [next];
}

export function drawPauseScreen(ctx) {
  dimBackdrop(ctx, 0.6);
  const x = 440, y = 220, w = 400, h = 280;
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd98a";
  ctx.font = "800 40px Georgia, serif";
  ctx.fillText("PAUSED", x + w / 2, y + 72);
  ctx.fillStyle = "#cfe3d8";
  ctx.font = "600 17px Georgia, serif";
  ctx.fillText("The lantern waits. The clock does not run.", x + w / 2, y + 106);
  ctx.restore();
  const buttons = [
    { id: "resume", label: "▶  Keep charting", x: x + 70, y: y + 132, w: 260, h: 48 },
    { id: "restart", label: "Restart this floor", x: x + 70, y: y + 192, w: 260, h: 48 },
  ];
  drawButton(ctx, buttons[0], buttons[0].label, true);
  drawButton(ctx, buttons[1], buttons[1].label);
  return buttons;
}

export function drawHelpScreen(ctx) {
  dimBackdrop(ctx, 0.66);
  const x = 300, y = 96, w = 680, h = 528;
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd98a";
  ctx.font = "800 36px Georgia, serif";
  ctx.fillText("HOW TO CHART A FLOOR", x + w / 2, y + 62);
  const lines = [
    ["Walk", "WASD, arrow keys, or click any charted corridor"],
    ["Sprint", "Hold Shift — faster, but the lantern burns oil"],
    ["Chalk", "Space leaves a mark on the floor and the atlas map"],
    ["Moon shards", "Hidden in dead ends; collect every one to open the gate"],
    ["Exit gate", "The golden beacon always points to it; enter when open"],
    ["Lantern oil", "Drains as you explore; flasks refill it, thorns spill it"],
    ["Atlas map", "Fills in as you go — blank parchment is still unknown"],
    ["Score", "Fireflies, shards, par time and charted % all count"],
  ];
  lines.forEach(([label, text], i) => {
    const ly = y + 112 + i * 44;
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffd98a";
    ctx.font = "800 18px Georgia, serif";
    ctx.fillText(label, x + 56, ly);
    ctx.fillStyle = "#e8dcc0";
    ctx.font = "600 17.5px Georgia, serif";
    ctx.fillText(text, x + 196, ly);
  });
  ctx.restore();
  const close = { id: "close-help", label: "Back to the maze", x: x + 210, y: y + h - 70, w: 260, h: 48 };
  drawButton(ctx, close, close.label, true);
  return [close];
}

function drawStar(ctx, cx, cy, r, colour) {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? r * 0.45 : r;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
