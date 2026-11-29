import Phaser from 'phaser'
import { createCombatHud, gainCombatPower, preloadCombatHud, updateCombatHud, useCombatCombo } from './combatHud.js'
import { initAbilityMenu, performPowerAttack, preloadAbilityMenu } from './abilityMenu.js'
import { createElementEffectAnimations, playElementEffect, preloadElementEffects } from './sceneEffects.js'
import { blurDialogueBackdrop, createDialogueContinue, createDialoguePortrait, createDialogueShade, showBlurredMessage } from './dialogueFx.js'
import { getMarkedGroundAreas, mapEditorImage, setActorFeetOrigin } from './groundAreas.js'
import { addSceneMarginBackdrop, fitSceneCamera } from './sceneViewport.js'
import { createPPrompt } from './portalChoice.js'

const W = 1100, H = 620
const FONT = 'Bricolage Grotesque, sans-serif'
const SHEETS = [
  ['mc-idle', 'mc/mc idle.png', 256, 5], ['mc-run', 'mc/mc run.png', 256, 3],
  ['mc-jump', 'mc/mc jump.png', 256, 5], ['mc-attack', 'mc/mc attack.png', 256, 5],
  ['mc-damage', 'mc/mc damage.png', 256, 5], ['ai-idle', 'villain/villain idle.png', 256, 5],
  ['ai-attack', 'villain/villain attack 1.png', 512, 5],
]

export default class FireLevel extends Phaser.Scene {
  constructor() { super('FireLevel') }
  init(data) { this.levelData = data }
  preload() {
    preloadCombatHud(this)
    preloadAbilityMenu(this)
    preloadElementEffects(this, 'fire')
    this.load.image('fire-lava', '/scenes/scene2/lava%20%201.png')
    this.load.image('fire-barrel', '/scenes/scene2/barrel%201.png')
    this.load.image('portrait-mc', '/dialogue/mc%20dialogue.png')
    this.load.image('portrait-ai', '/dialogue/villain%20dialogue.png')
    for (const [key, path, size] of SHEETS) {
      if (!this.textures.exists(key)) this.load.spritesheet(key, `/animations/${encodeURI(path)}`, { frameWidth: size, frameHeight: size })
    }
  }
  create() {
    this.phase = 'intro'; this.view = this.add.container(); this.projectiles = []
    this.makeAnimations(); this.fitCamera(); this.scale.on('resize', this.fitCamera, this)
    createElementEffectAnimations(this, 'fire')
    this.keys = this.input.keyboard.addKeys('A,D,LEFT,RIGHT,SPACE,SHIFT,J,K,C,P,ENTER,ESC')
    initAbilityMenu(this, 2, 'fire')
    this.input.keyboard.on('keydown-ENTER', () => this.advanceDialogue())
    this.input.keyboard.on('keydown-ESC', () => this.exitLevel())
    this.input.keyboard.on('keydown-C', () => this.startCanvas())
    this.input.keyboard.on('keyup-C', () => this.finishCanvas())
    this.input.keyboard.on('keydown-P', () => this.useBarrel())
    this.input.on('pointerdown', this.pointerDown, this)
    this.input.on('pointermove', this.pointerMove, this)
    this.input.on('pointerup', this.pointerUp, this)
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fitCamera, this)
      this.game.canvas.style.filter = ''
    })
    if (this.levelData?.skipIntroToBattle) this.beginBattle()
    else this.showDialogue('AI-PT', 'Fighting you really took a lot of power and overheated me.', () =>
      this.showDialogue('AI-PT', 'As a result, this world of mine has been engulfed in fire.', () =>
        this.showDialogue('AI-PT', 'Worry not. This shall be the end of you, pitiful human.', () => this.beginBattle())))
    this.button(1000, 18, 'EDITOR', () => this.exitLevel()).setDepth(100)
  }
  fitCamera() {
    fitSceneCamera(this, W, H, '#1e1e1e')
  }
  makeAnimations() {
    for (const [key, , size, rows] of SHEETS) {
      if (this.anims.exists(key)) continue
      const source = this.textures.get(key).getSourceImage(), canvas = document.createElement('canvas')
      canvas.width = source.width; canvas.height = source.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(source, 0, 0)
      const frames = []
      for (let frame = 0; frame < rows * 5; frame++) {
        const pixels = ctx.getImageData(frame % 5 * size, Math.floor(frame / 5) * size, size, size).data
        let visible = false
        for (let i = 3; i < pixels.length; i += 64) if (pixels[i] > 30) { visible = true; break }
        if (visible) frames.push({ key, frame })
      }
      this.anims.create({ key, frames: frames.length ? frames : [{ key, frame: 0 }], frameRate: 16, repeat: key.includes('idle') || key.includes('run') ? -1 : 0 })
    }
  }
  label(x, y, text, size = 20, color = '#ffffff') {
    return this.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color, lineSpacing: 5, wordWrap: { width: 760 } })
  }
  button(x, y, text, callback) {
    return this.add.text(x, y, text, { fontFamily: FONT, fontSize: '16px', color: '#fff', backgroundColor: '#222222', padding: 10 })
      .setInteractive({ useHandCursor: true }).on('pointerdown', (_p, _x, _y, event) => { event.stopPropagation(); callback() })
  }
  clearView() { this.view.removeAll(true) }
  addSceneBackdrop() {
    const data = this.levelData
    addSceneMarginBackdrop(this, data, W, H, this.view)
    data.snapshot.forEach((item, i) => {
      if (!this.textures.exists(item.texture)) return
      const transform = mapEditorImage(item, data, W, H)
      const image = this.add.image(transform.x, transform.y, item.texture)
        .setScale(transform.scaleX, transform.scaleY).setDepth(i)
      if (item.crop) image.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
      blurDialogueBackdrop(image)
      this.view.add(image)
    })
  }
  showDialogue(speaker, message, next) {
    this.clearView(); this.phase = 'dialogue'; this.nextDialogue = next
    this.addSceneBackdrop()
    const shade = createDialogueShade(this, W, H)
    const portrait = createDialoguePortrait(this, speaker === 'Antonio' ? 'portrait-mc' : 'portrait-ai', H)
    const name = this.label(270, H - 166, speaker, 21).setShadow(0, 2, '#000000', 5).setDepth(52)
    const text = this.label(270, H - 119, message, 18).setWordWrapWidth(770).setShadow(0, 2, '#000000', 5).setDepth(52)
    const enter = createDialogueContinue(this, 925, H - 53, () => this.advanceDialogue())
    this.view.add([shade, portrait, name, text, enter])
  }
  advanceDialogue() { if (this.phase === 'dialogue') { const next = this.nextDialogue; this.nextDialogue = null; next?.() } }
  beginBattle() {
    this.clearView(); this.phase = 'battle'; this.hp = 100; this.aiHp = 100
    this.fireReady = 0; this.windReady = 0; this.dashReady = 0; this.parryReady = 0; this.nextAI = this.time.now + 1800
    this.platforms = []; this.barrels = []; this.lavaZones = []
    const data = this.levelData
    addSceneMarginBackdrop(this, data, W, H)
    data.snapshot.forEach((item, i) => {
      if (!this.textures.exists(item.texture)) return
      const name = String(item.assetName || decodeURI(item.name).split('/').at(-1)).toLowerCase()
      const transform = mapEditorImage(item, data, W, H)
      const image = this.add.image(transform.x, transform.y, item.texture)
        .setScale(transform.scaleX, transform.scaleY).setDepth(i === 0 ? 0 : 3)
      if (item.crop) image.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
      if (i === 0) return
      if (/^fbb68269/i.test(name)) {
        const top = image.y - image.displayHeight / 2 + 7
        this.platforms.push({ left: image.x - image.displayWidth / 2 + 8, right: image.x + image.displayWidth / 2 - 8, y: top })
      } else if (/^barrel\s*1(?:\.|$)/i.test(name)) this.barrels.push({ x: image.x, y: image.y, used: false, sprite: image })
    })
    const markedPlatforms = getMarkedGroundAreas(data, W, H, true)
    this.platforms = markedPlatforms.sort((a, b) => a.left - b.left)
    if (!this.platforms.length) {
      this.phase = 'setup-error'
      this.add.text(W / 2, H / 2, 'Mark the playable ground in the Scene 2 editor, then click DONE.', {
        fontFamily: FONT, fontSize: '22px', color: '#ffffff', backgroundColor: '#241a17', padding: 16,
      }).setOrigin(0.5)
      return
    }
    this.player = this.actor(this.platforms[0].left + 35, 'mc-idle')
    this.ai = this.actor(this.platforms.at(-1).right - 35, 'ai-idle')
    createCombatHud(this)
    this.hud = this.label(22, 90, '', 17).setBackgroundColor('#241a17').setPadding(8).setDepth(20)
    this.controls = this.label(22, H - 55, 'A/D or ←/→ move · Space jump · Shift dash · K parry · J fireball / hold to erupt\nHold C and draw to create lava plumes · P near barrel: interact', 15).setBackgroundColor('#241a17').setPadding(6).setDepth(20)
    this.prompt = createPPrompt(this, () => this.useBarrel())
    this.canvasInk = this.add.graphics().setDepth(31)
    this.updateHud()
  }
  actor(x, animation) {
    const floor = this.platforms.find(p => x >= p.left && x <= p.right) || this.platforms[0]
    x = Phaser.Math.Clamp(x, floor.left + 12, floor.right - 12)
    const sprite = setActorFeetOrigin(this.add.sprite(x, floor.y, animation), animation).setDepth(10).setDisplaySize(145, 145).play(animation)
    return { sprite, x, y: floor.y, vx: 0, vy: 0, face: 1, grounded: true, locked: 0, stunned: 0 }
  }
  animate(actor, key, duration = 0) {
    if (actor === this.ai && key === 'ai-attack') actor.sprite.setOrigin(0.5, 480 / 512).play(key, true).setDisplaySize(300, 300)
    else {
      const isMcAttack = actor === this.player && key === 'mc-attack'
      actor.sprite.setOrigin(0.5, actor === this.ai ? 222 / 256 : isMcAttack ? 234 / 256 : 218 / 256)
        .play(key, true).setDisplaySize(isMcAttack ? 122 : 145, isMcAttack ? 122 : 145)
    }
    if (duration) actor.locked = this.time.now + duration
  }
  pointerPoint(pointer) { return this.cameras.main.getWorldPoint(pointer.x, pointer.y) }
  pointerDown(pointer) { if (this.phase === 'canvas' && this.keys.C.isDown) this.stroke = [this.pointerPoint(pointer)] }
  pointerMove(pointer) {
    if (!pointer.isDown || !this.stroke || this.phase !== 'canvas') return
    const p = this.pointerPoint(pointer), last = this.stroke.at(-1)
    this.canvasInk.lineStyle(3, 0xffd369, 0.95).lineBetween(last.x, last.y, p.x, p.y); this.stroke.push(p)
  }
  pointerUp() { if (this.phase === 'canvas' && this.stroke?.length > 1) this.pendingPlumeX = this.stroke.at(-1).x; this.stroke = null }
  startCanvas() {
    if (this.phase !== 'battle' || this.time.now < this.windReady) return
    this.phase = 'canvas'; this.time.timeScale = 0; this.tweens.timeScale = 0
    this.oldFilter = this.game.canvas.style.filter; this.game.canvas.style.filter = 'grayscale(1)'
    this.pauseShade = this.add.rectangle(0, 0, W, H, 0x000000, 0.52).setDepth(35)
    this.canvasInk = this.add.graphics().setDepth(36)
    this.canvasTip = this.label(W / 2, 22, 'PAUSED · DRAW LAVA PLUMES · RELEASE C', 18).setOrigin(0.5).setDepth(37)
  }
  finishCanvas() {
    if (this.phase !== 'canvas') return
    this.game.canvas.style.filter = this.oldFilter || ''; this.time.timeScale = 1; this.tweens.timeScale = 1
    this.pauseShade?.destroy(); this.canvasTip?.destroy(); this.phase = 'battle'
    if (this.pendingPlumeX !== undefined) this.createPlumes(this.pendingPlumeX)
    this.pendingPlumeX = undefined
    this.stroke = null; this.canvasInk.clear()
  }
  createPlumes(x) {
    this.windReady = this.time.now + 2200
    playElementEffect(this, 'fire', 'draw', x, H - 80, { width: 100, height: 125, depth: 15, lifespan: 1500 })
    if (Math.abs(x - this.ai.x) < 130) this.damageAI(12)
  }
  useBarrel() {
    if (this.phase !== 'battle' || !this.nearBarrel) return
    this.phase = 'prank-popup'
    showBlurredMessage(this, 'AI-PT seems to have pranked you by giving you an object with no reward', {
      onContinue: () => { this.phase = 'battle' },
    })
  }
  updateHud() {
    if (this.hud) this.hud.setText(`POWER ${this.activeAbility.toUpperCase()} · Fire ${this.time.now >= this.fireReady ? 'ready' : 'cooling'} · Canvas ${this.time.now >= this.windReady ? 'ready' : 'cooling'}`)
    updateCombatHud(this)
  }
  damageAI(amount) {
    if (this.phase !== 'battle') return
    this.aiHp = Math.max(0, this.aiHp - amount)
    updateCombatHud(this)
    this.floatText(this.ai.x, this.ai.y - 110, `-${amount}`)
    if (!this.aiHp) this.showDialogue('AI-PT', 'No, I need to cool down fast. This is too overwhelming for my GPU.', () => {
      this.phase = 'escape'
      this.tweens.add({ targets: this.ai.sprite, x: W + 150, alpha: 0, duration: 1200, onComplete: () => {
        if (this.registry.get('story-flow')) this.scene.start('BattleScene3', { autoStartLevel: true })
        else this.exitLevel()
      } })
    })
  }
  floatText() { return null }
  fireAttack(charged) {
    if (this.activeAbility !== 'fire') { performPowerAttack(this, this.activeAbility, charged); return }
    this.fireReady = this.time.now + (charged ? 1100 : 450); this.animate(this.player, 'mc-attack', 350)
    if (charged) {
      playElementEffect(this, 'fire', 'ult', this.ai.x, this.ai.y - 78, { width: 110, height: 185, depth: 15, lifespan: 1900 })
      this.damageAI(28)
    } else {
      const ball = playElementEffect(this, 'fire', 'attack', this.player.x + this.player.face * 28, this.player.y - 70, {
        width: 105, height: 70, depth: 14, flipX: this.player.face < 0, lifespan: 1700,
      })
      this.projectiles.push({ sprite: ball, vx: this.player.face * 580, expires: this.time.now + 1700 })
    }
  }
  respawn() {
    this.damagePlayer(20)
    this.floatText(this.player.x, Math.min(this.player.y - 90, H - 80), 'LAVA DAMAGE · RESPAWN')
    this.player.x = Phaser.Utils.Array.GetRandom(this.platforms).left + 25
    const platform = this.platforms.find(p => this.player.x >= p.left && this.player.x <= p.right) || this.platforms[0]
    this.player.y = platform.y; this.player.vx = 0; this.player.vy = 0
    this.player.sprite.setPosition(this.player.x, this.player.y)
  }
  damagePlayer(amount) {
    if (this.phase !== 'battle' || this.time.now < (this.hurtUntil || 0)) return
    this.hp = Math.max(0, this.hp - amount)
    this.hurtUntil = this.time.now + 850
    updateCombatHud(this)
    if (!this.hp) {
      this.phase = 'failed'
      showBlurredMessage(this, 'AI couldn’t handle so much heat, but neither could you', {
        onRetry: () => this.scene.restart({ ...this.levelData, skipIntroToBattle: true }),
        onQuit: () => this.scene.start('StartScene'),
      })
    }
  }
  integrate(actor, dt) {
    const previousY = actor.y; actor.vy += 1200 * dt; actor.x = Phaser.Math.Clamp(actor.x + actor.vx * dt, 10, W - 10); actor.y += actor.vy * dt; actor.grounded = false
    if (actor.vy >= 0) {
      const ground = this.platforms.filter(p => actor.x > p.left - 10 && actor.x < p.right + 10 && previousY <= p.y + 2 && actor.y >= p.y).sort((a,b) => a.y-b.y)[0]
      if (ground) { actor.y = ground.y; actor.vy = 0; actor.grounded = true }
    }
    actor.sprite.setPosition(actor.x, actor.y).setFlipX(actor.face < 0)
    if (actor === this.player && actor.y > H - 45) this.respawn()
  }
  update(_time, delta) {
    if (this.phase !== 'battle') return
    const now = this.time.now, dt = Math.min(delta / 1000, 0.033), p = this.player, ai = this.ai
    const just = key => Phaser.Input.Keyboard.JustDown(key)
    const move = Number(this.keys.D.isDown || this.keys.RIGHT.isDown) - Number(this.keys.A.isDown || this.keys.LEFT.isDown)
    if (move) p.face = move
    p.vx = now < this.dashUntil ? p.face * 820 : move * 245
    if (just(this.keys.SPACE) && p.grounded) { p.vy = -590; this.animate(p, 'mc-jump', 350) }
    if (just(this.keys.SHIFT) && now >= this.dashReady) this.dashUntil = now + 180, this.dashReady = now + 950
    if (just(this.keys.K) && now >= this.parryReady) this.parryUntil = now + 300, this.parryReady = now + 850
    if (just(this.keys.J) && now >= this.fireReady) { this.attackHold = now; this.comboArmed = this.combatPower === 100 }
    if (this.attackHold && !this.keys.J.isDown) { const charged = useCombatCombo(this, now - this.attackHold >= 700, this.comboArmed); this.attackHold = 0; this.fireAttack(charged) }
    if (now >= p.locked) this.animate(p, p.grounded ? (move ? 'mc-run' : 'mc-idle') : 'mc-jump')
    this.nearBarrel = this.barrels.some(barrel => Math.abs(p.x - barrel.x) < 190)
    this.prompt.setVisible(this.nearBarrel)
    if (this.nearBarrel) {
      const barrel = this.barrels.find(item => Math.abs(p.x - item.x) < 190)
      this.prompt.setPosition(barrel.x, barrel.y - Math.max(45, barrel.sprite.displayHeight / 2 + 20))
    }
    if (now >= ai.stunned) {
      ai.vx = 0
      if (now >= this.nextAI) {
        this.nextAI = now + 2200; ai.sprite.setAlpha(0)
        this.time.delayedCall(430, () => {
          if (this.phase !== 'battle') return
          const platform = Phaser.Utils.Array.GetRandom(this.platforms)
          ai.x = Phaser.Math.Clamp(p.x + (Math.random() < 0.5 ? -110 : 110), platform.left + 10, platform.right - 10)
          ai.y = platform.y; ai.vy = 0; ai.sprite.setPosition(ai.x, ai.y).setAlpha(1)
          this.animate(ai, 'ai-attack', 650)
          this.time.delayedCall(400, () => {
            if (this.phase !== 'battle') return
            if (Math.abs(p.x - ai.x) < 135) {
              if (this.time.now < this.parryUntil || this.time.now < this.dashUntil) { gainCombatPower(this); ai.stunned = this.time.now + 1000 }
              else this.damagePlayer(20)
            } else gainCombatPower(this)
          })
        })
      }
    }
    if (now >= ai.locked) this.animate(ai, 'ai-idle')
    this.integrate(p, dt); this.integrate(ai, dt)
    this.projectiles.forEach(shot => {
      if (!shot.sprite.active) return
      shot.sprite.x += shot.vx * dt
      if (Math.abs(shot.sprite.x - ai.x) < 45 && Math.abs(shot.sprite.y - ai.y + 60) < 75) { shot.sprite.destroy(); this.damageAI(10) }
      else if (now > shot.expires) shot.sprite.destroy()
    })
    this.projectiles = this.projectiles.filter(shot => shot.sprite.active)
    this.updateHud()
  }
  exitLevel() {
    this.game.canvas.style.filter = ''; this.time.timeScale = 1; this.tweens.timeScale = 1
    this.scene.wake('BattleScene2'); this.scene.stop()
  }
}
