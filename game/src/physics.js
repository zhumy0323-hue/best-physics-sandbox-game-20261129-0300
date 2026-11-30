// physics.js — a small Verlet point-mass engine, written for this game.
// Bodies are clouds of particles held together by distance constraints.
// That one idea gives us balls, boxes, beams, wheels and carts that can
// bend, sag, snap and collapse, all with the same solver.
export class Particle {
  constructor(x, y, radius, mass, fixed = false) {
    this.x = x; this.y = y;
    this.px = x; this.py = y;
    this.radius = radius;
    this.cr = radius; // collision radius: may be smaller than the drawn
    // radius for particles that only mark a shape's corner.
    this.mass = mass;
    this.invMass = fixed ? 0 : 1 / mass;
    this.fixed = fixed;
    this.fx = 0; this.fy = 0; // accumulated external force for this step
    this.hit = 0; // frames since last hard impact (for sound / dust)
    this.id = Particle.nextId++;
  }
  applyForce(fx, fy) { this.fx += fx; this.fy += fy; }
}
Particle.nextId = 1;

export class Constraint {
  // A rod between two particles. stiffness 1 = rigid. breakStrain is the
  // fractional stretch that snaps it; Infinity means it never breaks.
  constructor(a, b, stiffness, breakStrain, material) {
    this.a = a; this.b = b;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
    this.stiffness = stiffness;
    this.breakStrain = breakStrain;
    this.material = material;
    this.broken = false;
    this.strain = 0; // signed, updated every solve pass
  }
  solve() {
    if (this.broken) return;
    const dx = this.b.x - this.a.x;
    const dy = this.b.y - this.a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    this.strain = (dist - this.rest) / this.rest;
    if (Math.abs(this.strain) > this.breakStrain) { this.broken = true; return; }
    const diff = (dist - this.rest) / dist;
    const w = this.a.invMass + this.b.invMass;
    if (w === 0) return;
    const k = this.stiffness;
    const ax = dx * diff * k * (this.a.invMass / w);
    const ay = dy * diff * k * (this.a.invMass / w);
    const bx = dx * diff * k * (this.b.invMass / w);
    const by = dy * diff * k * (this.b.invMass / w);
    this.a.x += ax; this.a.y += ay;
    this.b.x -= bx; this.b.y -= by;
  }
}

export class StaticSegment {
  // An immovable wall / floor / ramp. friction 0 = ice, 1 = sandpaper.
  constructor(x1, y1, x2, y2, friction = 0.4, bounce = 0.15) {
    this.x1 = x1; this.y1 = y1; this.x2 = x2; this.y2 = y2;
    this.friction = friction; this.bounce = bounce;
  }
}

export class World {
  constructor(width, height) {
    this.width = width; this.height = height;
    this.particles = [];
    this.constraints = [];
    this.statics = [];
    this.gravity = 900; // px / s^2, earth-like for this scale
    this.airDrag = 0.999;
    this.iterations = 14;
    this.substeps = 2;
    this.onBreak = null; // (constraint) => void
    this.onImpact = null; // (particle, speed) => void
    this.time = 0;
  }

  addParticle(p) { this.particles.push(p); return p; }
  addConstraint(c) { this.constraints.push(c); return c; }
  addStatic(s) { this.statics.push(s); return s; }

  removeParticles(list) {
    const dead = new Set(list);
    this.particles = this.particles.filter((p) => !dead.has(p));
    this.constraints = this.constraints.filter((c) => !dead.has(c.a) && !dead.has(c.b));
  }

  step(dt) {
    // Pairs already joined by a rod must not also shove each other apart.
    this.linked = new Set();
    for (const c of this.constraints) {
      if (c.broken) continue;
      const lo = Math.min(c.a.id, c.b.id), hi = Math.max(c.a.id, c.b.id);
      this.linked.add(`${lo}-${hi}`);
    }
    const sub = dt / this.substeps;
    for (let s = 0; s < this.substeps; s++) {
      this.integrate(sub);
      for (let i = 0; i < this.iterations; i++) {
        for (const c of this.constraints) c.solve();
        this.collide();
      }
      this.collideRods();
      this.sweepBroken();
    }
    this.time += dt;
  }

  integrate(dt) {
    const g = this.gravity * dt * dt;
    for (const p of this.particles) {
      if (p.invMass === 0) { p.px = p.x; p.py = p.y; continue; }
      const vx = (p.x - p.px) * this.airDrag + p.fx * p.invMass * dt * dt;
      const vy = (p.y - p.py) * this.airDrag + p.fy * p.invMass * dt * dt + g;
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy;
      p.fx = 0; p.fy = 0;
      if (p.hit > 0) p.hit--;
    }
  }

  collide() {
    const ps = this.particles;
    // Particle vs static segments.
    for (const p of ps) {
      if (p.invMass === 0) continue;
      for (const s of this.statics) {
        const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
        // Push the particle back to the side it came from: gravity pulls
        // it a hair into the surface each step, so the direction from the
        // segment to the particle itself points INTO the floor and would
        // shove it straight through. The previous position says which
        // side is out; with no history, take the segment's upward normal.
        const ox = p.px - cx, oy = p.py - cy;
        const od = Math.hypot(ox, oy);
        let nx, ny;
        if (od > 0.001) { nx = ox / od; ny = oy / od; }
        else if (Math.abs(dy) <= Math.abs(dx)) { nx = 0; ny = -1; }
        else { nx = -1; ny = 0; }
        const d = Math.hypot(p.x - cx, p.y - cy);
        if (d < p.radius) {
          const push = p.radius - d;
          p.x += nx * push; p.y += ny * push;
          // Kill the velocity into the surface, keep a little bounce.
          const vx = p.x - p.px, vy = p.y - p.py;
          const vn = vx * nx + vy * ny;
          if (vn < 0) {
            const speed = -vn;
            p.px = p.x - (vx - nx * vn * (1 + s.bounce)) * (1 - s.friction * 0.35);
            p.py = p.y - (vy - ny * vn * (1 + s.bounce));
            if (speed > 260 && p.hit === 0) {
              p.hit = 6;
              if (this.onImpact) this.onImpact(p, speed);
            }
          }
        }
      }
    }
    // Particle vs particle (circles). Pairs joined by a rod are skipped:
    // the rod already decides their distance.
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        if (a.invMass === 0 && b.invMass === 0) continue;
        if (this.linked && this.linked.has(`${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`)) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const r = a.cr + b.cr;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r * r || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d;
        const overlap = r - d;
        const w = a.invMass + b.invMass;
        a.x -= nx * overlap * (a.invMass / w);
        a.y -= ny * overlap * (a.invMass / w);
        b.x += nx * overlap * (b.invMass / w);
        b.y += ny * overlap * (b.invMass / w);
      }
    }
    // World floor and walls, so nothing falls out of the scene.
    for (const p of ps) {
      if (p.invMass === 0) continue;
      if (p.y + p.radius > this.height) { p.y = this.height - p.radius; }
      if (p.x - p.radius < 0) { p.x = p.radius; }
      if (p.x + p.radius > this.width) { p.x = this.width - p.radius; }
    }
  }

  // Round parts (wheels, balls) rolling on rods: a plank is a hollow quad
  // whose only particles are its corners, so without this a wheel falls
  // through the middle of a long deck. A rod acts as a rail of half
  // thickness 3; the particle is pushed out of it, the rod itself is not
  // moved, which keeps the deck steady under a cart. Runs once a substep,
  // not every solver iteration.
  collideRods() {
    const key = (a, b) => `${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`;
    for (const p of this.particles) {
      if (p.invMass === 0 || p.cr < 4) continue;
      for (const c of this.constraints) {
        if (c.broken || c.a === p || c.b === p) continue;
        if (this.linked && (this.linked.has(key(p, c.a)) || this.linked.has(key(p, c.b)))) continue;
        const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - c.a.x) * dx + (p.y - c.a.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = c.a.x + dx * t, cy = c.a.y + dy * t;
        let nx = p.x - cx, ny = p.y - cy;
        const rr = p.cr + 2;
        let d = Math.hypot(nx, ny);
        if (d >= rr) continue;
        if (d < 0.0001) { nx = -dy; ny = dx; d = Math.hypot(nx, ny); }
        nx /= d; ny /= d;
        const push = rr - d;
        p.x += nx * push; p.y += ny * push;
        // The push is a position fix, not a velocity: move the previous
        // position with it, or the push itself becomes launch velocity.
        p.px += nx * push; p.py += ny * push;
        const vx = p.x - p.px, vy = p.y - p.py;
        const vn = vx * nx + vy * ny;
        if (vn < 0) {
          p.px = p.x - (vx - nx * vn * 1.1) * 0.92;
          p.py = p.y - (vy - ny * vn * 1.1);
          if (-vn > 260 && p.hit === 0) {
            p.hit = 6;
            if (this.onImpact) this.onImpact(p, -vn);
          }
        }
      }
    }
  }

  sweepBroken() {
    for (const c of this.constraints) {
      if (c.broken && !c.reported) {
        c.reported = true;
        this.lastBroken = { material: c.material, rest: Math.round(c.rest), strain: c.strain.toFixed(2) };
        if (this.onBreak) this.onBreak(c);
      }
    }
  }

  // Nearest particle within `maxDist` of a point, for picking and welding.
  nearestParticle(x, y, maxDist) {
    let best = null, bestD = maxDist;
    for (const p of this.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }
}
