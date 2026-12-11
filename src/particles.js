export class Particles {
  constructor() { this.items = []; }

  burst(x, y, color = "#d4ae83", count = 8, text = "") {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.7 + Math.random() * 2.2;
      this.items.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.35 + Math.random() * 0.4, max: 0.75, color, size: 2 + Math.random() * 3 });
    }
    if (text) this.items.push({ x, y: y - 0.5, vx: 0, vy: -0.8, life: 0.9, max: 0.9, text, color: "#effff9", size: 12 });
    if (this.items.length > 240) this.items.splice(0, this.items.length - 240);
  }

  update(dt) {
    for (const p of this.items) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      p.vx *= 0.98;
      p.vy += 1.2 * dt;
    }
    this.items = this.items.filter(p => p.life > 0);
  }

  draw(ctx, camera) {
    for (const p of this.items) {
      const x = (p.x - camera.x) * camera.zoom + camera.width / 2;
      const y = (p.y - camera.y) * camera.zoom + camera.height / 2;
      ctx.globalAlpha = Math.min(1, p.life / p.max);
      if (p.text) {
        ctx.fillStyle = p.color; ctx.font = `bold ${p.size}px system-ui`; ctx.textAlign = "center"; ctx.fillText(p.text, x, y);
      } else {
        ctx.fillStyle = p.color; ctx.fillRect(x, y, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }
}
