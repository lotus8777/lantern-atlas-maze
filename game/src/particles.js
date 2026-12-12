// A small particle field: firefly motes around the lantern, bursts when a
// shard is found, and the golden spill when the gate opens.

export class Particles {
  constructor() {
    this.items = [];
  }

  burst(x, y, colour, count = 22, speed = 90) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.3 + Math.random() * 0.9);
      this.items.push({
        x, y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 26,
        life: 0,
        span: 0.7 + Math.random() * 0.8,
        size: 1.6 + Math.random() * 2.6,
        colour,
      });
    }
  }

  mote(x, y, colour) {
    this.items.push({
      x: x + (Math.random() - 0.5) * 190,
      y: y + (Math.random() - 0.5) * 150,
      vx: (Math.random() - 0.5) * 14,
      vy: -6 - Math.random() * 12,
      life: 0,
      span: 2.4 + Math.random() * 2.2,
      size: 1.1 + Math.random() * 1.7,
      colour,
    });
  }

  update(dt) {
    for (const p of this.items) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 - 6 * dt;
    }
    this.items = this.items.filter((p) => p.life < p.span);
  }

  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of this.items) {
      const fade = Math.sin(Math.PI * Math.min(1, p.life / p.span));
      ctx.globalAlpha = 0.75 * fade;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
