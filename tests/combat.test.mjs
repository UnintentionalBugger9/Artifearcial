import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import { EventEmitter } from 'node:events'
import { hitDamage, remainingHealth } from '../src/components/battle/combatRules.js'
import { updateCombatHud } from '../src/components/battle/combatHud.js'
import { moveOnSolidTiles, standingTiles } from '../src/components/battle/tileCollision.js'
import { pauseGameplay } from '../src/components/battle/pauseGameplay.js'
import { strokeTouchesBox } from '../src/components/battle/strokeHit.js'
import { actorFrameStyle } from '../src/components/battle/actorSizing.js'

const require = createRequire(import.meta.url)
const Phaser = {
  Scene: class {}, Math: { Clamp: (value, low, high) => Math.max(low, Math.min(high, value)) },
  Geom: {
    Line: require('../node_modules/phaser/src/geom/line/Line.js'),
    Rectangle: require('../node_modules/phaser/src/geom/rectangle/Rectangle.js'),
    Intersects: { LineToRectangle: require('../node_modules/phaser/src/geom/intersects/LineToRectangle.js') },
  },
}
function load(file, symbol, extra = {}) {
  const code = readFileSync(new URL(`../src/components/battle/${file}`, import.meta.url), 'utf8')
    .replace(/^import .*\r?\n/gm, '').replace(/export default /g, '').replace(/export /g, '')
  return vm.runInNewContext(`${code}\n${symbol}`, { Phaser, hitDamage, remainingHealth, updateCombatHud, moveOnSolidTiles, standingTiles, pauseGameplay, strokeTouchesBox, playElementEffect: () => drawable(), ...extra })
}
// Phaser-style chainable drawing stub, keeping coordinates observable.
function drawable() {
  const target = { active: true }
  const proxy = new Proxy(target, { get(t, key) {
    return t[key] ?? ((...args) => {
      if (key === 'setPosition') { t.x = args[0]; t.y = args[1] }
      if (key === 'destroy') t.active = false
      return proxy
    })
  } })
  return proxy
}

test('three normal hits or two advantaged hits remove exactly one segment for either actor', () => {
  for (const target of ['ai', 'player']) {
    for (const advantage of [false, true]) {
      const scene = { scene: { key: advantage && target === 'player' ? 'WindLevel' : 'FireLevel' }, activeAbility: advantage && target === 'ai' ? 'wind' : 'fire' }
      const count = advantage ? 2 : 3
      let hp = 100
      for (let i = 0; i < count; i++) hp = remainingHealth(hp, hitDamage(scene, target, 999))
      assert.ok(Math.abs(hp - 80) < 1e-6)
      let frame
      updateCombatHud({ hp, combatHealthPlayer: { setFrame: value => { frame = value } } })
      assert.equal(frame, 1)
      for (let i = count; i < count * 5; i++) hp = remainingHealth(hp, hitDamage(scene, target))
      assert.equal(hp, 0)
    }
  }
  assert.equal(hitDamage({ scene: { key: 'FireLevel' }, activeAbility: 'fire' }, 'ai', 1, 'wind'), 10)
})

test('erasing a tile removes only its collider and leaves its neighbour usable', () => {
  const Level = load('scene6Level.js', 'Scene6Level', { playElementEffect: () => drawable() })
  const level = new Level()
  const left = { left: 0, right: 100, y: 400, bottom: 440, active: true }
  const right = { left: 100, right: 200, y: 400, bottom: 440, active: true }
  Object.assign(level, { phase: 'battle', platforms: [left, right], player: { x: 50, platform: left, grounded: true }, ai: { x: 150, platform: right, grounded: true } })
  level.eraseDrawnGround([{ x: 50, y: 390 }, { x: 50, y: 420 }])
  assert.equal(left.active, false)
  assert.equal(right.active, true)
  assert.equal(level.player.grounded, false)
  assert.equal(level.ai.grounded, true)
  const actor = { x: 150, y: 399, vy: 30, vx: 0, sprite: drawable() }
  level.integrate(actor, 0.03)
  assert.equal(actor.platform, right)
  assert.equal(actor.y, 400)
  actor.x = 50; actor.y = 399; actor.vy = 30
  level.integrate(actor, 0.03)
  assert.equal(actor.grounded, false)
})

test('ice canvas traps for two seconds and blocks earth AI parries while frozen', () => {
  const install = load('powerCanvas.js', 'installPowerCanvas', { playElementEffect: () => drawable() })
  const keyboard = new EventEmitter(), input = new EventEmitter()
  input.keyboard = keyboard
  const scene = { input, events: new EventEmitter(), time: { now: 1000 }, tweens: {}, phase: 'battle', activeAbility: 'ice',
    cameras: { main: { getWorldPoint: (x, y) => ({ x, y }) } }, add: { graphics: drawable, rectangle: drawable },
    ai: { x: 500, y: 400, sprite: drawable(), nextParryAt: 0 }, player: { face: 1 }, animate() {}, floatText() {} }
  install(scene)
  keyboard.emit('keydown-C', { repeat: false })
  input.emit('pointerdown', { x: 500, y: 340 })
  input.emit('pointerup')
  assert.equal(scene.phase, 'battle')
  assert.equal(scene.aiFrozenUntil, 3000)
  assert.equal(scene.ai.stunned, 3000)
  const parry = load('scene6Level.js', 'Scene6Level').prototype.parryAI
  scene.time.now = 2999
  assert.equal(parry.call(scene, { owner: 'player', vx: 100 }), false)
  scene.time.now = 3000
  assert.equal(parry.call(scene, { owner: 'player', vx: 100 }), true)
})

test('water hit holds the impact location before teleporting behind the player', () => {
  const Level = load('waterLevel.js', 'WaterLevel')
  const level = new Level(), callbacks = []
  Object.assign(level, { scene: { key: 'WaterLevel' }, phase: 'battle', activeAbility: 'water', aiHp: 100, aiAttackToken: 0,
    time: { now: 1000, delayedCall: (delay, callback) => { callbacks.push({ delay, callback }); return { remove() {} } } },
    ai: { x: 200, y: 400, groundOffset: 0, sprite: drawable() },
    player: { x: 800, face: 1, platform: { left: 0, right: 1100, y: 400 } }, aiBubbleShots: [],
    applySlow: (actor, duration) => { actor.slowUntil = 1000 + duration } })
  level.damageAI(1)
  assert.equal(level.ai.x, 200)
  assert.equal(level.ai.y, 400)
  assert.equal(callbacks[0].delay, 2000)
  callbacks[0].callback()
  assert.equal(level.ai.x, 688)
})

test('replay unlocks all six gems even after a lightning sacrifice', () => {
  const init = load('abilityMenu.js', 'initAbilityMenu', { installPowerCanvas() {}, createElementEffectAnimations() {} })
  const scene = { registry: { get: key => ({ 'replay-unlocked': true, 'lightning-sacrifice': true, 'active-ability': 'fire' })[key] }, input: { keyboard: new EventEmitter() }, events: new EventEmitter() }
  init(scene, 1, 'wind')
  assert.equal(scene.unlockedAbilities.length, 6)
  assert.equal(scene.activeAbility, 'fire')
})

test('both saved engravings render on every output', () => {
  const strokes = [[[{ x: 0, y: 0 }, { x: 1, y: 1 }]], [[{ x: 0.5, y: 0.5 }]]]
  const render = load('engravings.js', 'renderEngravings', { localStorage: { getItem: () => JSON.stringify(strokes) } })
  let lines = 0, dots = 0
  const graphics = { lineStyle() { return this }, fillStyle() { return this }, lineBetween() { lines++ }, fillCircle() { dots++ } }
  render(graphics, 0, 0, 442, 285); render(graphics, 0, 0, 442, 285)
  assert.equal(lines, 2); assert.equal(dots, 2)
})

test('removed tile exposes the tile below; intact sides and undersides remain solid', () => {
  const upper = { left: 100, right: 200, y: 400, bottom: 450, active: false }
  const lower = { left: 100, right: 200, y: 450, bottom: 500, active: true }
  const neighbour = { left: 200, right: 300, y: 400, bottom: 500, active: true }
  const tiles = [upper, lower, neighbour]
  const actor = { x: 150, y: 400, vx: 0, vy: 0 }
  for (let i = 0; i < 20; i++) moveOnSolidTiles(actor, tiles, 0.033)
  assert.equal(actor.y, 450)
  assert.equal(actor.platform, lower)
  actor.vx = 1000
  moveOnSolidTiles(actor, tiles, 0.1)
  assert.equal(actor.x, 184)
  actor.x = 150; actor.y = 610; actor.vx = 0; actor.vy = -500
  moveOnSolidTiles(actor, tiles, 0.1)
  assert.equal(actor.y, 590)
  assert.equal(actor.vy, 0)
})

test('C tap keeps grayscale and animation pause until drawing, preserving cooldowns', () => {
  const install = load('powerCanvas.js', 'installPowerCanvas')
  const keyboard = new EventEmitter(), input = new EventEmitter(); input.keyboard = keyboard
  const anim = { isPlaying: true, isPaused: false, parent: { active: true }, pause() { this.isPaused = true }, resume() { this.isPaused = false } }
  const scene = { phase: 'battle', activeAbility: 'earth', input, events: new EventEmitter(),
    game: { canvas: { style: { filter: '' } } }, children: { list: [{ anims: anim }] },
    time: { now: 1000, timeScale: 1 }, tweens: { timeScale: 1 }, attackReady: 2000,
    cameras: { main: { getWorldPoint: (x, y) => ({ x, y }) } }, add: { rectangle: drawable, graphics: drawable },
    eraseDrawnGround() { this.erased = true } }
  install(scene)
  keyboard.emit('keydown-C', { repeat: false }); keyboard.emit('keyup-C')
  assert.equal(scene.phase, 'power-canvas'); assert.equal(scene.game.canvas.style.filter, 'grayscale(1)')
  assert.equal(anim.isPaused, true); assert.equal(scene.time.timeScale, 0)
  scene.time.now = 6000
  input.emit('pointerdown', { x: 150, y: 450 }); input.emit('pointerup')
  assert.equal(scene.erased, true); assert.equal(scene.phase, 'battle')
  assert.equal(scene.attackReady, 7000); assert.equal(anim.isPaused, false)
  assert.equal(scene.game.canvas.style.filter, ''); assert.equal(scene.time.timeScale, 1)
})

test('Scene 5 object hits remove a full segment and respect invulnerability', () => {
  const Level = load('scene5Level.js', 'Scene5Level')
  const level = new Level()
  Object.assign(level, { hp: 100, phase: 'battle', time: { now: 1000 }, hurtUntil: 0, player: { x: 0, y: 0 }, updateHud() {} })
  level.damagePlayer(20); assert.equal(level.hp, 80)
  level.damagePlayer(20); assert.equal(level.hp, 80)
  level.time.now = 2000
  level.damagePlayer(20); assert.equal(level.hp, 60)
})

test('teleport departure never moves the villain and enables walking to the border', () => {
  const callbacks = []
  const teleport = load('levelExit.js', 'teleportLevelExit')
  const sprite = drawable(); sprite.setPosition(500, 400); sprite.anims = { pause() {} }
  const scene = { ai: { sprite }, player: {}, clearView() {}, animate() {}, tweens: { killTweensOf() {} },
    time: { delayedCall: (_delay, callback) => callbacks.push(callback) } }
  teleport(scene, 'BattleScene2')
  assert.equal(sprite.x, 500); assert.equal(scene.phase, 'escape')
  callbacks[0]()
  assert.equal(sprite.x, 500); assert.equal(scene.phase, 'exit-walk')
  assert.equal(scene.nextSceneAtBorder, 'BattleScene2')
})

test('water victory removes all bubbles and cancels the delayed teleport', () => {
  const Level = load('waterLevel.js', 'WaterLevel')
  const level = new Level(), aiBubble = drawable(), playerBubble = drawable(), shot = drawable(), circle = drawable()
  let cancelled = false
  Object.assign(level, { phase: 'battle', player: { slowVisual: playerBubble }, ai: { slowVisual: aiBubble },
    aiAttackToken: 1, aiBubbleShots: [{ sprite: shot }], shurikenShots: [], bubbles: [{ circle }],
    hitTeleport: { remove() { cancelled = true } }, showDialogue() {} })
  level.winLevel()
  for (const effect of [aiBubble, playerBubble, shot, circle]) assert.equal(effect.active, false)
  assert.equal(cancelled, true); assert.equal(level.ai.slowVisual, null)
})

test('wind drawing on leaf opens a portal during story flow and Yes enters Scene 4', () => {
  let yes, started
  const Level = load('waterLevel.js', 'WaterLevel', { showPortalChoice: (_scene, _title, _warning, onYes) => { yes = onYes } })
  const level = new Level(), leaf = drawable(), box = drawable()
  Object.assign(leaf, { x: 100, y: 100, displayWidth: 40, displayHeight: 40 })
  Object.assign(box, { x: 100, y: 200, displayHeight: 50 })
  Object.assign(level, { phase: 'battle', leaf, lbox: box, player: { x: 900, y: 400, face: 1 },
    time: { now: 0 }, platforms: [{ left: 0, right: 1100, y: 400 }], animate() {},
    add: { circle: drawable }, tweens: { add: config => config.onComplete() },
    registry: { get: () => true, set() {} }, scene: { stop() {}, start: key => { started = key } } })
  assert.equal(level.tryWindLeaf([{ x: 0, y: 100 }, { x: 200, y: 100 }]), true)
  assert.equal(level.boxLanded, true); assert.equal(typeof yes, 'function')
  yes(); assert.equal(started, 'BattleScene4')
  assert.equal(level.tryWindLeaf([{ x: 100, y: 100 }]), false)
})

test('attack body sizes match idle heights despite different frame padding', () => {
  const mc = actorFrameStyle('mc-attack'), villain = actorFrameStyle('ai-attack')
  assert.ok(Math.abs(mc.size / 256 * 215 - 145 / 256 * 178) < 1e-6)
  assert.ok(Math.abs(villain.size / 512 * 176 - 145 / 256 * 188) < 1e-6)
  for (const key of ['mc-attack', 's5-mc-attack', 's6-mc-attack']) assert.equal(actorFrameStyle(key).size, mc.size)
})

test('lightning spritesheet definitions agree with supplied manifests', () => {
  const sheets = load('sceneEffects.js', 'SHEETS')
  for (const kind of ['attack', 'draw', 'ult']) {
    const manifest = JSON.parse(readFileSync(new URL(`../public/scenes/lightning/${kind}_manifest.json`, import.meta.url)))
    assert.equal(sheets.lightning[kind].width, manifest.source_size[0])
    assert.equal(sheets.lightning[kind].height, manifest.source_size[1])
    assert.equal(sheets.lightning[kind].frames, manifest.frames.length)
  }
})
