import Phaser from 'phaser'
import { createCombatHud, gainCombatPower, preloadCombatHud, updateCombatHud, useCombatCombo } from './combatHud.js'
import { initAbilityMenu, performPowerAttack, preloadAbilityMenu } from './abilityMenu.js'
import { createElementEffectAnimations, playElementEffect, preloadElementEffects } from './sceneEffects.js'
import { blurDialogueBackdrop, createDialogueContinue, createDialoguePortrait, createDialogueShade, showBlurredMessage } from './dialogueFx.js'
import { getMarkedGroundAreas, setActorFeetOrigin } from './groundAreas.js'

const W = 1100, H = 620
const FONT = 'Bricolage Grotesque, sans-serif'
const SHEETS = [
  ['s6-mc-idle', 'mc/mc idle.png', 256, 5], ['s6-mc-run', 'mc/mc run.png', 256, 3],
  ['s6-mc-jump', 'mc/mc jump.png', 256, 5], ['s6-mc-attack', 'mc/mc attack.png', 256, 5],
  ['s6-ai-idle', 'villain/villain idle.png', 256, 5], ['s6-ai-sword', 'villain/villain attack 1.png', 512, 5],
  ['s6-ai-throw', 'villain/villain attack 2.png', 256, 5],
  ['s6-ai-parry', 'villain/villain parry.png', 256, 5],
]
const AI_MOVE_GAP = 1000

export default class Scene6Level extends Phaser.Scene {
  constructor() { super('Scene6Level') }
  init(data) { this.levelData = data }
  preload() {
    preloadCombatHud(this)
    preloadAbilityMenu(this)
    preloadElementEffects(this, 'earth')
    if (!this.textures.exists('s6-portrait-mc')) this.load.image('s6-portrait-mc', '/dialogue/mc%20dialogue.png')
    if (!this.textures.exists('s6-portrait-ai')) this.load.image('s6-portrait-ai', '/dialogue/villain%20dialogue.png')
    for (const [key, path, size] of SHEETS) {
      if (!this.textures.exists(key)) this.load.spritesheet(key, `/animations/${encodeURI(path)}`, { frameWidth: size, frameHeight: size })
    }
  }
  create() {
    this.phase = 'intro'; this.view = this.add.container(); this.projectiles = []; this.holeEffects = []
    this.makeAnimations(); createElementEffectAnimations(this, 'earth'); this.fitCamera(); this.scale.on('resize', this.fitCamera, this)
    this.keys = this.input.keyboard.addKeys('A,D,LEFT,RIGHT,SPACE,SHIFT,J,K,C,ENTER,ESC')
    initAbilityMenu(this, 6, 'earth')
    this.input.keyboard.on('keydown-ENTER', () => this.advanceDialogue())
    this.input.keyboard.on('keydown-ESC', () => this.exitLevel())
    this.input.keyboard.on('keydown-C', () => this.startCanvas())
    this.input.keyboard.on('keyup-C', () => this.finishCanvas())
    this.input.on('pointerdown', this.pointerDown, this)
    this.input.on('pointermove', this.pointerMove, this)
    this.input.on('pointerup', this.pointerUp, this)
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fitCamera, this)
      this.game.canvas.style.filter = ''
      this.time.timeScale = 1; this.tweens.timeScale = 1
    })
    if (this.levelData?.skipIntroToBattle) this.beginBattle()
    else showBlurredMessage(this, 'Defeat AI-PT once and for all', { onContinue: () => this.beginBattle() })
    this.button(1000, 18, 'EDITOR', () => this.exitLevel()).setDepth(100)
  }
  fitCamera() {
    const zoom = Math.min(this.scale.width / W, this.scale.height / H)
    this.cameras.main.setViewport((this.scale.width - W * zoom) / 2, (this.scale.height - H * zoom) / 2, W * zoom, H * zoom)
      .setZoom(zoom).centerOn(W / 2, H / 2).setBackgroundColor('#1e1e1e')
  }
  makeAnimations() {
    for (const [key, , size, rows] of SHEETS) {
      if (this.anims.exists(key)) continue
      const source = this.textures.get(key).getSourceImage(), canvas = document.createElement('canvas')
      canvas.width = source.width; canvas.height = source.height
      const context = canvas.getContext('2d', { willReadFrequently: true }); context.drawImage(source, 0, 0)
      const frames = []
      for (let frame = 0; frame < rows * 5; frame++) {
        const pixels = context.getImageData(frame % 5 * size, Math.floor(frame / 5) * size, size, size).data
        let occupied = false
        for (let i = 3; i < pixels.length; i += 64) if (pixels[i] > 30) { occupied = true; break }
        if (occupied) frames.push({ key, frame })
      }
      this.anims.create({ key, frames: frames.length ? frames : [{ key, frame: 0 }], frameRate: 15, repeat: key.includes('idle') || key.includes('run') ? -1 : 0 })
    }
  }
  label(x, y, text, size = 20, color = '#fff') {
    return this.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color, lineSpacing: 5, wordWrap: { width: 780 } })
  }
  button(x, y, text, callback) {
    return this.add.text(x, y, text, { fontFamily: FONT, fontSize: '16px', color: '#fff', backgroundColor: '#29251e', padding: 10 })
      .setInteractive({ useHandCursor: true }).on('pointerdown', (_p, _x, _y, event) => { event.stopPropagation(); callback() })
  }
  clearView() { this.view.removeAll(true) }
  drawPlacedScene() {
    const data = this.levelData
    data.snapshot.forEach((item, index) => {
      if (!this.textures.exists(item.texture)) return
      const image = blurDialogueBackdrop(this.add.image(item.x * W / data.width, item.y * H / data.height, item.texture)
        .setScale(item.scaleX * W / data.width, item.scaleY * H / data.height).setDepth(index))
      if (item.crop) image.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
      this.view.add(image)
    })
  }
  showDialogue(speaker, message, next) {
    this.clearView(); this.phase = 'dialogue'; this.nextDialogue = next; this.drawPlacedScene()
    const shade = createDialogueShade(this, W, H)
    const portrait = createDialoguePortrait(this, speaker === 'Antonio' ? 's6-portrait-mc' : 's6-portrait-ai', H)
    const name = this.label(270, H - 166, speaker, 21).setShadow(0, 2, '#000000', 5).setDepth(52)
    const text = this.label(270, H - 119, message, 18).setWordWrapWidth(770).setShadow(0, 2, '#000000', 5).setDepth(52)
    const enter = createDialogueContinue(this, 925, H - 53, () => this.advanceDialogue())
    this.view.add([shade, portrait, name, text, enter])
  }
  advanceDialogue() { if (this.phase === 'dialogue') { const next = this.nextDialogue; this.nextDialogue = null; next?.() } }
  beginBattle() {
    this.clearView(); this.phase = 'battle'; this.playerHp = 100; this.aiHp = 100
    this.platforms = []; this.projectiles = []; this.attackReady = 0; this.dashReady = 0; this.parryReady = 0; this.parryUntil = 0
    this.aiActionState = 'teleport-wait'; this.aiActionAt = this.time.now + 1000
    const data = this.levelData
    data.snapshot.forEach((item, index) => {
      if (!this.textures.exists(item.texture)) return
      const name = String(item.assetName || decodeURI(item.name).split('/').at(-1)).toLowerCase()
      const image = this.add.image(item.x * W / data.width, item.y * H / data.height, item.texture)
        .setScale(item.scaleX * W / data.width, item.scaleY * H / data.height).setDepth(index === 0 ? 0 : 4)
      if (item.crop) image.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
      if (/platformer\s*-\s*ground/i.test(name)) {
        const ground = {
          image, left: image.x - image.displayWidth / 2 + 7, right: image.x + image.displayWidth / 2 - 7,
          y: image.y - image.displayHeight / 2 + 6, active: true,
        }
        this.platforms.push(ground)
      }
    })
    const tilePlatforms = this.platforms
    const markedPlatforms = getMarkedGroundAreas(data, W, H).sort((a, b) => a.left - b.left)
    const unassignedTiles = [...tilePlatforms]
    this.platforms = markedPlatforms.map(mark => {
      const markCenter = (mark.left + mark.right) / 2
      const candidates = unassignedTiles
        .map((tile, index) => ({ tile, index }))
        .filter(({ tile }) => tile.right > mark.left && tile.left < mark.right && Math.abs(tile.y - mark.y) < 36)
        .sort((a, b) => Math.abs((a.tile.left + a.tile.right) / 2 - markCenter) - Math.abs((b.tile.left + b.tile.right) / 2 - markCenter))
      const match = candidates[0]
      if (match) unassignedTiles.splice(match.index, 1)
      return { ...mark, image: match?.tile.image || null }
    })
    if (!this.platforms.length) {
      this.phase = 'setup-error'
      this.add.text(W / 2, H / 2, 'Mark the playable ground in the Scene 6 editor, then click DONE.', {
        fontFamily: FONT, fontSize: '22px', color: '#fff', backgroundColor: '#29251e', padding: 16,
      }).setOrigin(0.5).setDepth(60)
      return
    }
    this.platforms.sort((a, b) => a.left - b.left)
    this.player = this.actor(this.platforms[0].left + 36, this.platforms[0], 's6-mc-idle')
    const rightPlatform = this.platforms.at(-1)
    this.ai = this.actor(rightPlatform.right - 36, rightPlatform, 's6-ai-idle')
    this.ai.face = -1; this.ai.sprite.setFlipX(true)
    this.ai.nextParryAt = this.time.now + 900
    createCombatHud(this)
    this.hud = this.label(22, 90, '', 18).setBackgroundColor('#29251e').setPadding(9).setDepth(20)
    this.controls = this.label(22, H - 43, 'A/D or ←/→ move · Space jump · Shift dash · K parry · J mudball / hold for sliding rock · Hold C and draw across a ground tile to open a hole', 14).setBackgroundColor('#29251e').setPadding(6).setDepth(20)
    this.canvasInk = this.add.graphics().setDepth(40)
    this.updateHud()
  }
  actor(x, platform, animation) {
    x = Phaser.Math.Clamp(x, platform.left + 12, platform.right - 12)
    const sprite = setActorFeetOrigin(this.add.sprite(x, platform.y, animation), animation).setDepth(12).setDisplaySize(145, 145).play(animation)
    return { sprite, x, y: platform.y, vx: 0, vy: 0, face: 1, grounded: true, platform, locked: 0 }
  }
  animate(actor, key, duration = 0) {
    if (actor === this.ai && key === 's6-ai-sword') actor.sprite.setOrigin(0.5, 480 / 512).play(key, true).setDisplaySize(300, 300)
    else {
      actor.sprite.setOrigin(0.5, actor === this.ai ? 222 / 256 : 218 / 256)
        .play(key, true).setDisplaySize(145, 145)
    }
    if (duration) actor.locked = this.time.now + duration
  }
  updateHud() { this.hud?.setText(`POWER ${this.activeAbility.toUpperCase()} · Hold J for combo at full power`); updateCombatHud(this) }
  pointerPoint(pointer) { return this.cameras.main.getWorldPoint(pointer.x, pointer.y) }
  pointerDown(pointer) { if (this.phase === 'canvas' && this.keys.C.isDown) this.stroke = [this.pointerPoint(pointer)] }
  pointerMove(pointer) {
    if (!pointer.isDown || !this.stroke || this.phase !== 'canvas') return
    const point = this.pointerPoint(pointer), last = this.stroke.at(-1)
    this.canvasInk.lineStyle(6, 0xc89b64, 0.95).lineBetween(last.x, last.y, point.x, point.y)
    this.stroke.push(point)
  }
  pointerUp() { /* Keep the stroke until C is released. */ }
  startCanvas() {
    if (this.phase !== 'battle' || this.time.now < this.canvasReady) return
    this.phase = 'canvas'; this.stroke = []; this.time.timeScale = 0; this.tweens.timeScale = 0
    this.game.canvas.style.filter = 'grayscale(1)'
    this.canvasInk.setDepth(43)
    this.pauseShade = this.add.rectangle(0, 0, W, H, 0x000000, 0.52).setOrigin(0).setDepth(41)
    this.canvasTip = this.label(W / 2, 22, 'PAUSED · DRAW OVER A GROUND TILE · RELEASE C', 17).setOrigin(0.5).setDepth(42)
  }
  finishCanvas() {
    if (this.phase !== 'canvas') return
    const stroke = this.stroke || []
    this.game.canvas.style.filter = ''; this.time.timeScale = 1; this.tweens.timeScale = 1
    this.pauseShade?.destroy(); this.canvasTip?.destroy(); this.phase = 'battle'
    this.canvasInk.clear(); this.stroke = null; this.canvasReady = this.time.now + 1000
    if (stroke.length) this.eraseDrawnGround(stroke)
  }
  eraseDrawnGround(points) {
    const minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x))
    const minY = Math.min(...points.map(p => p.y)), maxY = Math.max(...points.map(p => p.y))
    const candidates = this.platforms.filter(tile => tile.active && tile.right >= minX && tile.left <= maxX && tile.y >= minY - 75 && tile.y <= maxY + 75)
    if (!candidates.length) { this.floatText(points.at(-1).x, points.at(-1).y, 'DRAW OVER A GROUND TILE', '#f0d2a5'); return }
    const chosen = candidates.reduce((best, tile) => {
      const centerX = (minX + maxX) / 2, distance = Math.abs((tile.left + tile.right) / 2 - centerX)
      return !best || distance < best.distance ? { tile, distance } : best
    }, null).tile
    this.openHole(chosen, 'ANTONIO')
  }
  openHole(platform, owner) {
    if (!platform?.active || this.phase !== 'battle') return
    const centerX = (platform.left + platform.right) / 2
    playElementEffect(this, 'earth', 'draw', centerX, platform.y - 3, {
      width: Math.min(platform.right - platform.left, 130), height: 48, depth: 30, lifespan: 1500,
    })
    this.floatText(centerX, platform.y - 42, `${owner} DREW A HOLE`, '#f0d2a5')
    this.time.delayedCall(500, () => {
      if (this.phase !== 'battle' || !platform.active) return
      platform.active = false
      if (platform.image) {
        this.tweens.add({
          targets: platform.image,
          y: platform.image.y + platform.image.displayHeight,
          duration: 450,
          ease: 'Quad.easeIn',
          onComplete: () => platform.image?.destroy(),
        })
      }
      for (const actor of [this.player, this.ai]) if (actor.platform === platform && Math.abs(actor.x - (platform.left + platform.right) / 2) < (platform.right - platform.left) * 0.55) {
        actor.grounded = false; actor.platform = null
      }
    })
  }
  launchMudball() {
    this.attackReady = this.time.now + 480
    this.animate(this.player, 's6-mc-attack', 350)
    const ball = playElementEffect(this, 'earth', 'attack', this.player.x + this.player.face * 30, this.player.y - 85, {
      width: 110, height: 77, depth: 18, flipX: this.player.face < 0, lifespan: 1800,
    })
    this.projectiles.push({ sprite: ball, owner: 'player', kind: 'mudball', vx: this.player.face * 560, vy: -25, life: this.time.now + 1800 })
  }
  launchEarthWall() {
    this.attackReady = this.time.now + 3400
    this.animate(this.player, 's6-mc-attack', 700)
    const direction = this.player.face, startX = Phaser.Math.Clamp(this.player.x + direction * 120, 90, W - 90)
    const rock = this.add.container(startX, this.player.y - 78).setDepth(19)
    const stone = this.add.graphics()
    stone.fillStyle(0x665744, 1).lineStyle(8, 0x30271e, 1)
      .fillPoints([{ x: -38, y: -78 }, { x: -28, y: -98 }, { x: -9, y: -87 }, { x: 6, y: -106 }, { x: 25, y: -88 }, { x: 40, y: -76 }, { x: 32, y: 78 }, { x: -32, y: 78 }], true)
      .strokePoints([{ x: -38, y: -78 }, { x: -28, y: -98 }, { x: -9, y: -87 }, { x: 6, y: -106 }, { x: 25, y: -88 }, { x: 40, y: -76 }, { x: 32, y: 78 }, { x: -32, y: 78 }], true)
    stone.lineStyle(3, 0x9b8060, 0.8).lineBetween(-18, -45, 4, -28).lineBetween(4, -28, -6, 8).lineBetween(20, 25, 10, 50)
    rock.add(stone)
    this.floatText(startX, this.player.y - 220, 'SLIDING EARTH WALL', '#f0d2a5')
    let hit = false
    this.tweens.add({
      targets: rock, x: direction > 0 ? W + 180 : -180, duration: 1900, ease: 'Sine.easeIn',
      onUpdate: () => {
        if (hit || Math.abs(rock.x - this.ai.x) > 115 || Math.abs(this.player.y - this.ai.y) > 180) return
        hit = true
        const collision = { owner: 'player', vx: direction * 420 }
        if (!this.parryAI(collision)) {
          this.damageActor(this.ai, 70, 'EARTH WALL · -70 HP')
          this.ai.vx = direction * 360
        }
      },
      onComplete: () => rock.destroy(),
    })
  }
  aiMudball() {
    this.animate(this.ai, 's6-ai-throw', 350)
    const dx = this.player.x - this.ai.x, dy = this.player.y - 85 - (this.ai.y - 80), length = Math.max(1, Math.hypot(dx, dy))
    const ball = playElementEffect(this, 'earth', 'attack', this.ai.x + this.ai.face * 30, this.ai.y - 85, {
      width: 110, height: 77, depth: 18, flipX: this.ai.face < 0, lifespan: 1800,
    })
    this.projectiles.push({ sprite: ball, owner: 'ai', kind: 'mudball', vx: dx / length * 410, vy: dy / length * 410, life: this.time.now + 2400 })
  }
  parryAI(projectile) {
    if (projectile.owner !== 'player' || this.time.now < this.ai.nextParryAt) return false
    this.ai.parryUntil = this.time.now + 600
    this.ai.nextParryAt = this.time.now + 2400
    this.animate(this.ai, 's6-ai-parry', 650)
    projectile.owner = 'ai'; projectile.reflected = true
    projectile.vx = -Math.sign(projectile.vx || 1) * Math.max(320, Math.abs(projectile.vx))
    projectile.vy = -100
    this.floatText(this.ai.x, this.ai.y - 120, 'PARRIED', '#f0d2a5')
    return true
  }
  damageActor(actor, amount, message) {
    if (actor === this.player) {
      this.playerHp = Math.max(0, this.playerHp - amount)
      this.floatText(actor.x, actor.y - 110, message || `-${amount} HP`, '#ffc2a6')
      if (this.playerHp <= 0) {
        this.phase = 'failed'
        showBlurredMessage(this, 'So close yet so far', {
          onRetry: () => this.scene.restart({ ...this.levelData, skipIntroToBattle: true }),
          onQuit: () => this.scene.start('StartScene'),
        })
      }
    } else {
      this.aiHp = Math.max(0, this.aiHp - amount)
      this.floatText(actor.x, actor.y - 110, message || `-${amount} HP`, '#f0d2a5')
      if (this.aiHp <= 0) {
        this.phase = 'ending'
        showBlurredMessage(this, 'Congratulations, you have eradicated the “soulless autocomplete”', {
          onContinue: () => {
            if (!this.registry.get('story-flow')) { this.exitLevel(); return }
            this.registry.set('story-flow', false)
            this.scene.wake('StartScene')
            this.scene.get('StartScene').startEndingSequence()
            this.scene.stop()
          },
        })
      }
    }
    this.updateHud()
  }
  teleportAIToGround() {
    const active = this.platforms.filter(platform => platform.active)
    if (!active.length) return
    const closestY = Math.min(...active.map(platform => Math.abs(platform.y - this.player.y)))
    const candidates = active.filter(platform => Math.abs(platform.y - this.player.y) <= closestY + 24)
    const platform = Phaser.Utils.Array.GetRandom(candidates)
    const inset = Math.min(30, (platform.right - platform.left) / 2)
    let side = Phaser.Math.Between(0, 1) ? 1 : -1
    let x = Phaser.Math.Clamp(this.player.x + side * Phaser.Math.Between(115, 155), platform.left + inset, platform.right - inset)
    if (platform === this.ai.platform && Math.abs(x - this.ai.x) < 80) {
      side *= -1
      x = Phaser.Math.Clamp(this.player.x + side * 145, platform.left + inset, platform.right - inset)
    }
    this.ai.x = x; this.ai.y = platform.y; this.ai.vx = 0; this.ai.vy = 0; this.ai.grounded = true; this.ai.platform = platform
    this.ai.face = this.player.x < x ? -1 : 1
    this.ai.sprite.setAlpha(0).setPosition(x, platform.y).setFlipX(this.ai.face < 0)
    this.tweens.add({ targets: this.ai.sprite, alpha: 1, duration: 160 })
  }
  swingAISword() {
    const ai = this.ai, player = this.player
    ai.face = player.x < ai.x ? -1 : 1
    this.animate(ai, 's6-ai-sword', 680)
    this.time.delayedCall(330, () => {
      if (this.phase !== 'battle') return
      const close = Math.abs(player.x - ai.x) < 180 && Math.abs(player.y - ai.y) < 155
      if (close && this.time.now < this.parryUntil) gainCombatPower(this)
      else if (close) this.damageActor(player, 20, 'STONE SWORD · -20 HP')
      else gainCombatPower(this)
    })
  }
  update(_time, delta) {
    if (this.phase !== 'battle') return
    const now = this.time.now, dt = Math.min(delta / 1000, 0.033), p = this.player, ai = this.ai
    const just = key => Phaser.Input.Keyboard.JustDown(key)
    const move = Number(this.keys.D.isDown || this.keys.RIGHT.isDown) - Number(this.keys.A.isDown || this.keys.LEFT.isDown)
    if (move) p.face = move
    p.vx = now < this.dashUntil ? p.face * 760 : move * 245
    if (just(this.keys.SPACE) && p.grounded) p.vy = -590
    if (just(this.keys.SHIFT) && now >= this.dashReady) { this.dashUntil = now + 180; this.dashReady = now + 950 }
    if (just(this.keys.K) && now >= this.parryReady) { this.parryUntil = now + 420; this.parryReady = now + 900 }
    if (just(this.keys.J) && now >= this.attackReady) { this.attackHold = now; this.comboArmed = this.combatPower === 100 }
    if (this.attackHold && !this.keys.J.isDown) {
      const held = useCombatCombo(this, now - this.attackHold >= 650, this.comboArmed); this.attackHold = 0
      if (this.activeAbility === 'earth') {
        if (held) this.launchEarthWall(); else this.launchMudball()
      } else performPowerAttack(this, this.activeAbility, held)
    }
    if (now >= p.locked) this.animate(p, p.grounded ? (move ? 's6-mc-run' : 's6-mc-idle') : 's6-mc-jump')
    ai.face = p.x < ai.x ? -1 : 1
    ai.vx = 0
    if (now >= ai.locked && this.aiActionState !== 'swing') this.animate(ai, 's6-ai-idle')
    if (now >= this.aiActionAt) {
      if (this.aiActionState === 'teleport-wait') {
        this.teleportAIToGround()
        this.aiActionState = 'windup'; this.aiActionAt = now + 1000 + AI_MOVE_GAP
      } else if (this.aiActionState === 'windup') {
        this.swingAISword()
        this.aiActionState = 'swing'; this.aiActionAt = now + 680 + AI_MOVE_GAP
      } else if (this.aiActionState === 'swing') {
        this.aiMudball()
        this.aiActionState = 'rest'; this.aiActionAt = now + 1000 + AI_MOVE_GAP
      } else if (this.aiActionState === 'rest') {
        this.teleportAIToGround()
        this.aiActionState = 'windup'; this.aiActionAt = now + 1000 + AI_MOVE_GAP
      }
    }
    this.integrate(p, dt); this.integrate(ai, dt)
    for (const projectile of [...this.projectiles]) {
      const shot = projectile.sprite
      shot.x += projectile.vx * dt; shot.y += projectile.vy * dt
      if (projectile.kind === 'mudball') projectile.vy += 110 * dt
      if (projectile.owner === 'player' && Math.abs(shot.x - ai.x) < (projectile.kind === 'wall' ? 100 : 44) && Math.abs(shot.y - ai.y + 70) < (projectile.kind === 'wall' ? 105 : 75)) {
        if (this.parryAI(projectile)) continue
        this.damageActor(ai, projectile.kind === 'wall' ? 45 : 18, projectile.kind === 'wall' ? 'EARTH WALL · -45 HP' : 'MUDBALL · -18 HP')
        if (projectile.kind === 'wall') ai.vx = Math.sign(projectile.vx) * 220
        this.removeProjectile(projectile)
      } else if (projectile.owner === 'ai' && Math.abs(shot.x - p.x) < (projectile.kind === 'wall' ? 85 : 38) && Math.abs(shot.y - p.y + 65) < 70) {
        if (now < this.parryUntil) {
          gainCombatPower(this)
          projectile.owner = 'player'; projectile.vx *= -1; projectile.vy = -120
          this.floatText(p.x, p.y - 110, 'PARRY', '#b9f2ff')
        } else {
          this.damageActor(p, 10, 'MUDBALL · -10 HP'); this.removeProjectile(projectile)
        }
      } else if (now > projectile.life || shot.x < -100 || shot.x > W + 100 || shot.y > H + 100) {
        if (projectile.owner === 'ai') gainCombatPower(this)
        this.removeProjectile(projectile)
      }
    }
    this.updateHud()
  }
  integrate(actor, dt) {
    const previousY = actor.y
    actor.vy += 1350 * dt; actor.x = Phaser.Math.Clamp(actor.x + actor.vx * dt, 10, W - 10); actor.y += actor.vy * dt
    actor.grounded = false
    if (actor.vy >= 0) {
      const floor = this.platforms.filter(tile => tile.active && actor.x >= tile.left - 8 && actor.x <= tile.right + 8 && previousY <= tile.y + 2 && actor.y >= tile.y)
        .sort((a, b) => a.y - b.y)[0]
      if (floor) { actor.y = floor.y; actor.vy = 0; actor.grounded = true; actor.platform = floor }
    }
    if (actor.y > H + 60) {
      const isPlayer = actor === this.player
      this.damageActor(actor, isPlayer ? 22 : 28, 'GROUND COLLAPSE · DAMAGE')
      const alive = this.platforms.filter(tile => tile.active)
      if (alive.length) {
        const floor = alive.reduce((best, tile) => Math.abs((tile.left + tile.right) / 2 - actor.x) < Math.abs((best.left + best.right) / 2 - actor.x) ? tile : best, alive[0])
        actor.x = Phaser.Math.Clamp(actor.x, floor.left + 14, floor.right - 14); actor.y = floor.y; actor.vy = 0; actor.grounded = true; actor.platform = floor
      } else actor.y = H + 80
    }
    actor.sprite.setPosition(actor.x, actor.y).setFlipX(actor.face < 0)
  }
  removeProjectile(projectile) {
    projectile.sprite.destroy()
    this.projectiles = this.projectiles.filter(item => item !== projectile)
  }
  floatText() { return null }
  exitLevel() { this.game.canvas.style.filter = ''; this.time.timeScale = 1; this.tweens.timeScale = 1; this.scene.wake('BattleScene6'); this.scene.stop() }
}
