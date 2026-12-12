// Keyboard and mouse input, translated into game intents: a held direction,
// a clicked cell to walk to, and named actions for the buttons and hotkeys.

import { DIRS } from "./config.js";

const KEY_TO_DIR = new Map();
for (const dir of DIRS) KEY_TO_DIR.set(dir.key.toLowerCase(), dir);
KEY_TO_DIR.set("w", DIRS[0]);
KEY_TO_DIR.set("d", DIRS[1]);
KEY_TO_DIR.set("s", DIRS[2]);
KEY_TO_DIR.set("a", DIRS[3]);

const KEY_TO_ACTION = new Map([
  ["p", "pause"],
  ["escape", "pause"],
  ["r", "restart"],
  ["m", "mute"],
  ["h", "help"],
  [" ", "chalk"],
  ["enter", "confirm"],
]);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.heldDirs = [];
    this.sprinting = false;
    this.pointer = null;
    this.onAction = () => {};
    this.onCellClick = () => {};
    this.onAnyInput = () => {};
    this.bind();
  }

  bind() {
    window.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      this.onAnyInput();
      if (event.key === "Shift") this.sprinting = true;
      const dir = KEY_TO_DIR.get(key);
      if (dir) {
        event.preventDefault();
        if (!this.heldDirs.includes(dir)) this.heldDirs.push(dir);
        return;
      }
      const action = KEY_TO_ACTION.get(key);
      if (action) {
        if (key === " ") event.preventDefault();
        if (!event.repeat) this.onAction(action);
      }
    });
    window.addEventListener("keyup", (event) => {
      if (event.key === "Shift") this.sprinting = false;
      const dir = KEY_TO_DIR.get(event.key.toLowerCase());
      if (dir) this.heldDirs = this.heldDirs.filter((held) => held !== dir);
    });
    window.addEventListener("blur", () => {
      this.heldDirs = [];
      this.sprinting = false;
    });
    this.canvas.addEventListener("pointermove", (event) => {
      this.pointer = this.toCanvasPoint(event);
    });
    this.canvas.addEventListener("pointerdown", (event) => {
      this.onAnyInput();
      const point = this.toCanvasPoint(event);
      this.pointer = point;
      this.onCellClick(point);
    });
  }

  toCanvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }

  get direction() {
    return this.heldDirs[this.heldDirs.length - 1] || null;
  }
}

export function hitButton(buttons, point) {
  return buttons.find((button) =>
    point.x >= button.x && point.x <= button.x + button.w &&
    point.y >= button.y && point.y <= button.y + button.h) || null;
}
