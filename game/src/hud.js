// Heads-up display: the counted run across the top (time, steps, charted,
// score), the objective and lantern oil beside the atlas map, and the
// controls along the bottom. Buttons are plain rectangles the input layer
// hit-tests, so keyboard and mouse both drive the same actions.

import { VIEW } from "./config.js";
import { exploredPercent, gateOpen } from "./state.js";
import { formatTime, clamp } from "./random.js";
import { drawAtlasMap, drawCrescent, roundedRect } from "./minimap.js";

export const HUD_BUTTONS = [
  { id: "pause", label: "Pause  P", x: VIEW.sideX, y: 636, w: 82, h: 34 },
  { id: "restart", label: "Restart  R", x: VIEW.sideX + 90, y: 636, w: 96, h: 34 },
  { id: "mute", label: "Sound  M", x: VIEW.sideX + 194, y: 636, w: 82, h: 34 },
  { id: "help", label: "Help  H", x: VIEW.sideX + 284, y: 636, w: 68, h: 34 },
];

export function drawHud(ctx, expedition, floor, now, muted) {
  drawTopBar(ctx, expedition, floor);
  drawAtlasMap(ctx, floor, VIEW.sideX, VIEW.mazeY, VIEW.sideW, 300, now);
  drawObjectivePanel(ctx, expedition, floor, now);
  for (const button of HUD_BUTTONS) {
    drawButton(ctx, button, button.id === "mute" && muted ? "Muted  M" : button.label);
  }
  drawControlHints(ctx);
  if (floor.toast && floor.toastTime > 0) drawToast(ctx, floor);
}

function drawTopBar(ctx, expedition, floor) {
  ctx.save();
  ctx.fillStyle = "rgba(10,28,40,.92)";
  roundedRect(ctx, 12, 10, VIEW.width - 24, 46, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(232,197,120,.4)";
  ctx.lineWidth = 1.6;
  roundedRect(ctx, 12, 10, VIEW.width - 24, 46, 12);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd98a";
  ctx.font = "800 21px Georgia, serif";
  ctx.fillText("✦ LANTERN ATLAS", 26, 40);
  ctx.fillStyle = "#cfe3d8";
  ctx.font = "600 16px Georgia, serif";
  ctx.fillText(floor.spec.name, 252, 40);

  const stats = [
    ["TIME", formatTime(floor.time)],
    ["STEPS", String(floor.steps)],
    ["CHARTED", `${exploredPercent(floor)}%`],
    ["SCORE", String(expedition.totalScore + (floor.finished ? 0 : floor.score))],
  ];
  let x = 636;
  for (const [label, value] of stats) {
    ctx.fillStyle = "#8fb8a8";
    ctx.font = "700 11px Georgia, serif";
    ctx.fillText(label, x, 28);
    ctx.fillStyle = "#fff7e0";
    ctx.font = "800 21px Georgia, serif";
    ctx.fillText(value, x, 49);
    x += label === "CHARTED" ? 118 : 104;
  }
  ctx.restore();
}

function drawObjectivePanel(ctx, expedition, floor, now) {
  const x = VIEW.sideX;
  const y = VIEW.mazeY + 312;
  const w = VIEW.sideW;
  const h = 248;
  ctx.save();
  ctx.fillStyle = "rgba(12,32,44,.94)";
  roundedRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(232,197,120,.4)";
  ctx.lineWidth = 1.6;
  roundedRect(ctx, x, y, w, h, 12);
  ctx.stroke();

  const open = gateOpen(floor);
  ctx.textAlign = "left";
  ctx.fillStyle = open ? "#8ff0b3" : "#ffd98a";
  ctx.font = "800 19px Georgia, serif";
  ctx.fillText(open ? "The gate stands open — go!" : "Find the moon shards", x + 18, y + 32);

  // Shard pips, big enough to read in a thumbnail.
  floor.shards.forEach((shard, i) => {
    const px = x + 32 + i * 38;
    ctx.fillStyle = shard.taken ? "rgba(201,166,255,.28)" : "rgba(255,255,255,.08)";
    ctx.beginPath(); ctx.arc(px, y + 62, 17, 0, Math.PI * 2); ctx.fill();
    drawCrescent(ctx, px, y + 62, 11, shard.taken ? "#c9a6ff" : "rgba(160,170,180,.55)");
  });
  ctx.fillStyle = "#e8dcc0";
  ctx.font = "700 17px Georgia, serif";
  ctx.fillText(`${floor.shardsFound} / ${floor.shards.length} shards`, x + 32 + floor.shards.length * 38 + 6, y + 68);

  drawCompass(ctx, floor, x + w - 44, y + 62, now);

  // Lantern oil: the price of every wrong turn.
  ctx.fillStyle = "#8fb8a8";
  ctx.font = "700 12px Georgia, serif";
  ctx.fillText("LANTERN OIL", x + 18, y + 104);
  ctx.fillStyle = "rgba(255,255,255,.12)";
  roundedRect(ctx, x + 18, y + 112, w - 36, 18, 9);
  ctx.fill();
  const oilColour = floor.oil > 45 ? "#ffc46a" : floor.oil > 20 ? "#ff9a4a" : "#e05a4a";
  ctx.fillStyle = oilColour;
  if (floor.oil > 1) {
    roundedRect(ctx, x + 20, y + 114, (w - 40) * clamp(floor.oil / 100, 0, 1), 14, 7);
    ctx.fill();
  }
  ctx.fillStyle = "#10222e";
  ctx.font = "800 13px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(`${Math.round(floor.oil)}%${floor.oil <= 20 ? " — light shrinking!" : ""}`, x + w / 2, y + 126);
  ctx.textAlign = "left";

  const rows = [
    ["Fireflies gathered", `${floor.firefliesFound} / ${floor.fireflies.length}`, "#fff3b0"],
    ["Chalk marks left", `${floor.chalkLeft}  (Space to mark)`, "#e8e3d5"],
    ["Par time", formatTime(floor.spec.parSeconds), "#9fe3ff"],
    ["Difficulty", expedition.difficulty.label, "#d9b8ff"],
  ];
  rows.forEach(([label, value, colour], i) => {
    const ry = y + 158 + i * 27;
    ctx.fillStyle = "#a9c6b8";
    ctx.font = "600 15.5px Georgia, serif";
    ctx.fillText(label, x + 18, ry);
    ctx.fillStyle = colour;
    ctx.font = "800 16.5px Georgia, serif";
    ctx.textAlign = "right";
    ctx.fillText(value, x + w - 18, ry);
    ctx.textAlign = "left";
  });

  ctx.restore();
}

// The compass needle points at the nearest unclaimed shard, then the gate.
function drawCompass(ctx, floor, cx, cy, now) {
  const target = gateOpen(floor)
    ? floor.exit
    : floor.shards.filter((s) => !s.taken)
        .sort((a, b) =>
          Math.hypot(a.x - floor.keeper.x, a.y - floor.keeper.y) -
          Math.hypot(b.x - floor.keeper.x, b.y - floor.keeper.y))[0] || floor.exit;
  const angle = Math.atan2(target.y - floor.keeper.y, target.x - floor.keeper.x);
  const distance = Math.round(Math.hypot(target.x - floor.keeper.x, target.y - floor.keeper.y));
  ctx.save();
  ctx.fillStyle = "#f3e3bc";
  ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#7a5a30";
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#5a4326";
  ctx.font = "800 11px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("N", cx, cy - 16);
  ctx.translate(cx, cy);
  ctx.rotate(angle + Math.sin(now * 2.2) * 0.05);
  ctx.fillStyle = gateOpen(floor) ? "#1d8a4e" : "#7a4fd0";
  ctx.beginPath();
  ctx.moveTo(19, 0); ctx.lineTo(-7, -6); ctx.lineTo(-3, 0); ctx.lineTo(-7, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#e8dcc0";
  ctx.font = "700 12.5px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(gateOpen(floor) ? `gate · ${distance}` : `shard · ${distance}`, cx, cy + 42);
  ctx.textAlign = "left";
}

export function drawButton(ctx, button, label, active = false) {
  ctx.save();
  ctx.fillStyle = active ? "#ffd98a" : "rgba(16,40,54,.95)";
  roundedRect(ctx, button.x, button.y, button.w, button.h, 9);
  ctx.fill();
  ctx.strokeStyle = active ? "#fff3cf" : "rgba(232,197,120,.55)";
  ctx.lineWidth = 1.6;
  roundedRect(ctx, button.x, button.y, button.w, button.h, 9);
  ctx.stroke();
  ctx.fillStyle = active ? "#17301f" : "#f3e3bc";
  ctx.font = "700 15px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(label, button.x + button.w / 2, button.y + button.h / 2 + 5.5);
  ctx.restore();
}

function drawControlHints(ctx) {
  ctx.save();
  ctx.fillStyle = "rgba(10,28,40,.92)";
  roundedRect(ctx, 12, 672, 884, 38, 10);
  ctx.fill();
  ctx.fillStyle = "#cfe3d8";
  ctx.font = "600 15.5px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(
    "WASD / arrows walk   ·   click a corridor to walk there   ·   Shift sprint (burns oil)   ·   Space chalk mark",
    454, 697);
  ctx.restore();
}

function drawToast(ctx, floor) {
  ctx.save();
  const alpha = clamp(floor.toastTime, 0, 1);
  ctx.globalAlpha = alpha;
  ctx.font = "800 19px Georgia, serif";
  const w = ctx.measureText(floor.toast).width + 44;
  const x = VIEW.mazeX + (VIEW.mazeW - w) / 2;
  ctx.fillStyle = "rgba(14,34,30,.94)";
  roundedRect(ctx, x, VIEW.mazeY + 16, w, 42, 21);
  ctx.fill();
  ctx.strokeStyle = "#ffd98a";
  ctx.lineWidth = 1.8;
  roundedRect(ctx, x, VIEW.mazeY + 16, w, 42, 21);
  ctx.stroke();
  ctx.fillStyle = "#fff7e0";
  ctx.textAlign = "center";
  ctx.fillText(floor.toast, x + w / 2, VIEW.mazeY + 44);
  ctx.restore();
}
