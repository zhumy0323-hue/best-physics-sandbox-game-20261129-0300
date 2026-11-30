// levels.js — the three playgrounds and the goals that give building a point.
// Each level is terrain (static segments), a starting kit, a budget and a
// win test the game checks every frame.
import { StaticSegment } from './physics.js';
import { makeBeam, makeBox, makeCart, makePin, makePlank, makeWeight, makeWheel, makeBall, weld } from './parts.js';

export const LEVELS = {
  bridge: {
    id: 'bridge',
    name: 'Bridge the Gap',
    blurb: 'Span the canyon. Get the cart to the green flag — on a bridge you built.',
    budget: 1200,
    buildHint: 'Weld beams into triangles. A flat deck alone will sag and snap.',
  },
  tower: {
    id: 'tower',
    name: 'Tower vs the Wrecking Ball',
    blurb: 'Build a tower past the red line, then survive the drop. Height wins; wobble loses.',
    budget: 1000,
    buildHint: 'Wide base, cross-bracing, and keep the heavy boxes low.',
  },
  sandbox: {
    id: 'sandbox',
    name: 'Free Sandbox',
    blurb: 'No goal, no budget worry. Ramps, a pit, and everything in the toolbar.',
    budget: 4000,
    buildHint: 'Try a cart on the big ramp — or stack boxes and drop the weight on them.',
  },
};

// Static terrain per level. Coordinates are in the 1280x720 world.
export function buildTerrain(world, levelId) {
  world.statics.length = 0;
  if (levelId === 'bridge') {
    // Two cliffs with a 340px canyon between them.
    world.addStatic(new StaticSegment(-20, 560, 470, 560, 0.6));
    world.addStatic(new StaticSegment(810, 560, 1300, 560, 0.6));
    world.addStatic(new StaticSegment(470, 560, 470, 720, 0.2)); // canyon walls
    world.addStatic(new StaticSegment(810, 560, 810, 720, 0.2));
    world.addStatic(new StaticSegment(470, 720, 810, 720, 0.6));
    // Anchor ledges at the cliff lips.
    world.addStatic(new StaticSegment(440, 540, 470, 560, 0.6));
    world.addStatic(new StaticSegment(810, 560, 840, 540, 0.6));
  } else if (levelId === 'tower') {
    world.addStatic(new StaticSegment(-20, 640, 1300, 640, 0.7));
    world.addStatic(new StaticSegment(-20, 640, -20, 720, 0.2));
    world.addStatic(new StaticSegment(1300, 640, 1300, 720, 0.2));
  } else {
    // Sandbox: flat floor, a jump ramp and a pit.
    world.addStatic(new StaticSegment(-20, 640, 520, 640, 0.6));
    world.addStatic(new StaticSegment(520, 640, 700, 520, 0.25)); // ramp up
    world.addStatic(new StaticSegment(700, 520, 760, 520, 0.6)); // ramp lip
    world.addStatic(new StaticSegment(760, 520, 900, 640, 0.25)); // ramp down
    world.addStatic(new StaticSegment(900, 640, 1300, 640, 0.6));
  }
  return world.statics;
}

export function levelStartKit(game, levelId) {
  // What is already in the scene when the level loads.
  if (levelId === 'bridge') {
    const cart = makeCart(game.world, 300, 500);
    game.parts.push(cart);
    game.cart = cart;
    const pinL = makePin(game.world, 470, 560);
    const pinR = makePin(game.world, 810, 560);
    game.parts.push(pinL, pinR);
    game.anchorPins = [pinL, pinR];
    game.flags = { x: 1010, groundY: 560 };
  } else if (levelId === 'tower') {
    game.flags = { heightLineY: 210 };
    game.cart = null;
  } else {
    const cart = makeCart(game.world, 180, 580);
    game.parts.push(cart);
    game.cart = cart;
    const ball = makeBall(game.world, 980, 560, 18);
    game.parts.push(ball);
    game.flags = {};
  }
}

// ---- win / goal tests, checked once a frame by main.js ----

export function checkBridgeWin(game) {
  if (!game.cart) return false;
  const cx = game.cart.parts.reduce((s, p) => s + p.x, 0) / game.cart.parts.length;
  return cx > game.flags.x;
}

export function towerHeight(game) {
  // Highest (smallest y) particle that belongs to a player-built part,
  // ignoring pins and the wrecking ball itself.
  let top = Infinity;
  for (const part of game.parts) {
    if (part.kind === 'pin' || part.kind === 'weight') continue;
    for (const p of part.parts) if (p.y < top) top = p.y;
  }
  return top === Infinity ? null : top;
}

export function checkTowerWin(game) {
  const top = towerHeight(game);
  if (top === null) return false;
  return top <= game.flags.heightLineY && game.towerHoldTime >= 5;
}

// ---- staged scenes for screenshots: built by the game's own code ----

export function stageScene(game, scene) {
  // Reset to the scene's own level first, so no kit from another level
  // leaks in, then build a lively moment with the same tools the player has.
  if (scene === 'bridge') {
    game.resetLevel('bridge', { silent: true });
    // A truss bridge, mid-crossing: cart rolling over the deck. Every
    // joint is welded, so the deck is one structure, not loose planks.
    const deckY = 552; // plank bottoms sit just above the cliff tops (560)
    // The deck is one long plank — a single rigid piece, the way a real
    // deck behaves — with a steel king-post truss above it, pinned to the
    // cliff pins at both ends.
    const deck = makePlank(game.world, 470, deckY, 810, deckY, 'wood');
    game.parts.push(deck);
    weld(game.world, deck.parts[0], game.anchorPins[0].parts[0]);
    weld(game.world, deck.parts[3], game.anchorPins[0].parts[0]);
    weld(game.world, deck.parts[1], game.anchorPins[1].parts[0]);
    weld(game.world, deck.parts[2], game.anchorPins[1].parts[0]);
    const apexY = 420; // high enough that the cart drives under the truss
    const left = makeBeam(game.world, 470, deckY, 640, apexY, 'steel');
    const right = makeBeam(game.world, 810, deckY, 640, apexY, 'steel');
    game.parts.push(left, right);
    weld(game.world, left.parts[1], right.parts[1]); // one shared apex
    weld(game.world, left.parts[0], deck.parts[0]);
    weld(game.world, right.parts[0], deck.parts[1]);
    // Side triangles stiffen the span.
    const s1 = makeBeam(game.world, 470, deckY, 555, 440, 'wood');
    const s2 = makeBeam(game.world, 810, deckY, 725, 440, 'wood');
    game.parts.push(s1, s2);
    weld(game.world, s1.parts[0], deck.parts[0]);
    weld(game.world, s2.parts[0], deck.parts[1]);
    const top = makeBeam(game.world, 555, 440, 725, 440, 'steel');
    game.parts.push(top);
    weld(game.world, top.parts[0], s1.parts[1]);
    weld(game.world, top.parts[1], s2.parts[1]);
    // No king post: a post hanging to the deck would block the cart's path.
    const cart = makeCart(game.world, 560, 515); // wheels resting exactly on the deck rods
    cart.motor = 1;
    game.parts.push(cart);
    game.cart = cart;
    game.autoDrive = true;
    const ball = makeBall(game.world, 950, 480, 16);
    game.parts.push(ball);
  } else if (scene === 'collapse') {
    // A two-wide tower, mid-collapse: the weight has just landed on top.
    game.resetLevel('tower', { silent: true });
    let y = 640;
    let prev = null;
    for (let row = 0; row < 5; row++) {
      const left = makeBox(game.world, 614, y - 22, 44, 44, 'wood');
      const right = makeBox(game.world, 666, y - 22, 44, 44, 'wood');
      game.parts.push(left, right);
      weld(game.world, left.parts[1], right.parts[0]);
      weld(game.world, left.parts[2], right.parts[3]);
      if (prev) {
        // The shared boundary: this row's bottom corners to the row
        // below's top corners. (Welding top-to-bottom instead spans two
        // box heights and holds nothing — the tower pancakes.)
        weld(game.world, left.parts[3], prev[0].parts[0]);
        weld(game.world, right.parts[2], prev[1].parts[1]);
      }
      prev = [left, right];
      const beam = makeBeam(game.world, 592, y, 688, y, 'steel');
      game.parts.push(beam);
      if (row % 2 === 0) {
        const brace = makeBeam(game.world, 592, y, 688, y - 44, 'wood');
        game.parts.push(brace);
      }
      y -= 44;
    }
    const weight = makeWeight(game.world, 640, 60);
    game.parts.push(weight);
    const ball = makeBall(game.world, 820, 600, 18);
    game.parts.push(ball);
    const wheel = makeWheel(game.world, 420, 600, 22);
    game.parts.push(wheel);
  } else if (scene === 'tower') {
    // A tall, braced tower standing past the red line. Neighbouring boxes
    // are welded at their corners, and guy wires hold the top, so the
    // tower stands as one structure instead of toppling.
    game.resetLevel('tower', { silent: true });
    let y = 640;
    let prev = null;
    let midBoxes = null;
    for (let row = 0; row < 8; row++) {
      const left = makeBox(game.world, 614, y - 22, 44, 44, 'wood');
      const right = makeBox(game.world, 666, y - 22, 44, 44, 'wood');
      game.parts.push(left, right);
      if (row === 4) midBoxes = [left, right];
      weld(game.world, left.parts[1], right.parts[0]);
      weld(game.world, left.parts[2], right.parts[3]);
      if (prev) {
        // The shared boundary: this row's bottom corners to the row
        // below's top corners.
        weld(game.world, left.parts[3], prev[0].parts[0]);
        weld(game.world, right.parts[2], prev[1].parts[1]);
      }
      prev = [left, right];
      const beam = makeBeam(game.world, 592, y, 688, y, 'steel');
      game.parts.push(beam);
      if (row % 2 === 0) {
        const brace = makeBeam(game.world, 592, y, 688, y - 44, 'wood');
        game.parts.push(brace);
      }
      y -= 44;
    }
    // A mast on top reaches past the line, and guy wires hold it steady.
    const mast = makeBeam(game.world, 640, y, 640, y - 92, 'steel');
    game.parts.push(mast);
    weld(game.world, mast.parts[0], prev[0].parts[0]);
    weld(game.world, mast.parts[0], prev[1].parts[1]);
    const pinL = makePin(game.world, 430, 640);
    const pinR = makePin(game.world, 850, 640);
    game.parts.push(pinL, pinR);
    const guyL = makeBeam(game.world, 640, y - 92, 430, 640, 'steel');
    const guyR = makeBeam(game.world, 640, y - 92, 850, 640, 'steel');
    game.parts.push(guyL, guyR);
    weld(game.world, guyL.parts[0], mast.parts[1]);
    weld(game.world, guyR.parts[0], mast.parts[1]);
    weld(game.world, guyL.parts[1], pinL.parts[0]);
    weld(game.world, guyR.parts[1], pinR.parts[0]);
    // A second pair of guys halfway up braces the middle, so the tower
    // cannot fold there while the top stays guyed.
    const pinL2 = makePin(game.world, 380, 640);
    const pinR2 = makePin(game.world, 900, 640);
    game.parts.push(pinL2, pinR2);
    const midY = 640 - 4 * 44;
    const guyL2 = makeBeam(game.world, 592, midY, 380, 640, 'steel');
    const guyR2 = makeBeam(game.world, 688, midY, 900, 640, 'steel');
    game.parts.push(guyL2, guyR2);
    // The guys start at the row's bottom corners, exactly where they end.
    weld(game.world, guyL2.parts[0], midBoxes[0].parts[3]);
    weld(game.world, guyR2.parts[0], midBoxes[1].parts[2]);
    weld(game.world, guyL2.parts[1], pinL2.parts[0]);
    weld(game.world, guyR2.parts[1], pinR2.parts[0]);
    const flag = makeBall(game.world, 640, y - 102, 14);
    game.parts.push(flag);
  } else {
    // Sandbox in full swing: cart off the ramp, balls bouncing, a stack.
    game.resetLevel('sandbox', { silent: true });
    if (game.cart) {
      // Roll the whole cart up to the foot of the ramp so it is mid-run.
      for (const p of game.cart.parts) { p.x += 260; p.px += 260; }
      game.cart.motor = 1; game.autoDrive = true;
    }
    let y = 640;
    for (let row = 0; row < 3; row++) {
      const box = makeBox(game.world, 1080, y - 22, 44, 44, 'wood');
      game.parts.push(box);
      y -= 44;
    }
    const w1 = makeWheel(game.world, 300, 600, 22);
    const w2 = makeWheel(game.world, 1140, 600, 20);
    const b1 = makeBall(game.world, 880, 560, 16);
    game.parts.push(w1, w2, b1);
    const plank = makePlank(game.world, 980, 520, 1080, 480, 'wood');
    game.parts.push(plank);
  }
  game.running = true;
  game.updateStatus();
}
