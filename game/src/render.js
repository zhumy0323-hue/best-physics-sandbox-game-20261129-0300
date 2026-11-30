// render.js — everything the player sees: sky, terrain, parts, stress,
// dust and the goal markers. No images are loaded; every texture is drawn.
import { MATERIALS } from './parts.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dust = []; // {x, y, vx, vy, life, size, color}
    this.flashes = []; // impact rings {x, y, r, life}
    this.clouds = [
      { x: 120, y: 80, s: 1.2 }, { x: 480, y: 55, s: 0.9 }, { x: 830, y: 95, s: 1.4 },
      { x: 1120, y: 60, s: 0.8 }, { x: 660, y: 130, s: 0.7 },
    ];
  }

  addDust(x, y, n, color = '#cbb98f') {
    for (let i = 0; i < n; i++) {
      this.dust.push({
        x, y,
        vx: (Math.random() - 0.5) * 90, vy: -Math.random() * 70,
        life: 0.5 + Math.random() * 0.5, size: 2 + Math.random() * 4, color,
      });
    }
  }

  addFlash(x, y) { this.flashes.push({ x, y, r: 6, life: 0.35 }); }

  stressColor(strain, material) {
    // Green (relaxed) -> amber (loaded) -> red (about to snap).
    const m = MATERIALS[material] || MATERIALS.wood;
    const ratio = Math.min(1, Math.abs(strain) / Math.max(0.01, m.breakStrain));
    if (ratio < 0.45) return null; // no tint while relaxed
    if (ratio < 0.75) return `rgba(230,160,40,${0.35 + ratio * 0.4})`;
    return `rgba(220,50,30,${0.4 + ratio * 0.5})`;
  }

  draw(game, dt) {
    const ctx = this.ctx;
    const W = 1280, H = 720;
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#8ec9ee');
    sky.addColorStop(0.55, '#cfe8f7');
    sky.addColorStop(1, '#f6e3c2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Sun.
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(1140, 90, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,215,106,0.25)';
    ctx.beginPath(); ctx.arc(1140, 90, 62, 0, Math.PI * 2); ctx.fill();
    // Clouds drift slowly.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of this.clouds) {
      const cx = ((c.x + game.world.time * 6) % 1400) - 60;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 46 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 30 * c.s, c.y + 4, 32 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#a8c69a';
    ctx.beginPath();
    ctx.moveTo(0, 560);
    ctx.quadraticCurveTo(220, 470, 430, 555);
    ctx.quadraticCurveTo(640, 480, 860, 552);
    ctx.quadraticCurveTo(1080, 480, 1280, 545);
    ctx.lineTo(1280, 720); ctx.lineTo(0, 720); ctx.fill();

    this.drawTerrain(game);
    this.drawGoalMarkers(game);
    this.drawParts(game);
    this.drawEffects(dt);
  }

  drawTerrain(game) {
    const ctx = this.ctx;
    for (const s of game.world.statics) {
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
      const len = Math.hypot(dx, dy);
      const nx = -dy / len, ny = dx / len;
      // Rock body.
      ctx.strokeStyle = '#7a6a52';
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
      // Grass / top edge highlight.
      ctx.strokeStyle = '#5da24a';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1 - 6); ctx.lineTo(s.x2, s.y2 - 6); ctx.stroke();
      // Speckles for texture.
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      const steps = Math.floor(len / 34);
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        ctx.fillRect(s.x1 + dx * t + nx * 3, s.y1 + dy * t + ny * 3, 4, 4);
      }
      void nx; void ny;
    }
    // Canyon depth shading in the bridge level.
    if (game.levelId === 'bridge') {
      const g = this.ctx.createLinearGradient(470, 560, 810, 720);
      g.addColorStop(0, 'rgba(60,45,30,0.25)');
      g.addColorStop(1, 'rgba(30,22,14,0.55)');
      this.ctx.fillStyle = g;
      this.ctx.fillRect(470, 560, 340, 160);
    }
  }

  drawGoalMarkers(game) {
    const ctx = this.ctx;
    if (game.levelId === 'bridge' && game.flags.x) {
      // Green flag on the far cliff.
      const x = game.flags.x, y = game.flags.groundY;
      ctx.strokeStyle = '#2f7d32'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 78); ctx.stroke();
      ctx.fillStyle = '#43a047';
      ctx.beginPath(); ctx.moveTo(x, y - 78); ctx.lineTo(x + 46, y - 64); ctx.lineTo(x, y - 50); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1b5e20';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText('FINISH', x - 8, y - 88);
    }
    if (game.levelId === 'tower' && game.flags.heightLineY) {
      const y = game.flags.heightLineY;
      ctx.strokeStyle = 'rgba(220,50,40,0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(1220, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#d32f2f';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText('▲ BUILD ABOVE THIS LINE — then survive the drop', 70, y - 10);
    }
  }

  drawParts(game) {
    const ctx = this.ctx;
    // Constraints first (beams / rods), then solid parts on top.
    for (const part of game.parts) {
      for (const c of part.constraints) {
        if (c.broken) continue;
        if (part.kind === 'box' || part.kind === 'plank' || part.kind === 'cart') continue;
        this.drawRod(c);
      }
    }
    for (const part of game.parts) {
      const d = part.draw;
      if (!d) continue;
      if (d.kind === 'beam') this.drawRod(part.constraints[0]);
      else if (d.kind === 'plank') this.drawPlank(d);
      else if (d.kind === 'box') this.drawPoly([d.a, d.b, d.c, d.d], d.material);
      else if (d.kind === 'ball') this.drawBall(d.p, d.radius, d.material);
      else if (d.kind === 'wheel') this.drawWheel(d.p, d.radius);
      else if (d.kind === 'cart') this.drawCart(d);
      else if (d.kind === 'pin') this.drawPin(d.p);
    }
  }

  drawRod(c) {
    if (c.broken) return; // a snapped rod is gone, not a red line to nowhere
    const ctx = this.ctx;
    const m = MATERIALS[c.material] || MATERIALS.wood;
    ctx.strokeStyle = m.color;
    ctx.lineWidth = c.material === 'rope' ? 3 : c.material === 'steel' ? 5 : 7;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(c.a.x, c.a.y); ctx.lineTo(c.b.x, c.b.y); ctx.stroke();
    // Stress tint over the rod.
    const tint = this.stressColor(c.strain, c.material);
    if (tint) {
      ctx.strokeStyle = tint;
      ctx.lineWidth = (c.material === 'rope' ? 3 : 7) + 3;
      ctx.beginPath(); ctx.moveTo(c.a.x, c.a.y); ctx.lineTo(c.b.x, c.b.y); ctx.stroke();
    }
    // Bolts at the ends.
    ctx.fillStyle = m.dark;
    for (const p of [c.a, c.b]) {
      ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawPlank(d) {
    const ctx = this.ctx;
    const m = MATERIALS[d.material];
    ctx.fillStyle = m.color;
    ctx.strokeStyle = m.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(d.a.x, d.a.y); ctx.lineTo(d.b.x, d.b.y);
    ctx.lineTo(d.c.x, d.c.y); ctx.lineTo(d.d.x, d.d.y);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Wood grain along the deck.
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    const mx = (d.a.x + d.c.x) / 2, my = (d.a.y + d.c.y) / 2;
    ctx.beginPath(); ctx.moveTo(d.a.x, d.a.y); ctx.lineTo(d.b.x, d.b.y); ctx.stroke();
    void mx; void my;
    // Stress tint on the long edges.
    for (const c of [d.a, d.b]) void c;
  }

  drawPoly(points, material) {
    const ctx = this.ctx;
    const m = MATERIALS[material];
    ctx.fillStyle = m.color;
    ctx.strokeStyle = m.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Cross grain.
    ctx.strokeStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y); ctx.lineTo(points[2].x, points[2].y);
    ctx.moveTo(points[1].x, points[1].y); ctx.lineTo(points[3].x, points[3].y);
    ctx.stroke();
  }

  drawBall(p, radius, material) {
    const ctx = this.ctx;
    const m = MATERIALS[material];
    const g = ctx.createRadialGradient(p.x - radius * 0.35, p.y - radius * 0.4, radius * 0.15, p.x, p.y, radius);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, m.color);
    g.addColorStop(1, m.dark);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (material === 'stone') {
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath(); ctx.arc(p.x - 6, p.y - 4, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(p.x + 7, p.y + 6, 3, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawWheel(p, radius) {
    const ctx = this.ctx;
    ctx.fillStyle = '#2b2b31';
    ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Hub + spokes so spin is visible.
    const ang = (p.x * 0.05) % (Math.PI * 2);
    ctx.strokeStyle = '#c9c9d4';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = ang + i * Math.PI * 2 / 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a) * (radius - 3), p.y + Math.sin(a) * (radius - 3));
      ctx.stroke();
    }
    ctx.fillStyle = '#8fa3b8';
    ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
  }

  drawCart(d) {
    const c = d.chassis;
    this.drawPoly([c.parts[0], c.parts[1], c.parts[2], c.parts[3]], 'steel');
    // A little cab + flag so the cart reads as a vehicle.
    const cx = (c.parts[0].x + c.parts[2].x) / 2;
    const cy = (c.parts[0].y + c.parts[2].y) / 2;
    const ctx = this.ctx;
    ctx.fillStyle = '#e4572e';
    ctx.fillRect(cx - 14, cy - 26, 28, 16);
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(cx - 9, cy - 22, 9, 9);
    this.drawWheel(d.wheelL.parts[0], 19);
    this.drawWheel(d.wheelR.parts[0], 19);
  }

  drawPin(p) {
    const ctx = this.ctx;
    ctx.fillStyle = '#37474f';
    ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eceff1';
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill();
  }

  drawEffects(dt) {
    const ctx = this.ctx;
    this.dust = this.dust.filter((d) => (d.life -= dt) > 0);
    for (const d of this.dust) {
      d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 60 * dt;
      ctx.globalAlpha = Math.min(0.8, d.life * 1.4);
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.flashes = this.flashes.filter((f) => (f.life -= dt) > 0);
    for (const f of this.flashes) {
      f.r += 260 * dt;
      ctx.globalAlpha = Math.max(0, f.life * 2.4);
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
