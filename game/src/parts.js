// parts.js — every thing the player can build with, and what it costs.
// A part is a small bundle of particles + constraints in the world, plus a
// draw record so the renderer knows what it is supposed to look like.
import { Constraint, Particle } from './physics.js';

export const MATERIALS = {
  wood:   { color: '#b07a3f', dark: '#7d5527', stiffness: 1.0,  breakStrain: 0.15, density: 1.0, name: 'Wood' },
  steel:  { color: '#8fa3b8', dark: '#5d6f82', stiffness: 1.0,  breakStrain: 0.2, density: 2.2, name: 'Steel' },
  rope:   { color: '#c9a86a', dark: '#9c7f45', stiffness: 0.55, breakStrain: 0.35, density: 0.4, name: 'Rope' },
  rubber: { color: '#3d3d46', dark: '#232329', stiffness: 0.8,  breakStrain: 0.3,  density: 0.9, name: 'Rubber' },
  stone:  { color: '#9a938a', dark: '#6e6862', stiffness: 1.0,  breakStrain: 0.02, density: 3.0, name: 'Stone' },
};

export const PART_COSTS = {
  beamWood: 20, beamSteel: 45, rope: 12,
  plank: 30, ball: 15, box: 25, wheel: 35, weight: 30, cart: 90,
};

export function particleFor(world, x, y, radius, mass, fixed = false) {
  const p = new Particle(x, y, radius, mass, fixed);
  world.addParticle(p);
  return p;
}

// A beam is two end particles joined by one rod. Long beams sag; short
// ones hold. That is the whole bridge-building lesson in one part.
export function makeBeam(world, x1, y1, x2, y2, material = 'wood') {
  const m = MATERIALS[material];
  const len = Math.hypot(x2 - x1, y2 - y1);
  const mass = Math.max(1, len / 28) * m.density;
  const a = particleFor(world, x1, y1, 5, mass / 2);
  const b = particleFor(world, x2, y2, 5, mass / 2);
  // Beam ends only mark the joint; they must not shove the part they join.
  // Their collision radius is zero: two beams meeting at one spot, or a
  // beam end sitting exactly on a box corner, would otherwise jitter the
  // whole structure apart a few pixels at a time.
  a.cr = 0; b.cr = 0;
  const c = world.addConstraint(new Constraint(a, b, m.stiffness, m.breakStrain, material));
  return { kind: 'beam', material, parts: [a, b], constraints: [c], draw: { kind: 'beam', a, b, material } };
}

// A plank is a beam with a deck: four particles, a rectangle that carts
// can actually drive across without their wheels slipping between rods.
export function makePlank(world, x1, y1, x2, y2, material = 'wood') {
  const m = MATERIALS[material];
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len * 7, ny = dx / len * 7; // half-thickness normal
  const mass = Math.max(2, len / 22) * m.density;
  const a = particleFor(world, x1 + nx, y1 + ny, 5, mass / 4);
  const b = particleFor(world, x2 + nx, y2 + ny, 5, mass / 4);
  const c = particleFor(world, x2 - nx, y2 - ny, 5, mass / 4);
  const d = particleFor(world, x1 - nx, y1 - ny, 5, mass / 4);
  // A plank is a solid object: its internal rods never snap. The beams
  // the player builds with are the parts that break, not the deck itself.
  const rigid = 1.0;
  const cons = [
    new Constraint(a, b, m.stiffness, rigid, material),
    new Constraint(b, c, m.stiffness, rigid, material),
    new Constraint(c, d, m.stiffness, rigid, material),
    new Constraint(d, a, m.stiffness, rigid, material),
    new Constraint(a, c, m.stiffness, rigid, material),
    new Constraint(b, d, m.stiffness, rigid, material),
  ];
  for (const k of cons) world.addConstraint(k);
  return { kind: 'plank', material, parts: [a, b, c, d], constraints: cons, draw: { kind: 'plank', a, b, c, d, material } };
}

export function makeBall(world, x, y, radius = 16, material = 'rubber') {
  const p = particleFor(world, x, y, radius, radius * radius / 90 * MATERIALS[material].density);
  return { kind: 'ball', material, parts: [p], constraints: [], draw: { kind: 'ball', p, radius, material } };
}

export function makeWeight(world, x, y) {
  // The heavy stone ball: the thing you drop on a tower to test it.
  const p = particleFor(world, x, y, 22, 26);
  return { kind: 'weight', material: 'stone', parts: [p], constraints: [], draw: { kind: 'ball', p, radius: 22, material: 'stone' } };
}

export function makeBox(world, x, y, w = 44, h = 44, material = 'wood') {
  const m = MATERIALS[material];
  const mass = (w * h / 900) * m.density;
  const hw = w / 2, hh = h / 2;
  const a = particleFor(world, x - hw, y - hh, 6, mass / 4);
  const b = particleFor(world, x + hw, y - hh, 6, mass / 4);
  const c = particleFor(world, x + hw, y + hh, 6, mass / 4);
  const d = particleFor(world, x - hw, y + hh, 6, mass / 4);
  // A crate is a solid thing: its corners only just touch their neighbours,
  // so they collide with a small radius and never shove each other apart.
  for (const p of [a, b, c, d]) p.cr = 2;
  // Crates do not fall apart: their internal rods are far stronger than
  // the beams the player builds with.
  const rigid = 1.0;
  const cons = [
    new Constraint(a, b, 1, rigid, material),
    new Constraint(b, c, 1, rigid, material),
    new Constraint(c, d, 1, rigid, material),
    new Constraint(d, a, 1, rigid, material),
    new Constraint(a, c, 1, rigid, material),
    new Constraint(b, d, 1, rigid, material),
  ];
  for (const k of cons) world.addConstraint(k);
  return { kind: 'box', material, parts: [a, b, c, d], constraints: cons, draw: { kind: 'box', a, b, c, d, material } };
}

export function makeWheel(world, x, y, radius = 20) {
  const p = particleFor(world, x, y, radius, 5);
  return { kind: 'wheel', material: 'rubber', parts: [p], constraints: [], draw: { kind: 'wheel', p, radius }, motor: false };
}

// The cart: a box chassis on two driven wheels. Hold D (or tap DRIVE) and
// the wheels push it forward; hold A to reverse. It is the goal in the
// bridge level and the toy in the sandbox.
export function makeCart(world, x, y) {
  const chassis = makeBox(world, x, y - 18, 74, 26, 'steel');
  const wheelL = makeWheel(world, x - 24, y + 8, 19);
  const wheelR = makeWheel(world, x + 24, y + 8, 19);
  const cons = [];
  for (const w of [wheelL, wheelR]) {
    for (const corner of [chassis.parts[2], chassis.parts[3]]) {
      cons.push(world.addConstraint(new Constraint(w.parts[0], corner, 0.9, 0.5, 'steel')));
    }
  }
  const cart = {
    kind: 'cart', material: 'steel',
    parts: [...chassis.parts, ...wheelL.parts, ...wheelR.parts],
    constraints: [...chassis.constraints, ...cons],
    draw: { kind: 'cart', chassis, wheelL, wheelR },
    wheels: [wheelL.parts[0], wheelR.parts[0]],
    motor: 0, // -1 reverse, 0 off, 1 forward
  };
  return cart;
}

// A fixed anchor pin: one particle bolted to the world. Beams welded to it
// hold a bridge up; everything else hangs off it.
export function makePin(world, x, y) {
  const p = particleFor(world, x, y, 6, 1, true);
  p.cr = 0; // a bolt never shoves the joint it holds
  return { kind: 'pin', material: 'steel', parts: [p], constraints: [], draw: { kind: 'pin', p } };
}

export function weld(world, a, b, material = 'steel') {
  // Join any two particles with a short steel rod: the player's own joints.
  if (a === b) return null;
  for (const c of world.constraints) {
    if (!c.broken && ((c.a === a && c.b === b) || (c.a === b && c.b === a))) return null;
  }
  const c = world.addConstraint(new Constraint(a, b, 1, 2.0, material));
  // A weld is a joint the player chose: it holds unless it is torn hard.
  // Beams are the parts that snap, not the joints.
  // Two particles welded at the same spot have rest ~ 0, and strain is a
  // fraction of rest — so a zero rest would read as infinite strain and
  // snap at once. Give a point weld a small rest and a slack in pixels.
  // Two particles welded at the same spot have rest ~ 0, and strain is a
  // a tiny rest reads as huge strain and snaps at once (a 1px weld broke
  // at 3px of stretch). Treat any weld under 2px as a point weld. Keep
  // its slack small: a joint that stretches 20px lets a whole tower flop
  // over without ever breaking, so a point weld snaps past ~4px.
  if (c.rest < 2) { c.rest = 0.5; c.breakStrain = 12; }
  return c;
}

export function removePart(world, part) {
  world.removeParticles(part.parts);
  for (const c of part.constraints) c.broken = true;
}
