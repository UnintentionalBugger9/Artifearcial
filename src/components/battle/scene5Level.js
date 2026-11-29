import Phaser from 'phaser'
import { createCombatHud, gainCombatPower, preloadCombatHud, updateCombatHud, useCombatCombo } from './combatHud.js'
import { createElementEffectAnimations, playElementEffect, preloadElementEffects } from './sceneEffects.js'
import { blurDialogueBackdrop, createDialogueContinue, createDialoguePortrait, createDialogueShade, showBlurredMessage } from './dialogueFx.js'
import { getMarkedGroundAreas, setActorFeetOrigin } from './groundAreas.js'

const W = 1100, H = 620
const FONT = 'Bricolage Grotesque, sans-serif'
const SHEETS = [
  ['s5-mc-idle', 'mc/mc idle.png', 256, 5], ['s5-mc-run', 'mc/mc run.png', 256, 3],
  ['s5-mc-jump', 'mc/mc jump.png', 256, 5],
  ['s5-mc-attack', 'mc/mc attack.png', 256, 5],
]

export default class Scene5Level extends Phaser.Scene {
  constructor() { super('Scene5Level') }
  init(data) { this.levelData = data }
  preload() {
    preloadCombatHud(this)
    preloadElementEffects(this, 'ice')
    if (!this.textures.exists('s5-portrait-mc')) this.load.image('s5-portrait-mc', '/dialogue/mc%20dialogue.png')
    if (!this.textures.exists('s5-portrait-ai')) this.load.image('s5-portrait-ai', '/dialogue/villain%20dialogue.png')
    for (const [key, path, size] of SHEETS) {
      if (!this.textures.exists(key)) this.load.spritesheet(key, `/animations/${encodeURI(path)}`, { frameWidth: size, frameHeight: size })
    }
  }
  create() {
    this.phase = 'intro'; this.view = this.add.container(); this.projectiles = []; this.thrownObjects = []
    this.makeAnimations(); createElementEffectAnimations(this, 'ice'); this.fitCamera(); this.scale.on('resize', this.fitCamera, this)
    this.keys = this.input.keyboard.addKeys('A,D,LEFT,RIGHT,SPACE,SHIFT,J,K,ENTER,ESC')
    this.input.keyboard.on('keydown-ENTER', () => this.advanceDialogue())
    this.input.keyboard.on('keydown-ESC', () => this.exitLevel())
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fitCamera, this)
      this.game.canvas.style.filter = ''; this.time.timeScale = 1; this.tweens.timeScale = 1
    })
    if (this.levelData?.skipIntroToBattle) this.beginBattle()
    else this.showDialogue('AI-PT', 'Time for my telekinesis power.', () =>
      showBlurredMessage(this, 'Survive the barrage of objects thrown at you until AI-PT runs out of compute', { onContinue: () => this.beginBattle() }))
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
    return this.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color, lineSpacing: 5, wordWrap: { width: 770 } })
  }
  button(x, y, text, callback) {
    return this.add.text(x, y, text, { fontFamily: FONT, fontSize: '16px', color: '#fff', backgroundColor: '#242424', padding: 10 })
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
    const portrait = createDialoguePortrait(this, speaker === 'Antonio' ? 's5-portrait-mc' : 's5-portrait-ai', H)
    const name = this.label(270, H - 166, speaker, 21).setShadow(0, 2, '#000000', 5).setDepth(52)
    const text = this.label(270, H - 119, message, 18).setWordWrapWidth(770).setShadow(0, 2, '#000000', 5).setDepth(52)
    const enter = createDialogueContinue(this, 925, H - 53, () => this.advanceDialogue())
    this.view.add([shade, portrait, name, text, enter])
  }
  advanceDialogue() { if (this.phase === 'dialogue') { const next = this.nextDialogue; this.nextDialogue = null; next?.() } }
  beginBattle() {
    this.clearView(); this.phase = 'battle'; this.hp = 100; this.maxHp = 100; this.attackReady = 0; this.attackHold = 0
    this.dashReady = 0; this.parryReady = 0; this.parryUntil = 0
    this.nextObjectAt = this.time.now + 1200; this.objectsThrown = 0; this.objectGoal = 15
    this.nextFreezeAt = this.time.now + 5200; this.hurtUntil = 0
    this.playerFrozenUntil = 0; this.canvasReady = 0
    this.platforms = []; this.thrownObjects = []; this.projectiles = []
    const data = this.levelData
    data.snapshot.forEach((item, index) => {
      if (!this.textures.exists(item.texture)) return
      const name = String(item.assetName || decodeURI(item.name).split('/').at(-1)).toLowerCase()
      const image = this.add.image(item.x * W / data.width, item.y * H / data.height, item.texture)
        .setScale(item.scaleX * W / data.width, item.scaleY * H / data.height).setDepth(index === 0 ? 0 : 4)
      if (item.crop) image.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
      if (index === 0) return
      if (/^surface7\b/.test(name)) {
        this.platforms.push({ left: image.x - image.displayWidth / 2 + 8, right: image.x + image.displayWidth / 2 - 8, y: image.y - image.displayHeight / 2 + 6 })
      } else if (/^(bonus|square|pointer)/.test(name)) {
        image.setDepth(7)
        const sourceIndex = this.thrownObjects.length
        const homeX = W * (sourceIndex + 1) / 5, homeY = 120
        const iconScale = Math.min(1, 64 / Math.max(image.displayWidth, image.displayHeight))
        image.setScale(image.scaleX * iconScale, image.scaleY * iconScale)
        image.setPosition(homeX, homeY)
        this.thrownObjects.push({ image, homeX, homeY, busy: false, returning: false, name })
      }
    })
    const markedPlatforms = getMarkedGroundAreas(data, W, H)
    this.platforms = markedPlatforms.sort((a, b) => a.left - b.left)
    if (!this.platforms.length || this.thrownObjects.length !== 4) {
      this.phase = 'setup-error'
      const issue = [!this.platforms.length && 'marked playable ground', this.thrownObjects.length !== 4 && 'the four placed throw objects'].filter(Boolean).join(' and ')
      this.add.text(W / 2, H / 2, `Set up ${issue} in the Scene 5 editor, then click DONE.`, {
        fontFamily: FONT, fontSize: '22px', color: '#fff', backgroundColor: '#222', padding: 16,
      }).setOrigin(0.5).setDepth(60)
      return
    }
    const first = [...this.platforms].sort((a, b) => a.left - b.left)[0]
    this.player = this.actor(first.left + 34, 's5-mc-idle', first)
    createCombatHud(this, { showAi: false })
    this.hud = this.label(22, 90, 'DODGE THE OBJECTS', 18).setBackgroundColor('#252525').setPadding(8).setDepth(20)
    this.objectCounter = this.label(W - 22, 90, '', 18).setOrigin(1, 0).setBackgroundColor('#252525').setPadding(8).setDepth(20)
    this.controls = this.label(22, H - 40, 'Move · jump · dash · K parry · J attack / hold for full-power combo · Dodge 15 objects', 15).setBackgroundColor('#252525').setPadding(6).setDepth(20)
    this.updateHud()
  }
  actor(x, animation, platform) {
    x = Phaser.Math.Clamp(x, platform.left + 12, platform.right - 12)
    const sprite = setActorFeetOrigin(this.add.sprite(x, platform.y, animation), animation).setDepth(12).setDisplaySize(145, 145).play(animation)
    return { sprite, x, y: platform.y, vx: 0, vy: 0, face: 1, grounded: true, locked: 0, platform }
  }
  pointerPoint(pointer) { return this.cameras.main.getWorldPoint(pointer.x, pointer.y) }
  pointerDown(pointer) { if (this.phase === 'canvas' && this.keys.C.isDown) this.iceStroke = [this.pointerPoint(pointer)] }
  pointerMove(pointer) {
    if (!pointer.isDown || !this.iceStroke || this.phase !== 'canvas') return
    const point = this.pointerPoint(pointer), last = this.iceStroke.at(-1)
    this.canvasInk.lineStyle(5, 0xb9eeff, 0.95).lineBetween(last.x, last.y, point.x, point.y)
    this.iceStroke.push(point)
  }
  pointerUp() { /* Retain the drawn path until C is released. */ }
  startCanvas() {
    if (this.phase !== 'battle' || this.time.now < this.canvasReady) return
    this.phase = 'canvas'; this.iceStroke = []; this.time.timeScale = 0; this.tweens.timeScale = 0
    this.game.canvas.style.filter = 'grayscale(1)'
    this.canvasShade = this.add.rectangle(0, 0, W, H, 0x000000, 0.5).setDepth(35)
    this.canvasInk = this.add.graphics().setDepth(36)
    this.canvasTip = this.label(W / 2, 22, 'PAUSED · DRAW AN ICE TRACE · RELEASE C', 17).setOrigin(0.5).setDepth(37)
  }
  finishCanvas() {
    if (this.phase !== 'canvas') return
    const stroke = this.iceStroke || []
    this.game.canvas.style.filter = ''; this.time.timeScale = 1; this.tweens.timeScale = 1
    this.canvasShade?.destroy(); this.canvasTip?.destroy(); this.phase = 'battle'
    this.canvasInk.clear(); this.iceStroke = null; this.canvasReady = this.time.now + 1400
    if (stroke.length) {
      const end = stroke.at(-1)
      playElementEffect(this, 'ice', 'draw', end.x, end.y, { width: 110, height: 92, depth: 16, lifespan: 1400 })
      for (const projectile of this.projectiles) {
        if (projectile.busy && !projectile.returning &&
          Phaser.Math.Distance.Between(end.x, end.y, projectile.image.x, projectile.image.y) < 190) this.resetProjectile(projectile)
      }
    }
  }
  freezeAntonio() {
    this.playerFrozenUntil = this.time.now + 1550
    playElementEffect(this, 'ice', 'freeze', this.player.x, this.player.y - 45, { width: 105, height: 120, depth: 24, lifespan: 1550 })
    this.floatText(this.player.x, this.player.y - 125, 'CHILLED · SLOWED', '#c9f1ff')
  }
  createSnowfallUltimate() {
    this.attackReady = this.time.now + 3800
    this.floatText(W / 2, 90, 'SNOWFALL', '#dff8ff')
    for (let i = 0; i < 36; i++) {
      const x = Phaser.Math.Between(20, W - 20), y = Phaser.Math.Between(-H, -10)
      const flake = this.add.circle(x, y, Phaser.Math.Between(2, 5), 0xdff8ff, Phaser.Math.FloatBetween(0.55, 0.95)).setDepth(26)
      this.tweens.add({ targets: flake, x: x + Phaser.Math.Between(-100, 100), y: H + 30, alpha: 0.15, duration: Phaser.Math.Between(1600, 2800), delay: Phaser.Math.Between(0, 900), onComplete: () => flake.destroy() })
    }
    this.time.delayedCall(850, () => {
      if (this.phase === 'battle') this.projectiles.forEach(projectile => this.resetProjectile(projectile))
    })
  }
  createVillainSnowfall() {
    this.playerFrozenUntil = this.time.now + 1700
    this.floatText(W / 2, 90, 'AI-PT · SNOWFALL', '#dff8ff')
    for (let i = 0; i < 32; i++) {
      const x = Phaser.Math.Between(20, W - 20), y = Phaser.Math.Between(-H, -10)
      const flake = this.add.circle(x, y, Phaser.Math.Between(2, 5), 0xe6fbff, 0.85).setDepth(26)
      this.tweens.add({ targets: flake, x: x + Phaser.Math.Between(-90, 90), y: H + 20, alpha: 0.12,
        duration: Phaser.Math.Between(1500, 2400), delay: Phaser.Math.Between(0, 700), onComplete: () => flake.destroy() })
    }
  }
  animate(actor, key, duration = 0) {
    actor.sprite.setOrigin(0.5, 218 / 256).play(key, true).setDisplaySize(145, 145)
    if (duration) actor.locked = this.time.now + duration
  }
  updateHud() {
    this.objectCounter?.setText(`OBJECTS  ${this.objectsThrown || 0}/${this.objectGoal || 15}`)
    updateCombatHud(this)
  }
  attackObject(charged) {
    this.attackReady = this.time.now + (charged ? 1100 : 450)
    this.animate(this.player, 's5-mc-attack', 350)
    const reach = charged ? 350 : 230
    const targets = this.projectiles.filter(projectile => projectile.busy && !projectile.returning &&
      Math.abs(this.player.x - projectile.image.x) < reach &&
      Math.abs(this.player.y - 55 - projectile.image.y) < 170)
    if (charged) targets.forEach(projectile => this.resetProjectile(projectile))
    else if (targets.length) this.resetProjectile(targets[0])
  }
  nearestPlatform(x) { return this.platforms.reduce((best, p) => Math.abs((p.left + p.right) / 2 - x) < Math.abs((best.left + best.right) / 2 - x) ? p : best, this.platforms[0]) }
  launchPlacedObject() {
    if (this.objectsThrown >= this.objectGoal || this.projectiles.length > 0) return false
    const available = this.thrownObjects.filter(item => !item.busy)
    if (!available.length) return false
    const projectile = Phaser.Utils.Array.GetRandom(available)
    projectile.busy = true
    projectile.returning = false
    projectile.image.setPosition(projectile.homeX, projectile.homeY).setVisible(true)
    const targetX = Phaser.Math.Clamp(this.player.x + Phaser.Math.Between(-85, 85), 35, W - 35)
    const targetY = this.player.y - 55
    const dx = targetX - projectile.homeX, dy = targetY - projectile.homeY
    const distance = Math.max(1, Math.hypot(dx, dy)), speed = Phaser.Math.Between(350, 430)
    projectile.vx = dx / distance * speed; projectile.vy = dy / distance * speed
    this.projectiles.push(projectile)
    this.objectsThrown++
    this.nextObjectAt = Infinity
    this.updateHud()
    return true
  }
  update(_time, delta) {
    if (this.phase !== 'battle') return
    const now = this.time.now, dt = Math.min(delta / 1000, 0.033), p = this.player
    const just = key => Phaser.Input.Keyboard.JustDown(key)
    const move = Number(this.keys.D.isDown || this.keys.RIGHT.isDown) - Number(this.keys.A.isDown || this.keys.LEFT.isDown)
    if (move) p.face = move
    const chilled = now < this.playerFrozenUntil
    p.vx = chilled ? (now < this.dashUntil ? p.face * 260 : move * 90) : now < this.dashUntil ? p.face * 780 : move * 245
    if (just(this.keys.SPACE) && p.grounded) p.vy = -590
    if (just(this.keys.SHIFT) && now >= this.dashReady) { this.dashUntil = now + 180; this.dashReady = now + 950 }
    if (just(this.keys.K) && now >= this.parryReady) { this.parryUntil = now + 380; this.parryReady = now + 850 }
    if (just(this.keys.J) && now >= this.attackReady) { this.attackHold = now; this.comboArmed = this.combatPower === 100 }
    if (this.attackHold && !this.keys.J.isDown) {
      const charged = useCombatCombo(this, now - this.attackHold >= 700, this.comboArmed)
      this.attackHold = 0; this.attackObject(charged)
    }
    if (now >= p.locked) this.animate(p, p.grounded ? (move ? 's5-mc-run' : 's5-mc-idle') : 's5-mc-jump')
    if (now >= this.nextFreezeAt && p.grounded) {
      this.nextFreezeAt = now + 9000
      this.freezeAntonio()
    }
    if (this.objectsThrown < this.objectGoal && this.projectiles.length === 0 && now >= this.nextObjectAt) {
      this.launchPlacedObject()
    }
    this.integrate(p, dt)
    for (const projectile of this.projectiles) {
      if (!projectile.busy || projectile.returning) continue
      const image = projectile.image
      image.x += projectile.vx * dt; image.y += projectile.vy * dt; image.rotation += 7 * dt
      const hit = Math.abs(image.x - p.x) < image.displayWidth * 0.42 + 34 && Math.abs(image.y - p.y + 55) < image.displayHeight * 0.42 + 54
      if (hit) {
        if (now < this.parryUntil) {
          this.floatText(p.x, p.y - 110, 'PARRY', '#b9f2ff')
          gainCombatPower(this)
          this.resetProjectile(projectile)
        } else {
          this.damagePlayer(20)
          this.resetProjectile(projectile)
          break
        }
      } else if (image.x < -100 || image.x > W + 100 || image.y < -100 || image.y > H + 100) {
        gainCombatPower(this)
        this.resetProjectile(projectile)
      }
    }
    this.updateHud()
    if (this.phase === 'battle' && this.objectsThrown >= this.objectGoal && this.projectiles.length === 0) this.winDodge()
  }
  integrate(actor, dt) {
    const previousY = actor.y
    actor.vy += 1200 * dt; actor.x = Phaser.Math.Clamp(actor.x + actor.vx * dt, 12, W - 12); actor.y += actor.vy * dt
    actor.grounded = false
    if (actor.vy >= 0) {
      const ground = this.platforms.filter(p => actor.x >= p.left - 10 && actor.x <= p.right + 10 && previousY <= p.y + 2 && actor.y >= p.y)
        .sort((a, b) => a.y - b.y)[0]
      if (ground) { actor.y = ground.y; actor.vy = 0; actor.grounded = true; actor.platform = ground }
    }
    if (actor.y > H + 80) {
      const platform = this.nearestPlatform(actor.x)
      actor.x = Phaser.Math.Clamp(actor.x, platform.left + 16, platform.right - 16); actor.y = platform.y; actor.vy = 0; actor.grounded = true; actor.platform = platform
    }
    actor.sprite.setPosition(actor.x, actor.y).setFlipX(actor.face < 0)
  }
  damagePlayer(amount) {
    if (this.time.now < this.hurtUntil || this.phase !== 'battle') return
    this.hp = Math.max(0, this.hp - amount)
    this.hurtUntil = this.time.now + 850
    this.floatText(this.player.x, this.player.y - 110, `-${amount} HP`, '#ff9999')
    this.updateHud()
    if (this.hp === 0) {
      this.phase = 'failed'
      showBlurredMessage(this, 'Who put magic in this thing’s training data', {
        onRetry: () => this.scene.restart({ ...this.levelData, skipIntroToBattle: true }),
        onQuit: () => this.scene.start('StartScene'),
      })
    }
  }
  winDodge() {
    if (this.phase !== 'battle') return
    this.phase = 'complete'
    this.showDialogue('AI-PT', 'How foolish, human. You really think you defeated me?', () =>
      this.showDialogue('AI-PT', 'I escaped after the first level itself. It was my clone AI-mini you were fighting.', () =>
        this.showDialogue('AI-PT', 'I couldn’t have survived this long without it.', () => {
          if (this.registry.get('story-flow')) this.scene.start('BattleScene6', { autoStartLevel: true })
          else this.exitLevel()
        })))
  }
  resetProjectile(projectile) {
    if (projectile.returning) return
    projectile.returning = true
    this.tweens.add({ targets: projectile.image, x: projectile.homeX, y: projectile.homeY, rotation: 0, duration: 380, ease: 'Sine.easeOut', onComplete: () => {
      projectile.busy = false; projectile.returning = false
      this.projectiles = this.projectiles.filter(item => item !== projectile)
      if (this.phase === 'battle' && this.objectsThrown < this.objectGoal) this.nextObjectAt = this.time.now + 900
    } })
  }
  floatText() { return null }
  exitLevel() { this.scene.wake('BattleScene5'); this.scene.stop() }
}
