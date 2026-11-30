// main.js — the game itself: state, toolbar, tools, goals and the loop.
// The physics lives in physics.js, the parts in parts.js, the levels in
// levels.js and all drawing in render.js; this file wires them together
// and owns what the player can do.
import { World } from './physics.js';
import {
  PART_COSTS, makeBall, makeBeam, makeBox, makeCart, makePin,
  makePlank, makeWeight, makeWheel, removePart, weld,
} from './parts.js';
import { LEVELS, buildTerrain, checkBridgeWin, checkTowerWin, levelStartKit, stageScene, towerHeight } from './levels.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

const WORLD_W = 1280, WORLD_H = 720;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.world = new World(WORLD_W, WORLD_H);
    this.renderer = new Renderer(canvas);
    this.sounds = new SoundBank();
    this.input = new Input(canvas, this);
    this.parts = [];
    this.cart = null;
    this.flags = {};
    this.levelId = 'bridge';
    this.tool = 'beamWood';
    this.material = 'wood';
    this.running = true;
    this.spent = 0;
    this.brokenCount = 0;
    this.won = false;
    this.towerHoldTime = 0;
    this.weightDropped = false;
    this.autoDrive = false;
    this.ghost = null;
    this.dragged = null;
    this.weldFirst = null;
    this.beamStart = null;
    this.lastTime = 0;
    this.accumulator = 0;

    this.world.onBreak = (c) => {
      this.brokenCount++;
      this.sounds.snap();
      this.renderer.addDust((c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2, 10, '#a9803e');
      this.updateStatus();
    };
    this.world.onImpact = (p, speed) => {
      this.sounds.thunk(speed);
      if (speed > 420) {
        this.renderer.addDust(p.x, p.y + p.radius, 6);
        this.renderer.addFlash(p.x, p.y);
      }
    };

    this.buildToolbar();
    this.buildHud();
    this.resetLevel('bridge');
    const params = new URLSearchParams(location.search);
    const scene = params.get('scene');
    if (scene) {
      stageScene(this, scene);
    } else if (params.get('level') && LEVELS[params.get('level')]) {
      this.resetLevel(params.get('level'));
    }
    if (params.get('debug')) {
      // Headless probe: report the cart and the break count into the page.
      setInterval(() => {
        const el = document.getElementById('errlog');
        if (!el) return;
        if (this.cart) {
          const ws = this.cart.wheels.map((w) => `${Math.round(w.x)},${Math.round(w.y)}`).join(' ');
          const cs = this.cart.parts.slice(0, 4).map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ');
          const lb = this.world.lastBroken ? JSON.stringify(this.world.lastBroken) : 'none';
          el.textContent += `t=${this.world.time.toFixed(2)} wheels=[${ws}] chassis=[${cs}] broken=${this.brokenCount} last=${lb}\n`;
        } else {
          el.textContent += `t=${this.world.time.toFixed(2)} parts=${this.parts.length} broken=${this.brokenCount} last=${this.world.lastBroken ? JSON.stringify(this.world.lastBroken) : 'none'}\n`;
        }
      }, 500);
    }
    requestAnimationFrame((t) => this.loop(t));
  }

  // ---------- level lifecycle ----------

  resetLevel(levelId, opts = {}) {
    this.levelId = levelId;
    this.world = new World(WORLD_W, WORLD_H);
    this.world.onBreak = (c) => {
      this.brokenCount++;
      this.sounds.snap();
      this.renderer.addDust((c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2, 6, '#a9803e');
      this.updateStatus();
    };
    this.world.onImpact = (p, speed) => {
      this.sounds.thunk(speed);
      if (speed > 420) {
        this.renderer.addDust(p.x, p.y + p.radius, 4);
        this.renderer.addFlash(p.x, p.y);
      }
    };
    this.parts = [];
    this.cart = null;
    this.flags = {};
    this.spent = 0;
    this.brokenCount = 0;
    this.won = false;
    this.towerHoldTime = 0;
    this.weightDropped = false;
    this.autoDrive = false;
    this.ghost = null;
    this.beamStart = null;
    this.weldFirst = null;
    this.dragged = null;
    buildTerrain(this.world, levelId);
    levelStartKit(this, levelId);
    this.running = true;
    if (!opts.silent) this.showBanner('');
    this.updateStatus();
    this.updateLevelButtons();
  }

  get budget() { return LEVELS[this.levelId].budget; }
  get level() { return LEVELS[this.levelId]; }

  // ---------- toolbar & HUD (DOM, so it shows in screenshots) ----------

  buildToolbar() {
    const bar = document.getElementById('toolbar');
    const tools = [
      ['select', '✋ Move', 'Drag parts around'],
      ['beamWood', '🪵 Beam', 'Wood beam — drag two points'],
      ['beamSteel', '🔩 Steel beam', 'Strong, heavy, pricey'],
      ['rope', '🪢 Rope', 'Sags, stretches, never snaps stiff'],
      ['plank', '▬ Plank', 'A deck carts can drive on'],
      ['ball', '⚽ Ball', 'Bouncy ball'],
      ['box', '📦 Box', 'Stackable crate'],
      ['wheel', '🛞 Wheel', 'Rolls freely'],
      ['weight', '🪨 Weight', 'Heavy stone ball — drop it on things'],
      ['cart', '🚗 Cart', 'Drive it with A / D'],
      ['weld', '🔗 Weld', 'Click two joints to join them'],
      ['pin', '📌 Pin', 'Bolt a joint to the world'],
      ['erase', '🧹 Erase', 'Remove a part (full refund)'],
    ];
    for (const [id, label, title] of tools) {
      const b = document.createElement('button');
      b.textContent = label;
      b.title = title;
      b.dataset.tool = id;
      b.addEventListener('click', () => this.setTool(id));
      bar.appendChild(b);
    }
    const drive = document.createElement('button');
    drive.textContent = '▶ DRIVE';
    drive.id = 'driveBtn';
    drive.title = 'Hold to drive the cart (or hold D)';
    drive.addEventListener('pointerdown', () => { this.driveHeld = true; });
    window.addEventListener('pointerup', () => { this.driveHeld = false; });
    bar.appendChild(drive);
    const drop = document.createElement('button');
    drop.textContent = '⬇ Drop weight';
    drop.id = 'dropBtn';
    drop.title = 'Tower level: drop the wrecking ball on your tower';
    drop.addEventListener('click', () => this.dropWeight());
    bar.appendChild(drop);
    this.setTool('beamWood');
  }

  buildHud() {
    const levels = document.getElementById('levels');
    for (const [id, lv] of Object.entries(LEVELS)) {
      const b = document.createElement('button');
      b.textContent = lv.name;
      b.dataset.level = id;
      b.addEventListener('click', () => this.resetLevel(id));
      levels.appendChild(b);
    }
    document.getElementById('pauseBtn').addEventListener('click', () => this.togglePause());
    document.getElementById('resetBtn').addEventListener('click', () => this.resetLevel(this.levelId));
    document.getElementById('snapBtn').addEventListener('click', () => {
      this.input.snap = !this.input.snap;
      document.getElementById('snapBtn').textContent = this.input.snap ? '🧲 Snap: ON' : '🧲 Snap: OFF';
    });
    document.getElementById('soundBtn').addEventListener('click', () => {
      this.sounds.enabled = !this.sounds.enabled;
      document.getElementById('soundBtn').textContent = this.sounds.enabled ? '🔊 Sound: ON' : '🔇 Sound: OFF';
    });
  }

  setTool(id) {
    this.tool = id;
    this.beamStart = null;
    this.weldFirst = null;
    this.ghost = null;
    for (const b of document.querySelectorAll('#toolbar button[data-tool]')) {
      b.classList.toggle('active', b.dataset.tool === id);
    }
    this.updateStatus();
  }

  updateLevelButtons() {
    for (const b of document.querySelectorAll('#levels button')) {
      b.classList.toggle('active', b.dataset.level === this.levelId);
    }
    document.getElementById('levelName').textContent = this.level.name;
    document.getElementById('levelGoal').textContent = this.level.blurb;
    document.getElementById('dropBtn').style.display = this.levelId === 'tower' ? '' : 'none';
  }

  updateStatus() {
    const el = document.getElementById('status');
    const left = this.budget - this.spent;
    let goal = '';
    if (this.levelId === 'bridge') goal = this.won ? '✅ Cart crossed!' : 'Goal: cart past the green flag';
    else if (this.levelId === 'tower') {
      const top = towerHeight(this);
      goal = this.won ? '✅ Tower held!' : (top === null ? 'Goal: build above the red line' : `Tower top: ${Math.round(640 - top)}px high — need ${Math.round(640 - this.flags.heightLineY)}px`);
    } else goal = 'Free play — build anything';
    el.textContent = `Budget: ${left} left (${this.spent} spent) · Parts: ${this.parts.length} · Broken: ${this.brokenCount} · ${goal}`;
  }

  showBanner(text) {
    const b = document.getElementById('banner');
    b.textContent = text;
    b.style.display = text ? 'block' : 'none';
  }

  // ---------- tools ----------

  canAfford(cost) {
    if (this.spent + cost > this.budget) {
      this.showBanner(`Not enough budget — need ${cost}, have ${this.budget - this.spent} left. Erase something to refund it.`);
      setTimeout(() => { if (!this.won) this.showBanner(''); }, 2600);
      return false;
    }
    return true;
  }

  charge(cost) { this.spent += cost; this.updateStatus(); }

  placeAt(tool, p) {
    const W = this.world;
    let part = null;
    if (tool === 'ball' && this.canAfford(PART_COSTS.ball)) { part = makeBall(W, p.x, p.y, 16); this.charge(PART_COSTS.ball); }
    else if (tool === 'box' && this.canAfford(PART_COSTS.box)) { part = makeBox(W, p.x, p.y, 44, 44); this.charge(PART_COSTS.box); }
    else if (tool === 'wheel' && this.canAfford(PART_COSTS.wheel)) { part = makeWheel(W, p.x, p.y, 20); this.charge(PART_COSTS.wheel); }
    else if (tool === 'weight' && this.canAfford(PART_COSTS.weight)) { part = makeWeight(W, p.x, p.y); this.charge(PART_COSTS.weight); }
    else if (tool === 'cart' && this.canAfford(PART_COSTS.cart)) { part = makeCart(W, p.x, p.y); this.charge(PART_COSTS.cart); this.cart = part; }
    else if (tool === 'pin') { part = makePin(W, p.x, p.y); }
    if (part) { this.parts.push(part); this.updateStatus(); }
    return part;
  }

  partAt(p, maxDist = 34) {
    const near = this.world.nearestParticle(p.x, p.y, maxDist);
    if (!near) return null;
    return this.parts.find((part) => part.parts.includes(near)) || null;
  }

  onPointerDown(p, button) {
    this.sounds.ensure();
    if (button === 2) { // right-click erases, whatever the tool
      const part = this.partAt(p);
      if (part && part.kind !== 'pin') this.erasePart(part);
      return;
    }
    if (this.tool === 'select') {
      const near = this.world.nearestParticle(p.x, p.y, 30);
      if (near && !near.fixed) this.dragged = near;
      return;
    }
    if (this.tool === 'erase') {
      const part = this.partAt(p);
      if (part) this.erasePart(part);
      return;
    }
    if (this.tool === 'weld') {
      const near = this.world.nearestParticle(p.x, p.y, 26);
      if (!near) return;
      if (!this.weldFirst) { this.weldFirst = near; this.ghost = { kind: 'weld', a: near }; }
      else {
        const c = weld(this.world, this.weldFirst, near);
        if (c) this.renderer.addDust((this.weldFirst.x + near.x) / 2, (this.weldFirst.y + near.y) / 2, 4, '#c9d4e0');
        this.weldFirst = null;
        this.ghost = null;
      }
      return;
    }
    if (this.tool === 'beamWood' || this.tool === 'beamSteel' || this.tool === 'rope' || this.tool === 'plank') {
      if (!this.beamStart) { this.beamStart = p; this.ghost = { kind: 'line', from: p, to: p }; }
      else {
        const from = this.beamStart;
        const len = Math.hypot(p.x - from.x, p.y - from.y);
        if (len < 18) { this.beamStart = null; this.ghost = null; return; }
        let part = null;
        if (this.tool === 'beamWood' && this.canAfford(PART_COSTS.beamWood)) { part = makeBeam(this.world, from.x, from.y, p.x, p.y, 'wood'); this.charge(PART_COSTS.beamWood); }
        else if (this.tool === 'beamSteel' && this.canAfford(PART_COSTS.beamSteel)) { part = makeBeam(this.world, from.x, from.y, p.x, p.y, 'steel'); this.charge(PART_COSTS.beamSteel); }
        else if (this.tool === 'rope' && this.canAfford(PART_COSTS.rope)) { part = makeBeam(this.world, from.x, from.y, p.x, p.y, 'rope'); this.charge(PART_COSTS.rope); }
        else if (this.tool === 'plank' && this.canAfford(PART_COSTS.plank)) { part = makePlank(this.world, from.x, from.y, p.x, p.y, 'wood'); this.charge(PART_COSTS.plank); }
        if (part) this.parts.push(part);
        this.beamStart = null;
        this.ghost = null;
        this.updateStatus();
      }
      return;
    }
    this.placeAt(this.tool, p);
  }

  onPointerMove(p) {
    if (this.dragged) {
      this.dragged.x = p.x; this.dragged.y = p.y;
      this.dragged.px = p.x; this.dragged.py = p.y;
    }
    if (this.ghost && this.ghost.kind === 'line') this.ghost.to = p;
    if (this.ghost && this.ghost.kind === 'weld') this.ghost.to = p;
  }

  onPointerUp() { this.dragged = null; }

  erasePart(part) {
    const refund = { beamWood: 20, beamSteel: 45, rope: 12, plank: 30, ball: 15, box: 25, wheel: 35, weight: 30, cart: 90 }[part.kind] || 0;
    removePart(this.world, part);
    this.parts = this.parts.filter((x) => x !== part);
    if (this.cart === part) this.cart = null;
    this.spent = Math.max(0, this.spent - refund);
    this.updateStatus();
  }

  onKey(k, e) {
    if (k === ' ') { e.preventDefault(); this.togglePause(); }
    else if (k === 'r') this.resetLevel(this.levelId);
    else if (k === 'g') { this.input.snap = !this.input.snap; }
    else if (k === 'escape') { this.setTool('select'); }
    const shortcuts = { 1: 'select', 2: 'beamWood', 3: 'beamSteel', 4: 'rope', 5: 'plank', 6: 'ball', 7: 'box', 8: 'wheel', 9: 'cart' };
    if (shortcuts[k]) this.setTool(shortcuts[k]);
  }

  togglePause() {
    this.running = !this.running;
    document.getElementById('pauseBtn').textContent = this.running ? '⏸ Pause (Space)' : '▶ Play (Space)';
  }

  dropWeight() {
    if (this.levelId !== 'tower' || this.weightDropped) return;
    this.weightDropped = true;
    const top = towerHeight(this);
    const x = top === null ? 640 : 640;
    const weight = makeWeight(this.world, x, 40);
    this.parts.push(weight);
    this.showBanner('The weight is falling… hold the line for 5 seconds!');
  }

  // ---------- the loop ----------

  driveCart() {
    if (!this.cart) return;
    let dir = 0;
    if (this.input.keys.has('d') || this.input.keys.has('arrowright') || this.driveHeld) dir += 1;
    if (this.input.keys.has('a') || this.input.keys.has('arrowleft')) dir -= 1;
    if (this.autoDrive) dir = 1;
    this.cart.motor = dir;
    if (dir !== 0) {
      for (const w of this.cart.wheels) {
        // Push the wheel forward at ground level: a simple motor torque.
        w.applyForce(dir * 1800, 0);
      }
    }
  }

  checkGoals(dt) {
    if (this.won) return;
    if (this.levelId === 'bridge' && checkBridgeWin(this)) {
      this.won = true;
      this.sounds.win();
      this.renderer.addDust(1010, 520, 40, '#ffd76a');
      this.showBanner(`🏁 The cart crossed! Bridge held with ${this.budget - this.spent} budget to spare. Press R to build a better one.`);
    }
    if (this.levelId === 'tower' && this.weightDropped) {
      const top = towerHeight(this);
      if (top !== null && top <= this.flags.heightLineY) {
        this.towerHoldTime += dt;
        if (checkTowerWin(this)) {
          this.won = true;
          this.sounds.win();
          this.showBanner('🏆 The tower held for 5 seconds under the weight! Build taller next time.');
        }
      } else {
        this.towerHoldTime = 0;
      }
      this.updateStatus();
    }
  }

  drawGhost() {
    const ctx = this.renderer.ctx;
    if (!this.ghost) return;
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    if (this.ghost.kind === 'line') {
      ctx.beginPath(); ctx.moveTo(this.ghost.from.x, this.ghost.from.y); ctx.lineTo(this.ghost.to.x, this.ghost.to.y); ctx.stroke();
      const len = Math.hypot(this.ghost.to.x - this.ghost.from.x, this.ghost.to.y - this.ghost.from.y);
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(`${Math.round(len)}px`, (this.ghost.from.x + this.ghost.to.x) / 2 + 8, (this.ghost.from.y + this.ghost.to.y) / 2 - 8);
    } else if (this.ghost.kind === 'weld') {
      ctx.beginPath(); ctx.moveTo(this.ghost.a.x, this.ghost.a.y); ctx.lineTo(this.ghost.to.x, this.ghost.to.y); ctx.stroke();
    }
    ctx.restore();
  }

  drawGrid() {
    if (!this.input.snap) return;
    const ctx = this.renderer.ctx;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let x = 20; x < WORLD_W; x += 40) {
      for (let y = 20; y < WORLD_H; y += 40) ctx.fillRect(x, y, 2, 2);
    }
  }

  loop(t) {
    requestAnimationFrame((tt) => this.loop(tt));
    const dtMs = Math.min(50, this.lastTime ? t - this.lastTime : 16);
    this.lastTime = t;
    const dt = dtMs / 1000;
    if (this.running) {
      this.accumulator += dt;
      let steps = 0;
      while (this.accumulator >= 1 / 60 && steps < 3) {
        this.driveCart();
        this.world.step(1 / 60);
        this.accumulator -= 1 / 60;
        steps++;
      }
      if (steps === 3) this.accumulator = 0;
      this.checkGoals(dt);
    }
    this.renderer.draw(this, dt);
    this.drawGrid();
    this.drawGhost();
  }
}

// Boot. Errors are written into the page so a headless check can see them.
window.addEventListener('error', (e) => {
  const el = document.getElementById('errlog');
  if (el) el.textContent += `ERROR: ${e.message} @ ${e.filename}:${e.lineno}\n`;
});
window.addEventListener('unhandledrejection', (e) => {
  const el = document.getElementById('errlog');
  if (el) el.textContent += `REJECTION: ${e.reason}\n`;
});

const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__game = game;
