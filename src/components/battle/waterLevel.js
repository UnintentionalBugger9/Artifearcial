import { strokeTouchesBox } from './strokeHit.js'
import { animateActor } from './actorSizing.js'
import { hitDamage, remainingHealth } from './combatRules.js'
import { teleportLevelExit, updateLevelExit } from './levelExit.js'
import Phaser from 'phaser'
import { createCombatHud, gainCombatPower, preloadCombatHud, updateCombatHud, useCombatCombo } from './combatHud.js'
import { initAbilityMenu, performPowerAttack, preloadAbilityMenu } from './abilityMenu.js'
import { createElementEffectAnimations, playElementEffect, preloadElementEffects } from './sceneEffects.js'
import { blurDialogueBackdrop, createDialogueContinue, createDialoguePortrait, createDialogueShade, showBlurredMessage } from './dialogueFx.js'
import { getMarkedGroundAreas, mapEditorImage, setActorFeetOrigin } from './groundAreas.js'
import { addSceneMarginBackdrop, fitSceneCamera } from './sceneViewport.js'
import { createPPrompt, showPortalChoice } from './portalChoice.js'

const W = 1100, H = 620
const FONT = 'Bricolage Grotesque, sans-serif'
const SHEETS = [
  ['mc-idle', 'mc/mc idle.png', 256, 5], ['mc-run', 'mc/mc run.png', 256, 3],
  ['mc-jump', 'mc/mc jump.png', 256, 5], ['mc-damage', 'mc/mc damage.png', 256, 5],
  ['mc-parry', 'mc/mc parry.png', 256, 5], ['mc-attack', 'mc/mc attack.png', 256, 5],
  ['mc-absorb', 'mc/mc absorb.png', 256, 5], ['ai-idle', 'villain/villain idle.png', 256, 5],
  ['ai-attack', 'villain/villain attack 1.png', 512, 5], ['ai-absorb', 'villain/villain absorb.png', 256, 5],
]

export default class WaterLevel extends Phaser.Scene {
  constructor() { super('WaterLevel') }
  init(data) { this.levelData = data; this.fromScene4 = Boolean(data?.fromScene4) }
  preload() {
    preloadCombatHud(this)
    preloadAbilityMenu(this)
    preloadElementEffects(this, 'water')
    if (!this.textures.exists('water-bubble')) {
      this.load.spritesheet('water-bubble', '/scenes/water/bubble.png', { frameWidth: 72, frameHeight: 88 })
    }
    if (!this.textures.exists('portrait-mc')) this.load.image('portrait-mc', '/dialogue/mc%20dialogue.png')
    if (!this.textures.exists('portrait-ai')) this.load.image('portrait-ai', '/dialogue/villain%20dialogue.png')
    for (const [key, path, size] of SHEETS) {
      if (!this.textures.exists(key)) this.load.spritesheet(key, `/animations/${encodeURI(path)}`, { frameWidth: size, frameHeight: size })
    }
  }
  create() {
    this.phase = 'intro'; this.view = this.add.container().setDepth(1000); this.shurikenShots = []; this.bubbles = []; this.aiBubbleShots = []
    this.makeAnimations(); createElementEffectAnimations(this, 'water'); this.fitCamera(); this.scale.on('resize', this.fitCamera, this)
    this.keys = this.input.keyboard.addKeys('A,D,LEFT,RIGHT,SPACE,SHIFT,J,K,C,E,P,ENTER,ESC')
    initAbilityMenu(this, 3, 'water')
    this.input.keyboard.on('keydown-ENTER', event => { if (!event.repeat) this.advanceDialogue() })
    this.input.keyboard.on('keydown-ESC', () => { if (this.phase === 'power-canvas') this.cancelPowerCanvas(); else this.exitLevel() })
    this.input.keyboard.on('keydown-E', () => this.tryAbsorb())
    this.input.keyboard.on('keydown-P', () => this.useBoxPortal())
    this.input.on('pointerdown', this.pointerDown, this)
    this.input.on('pointermove', this.pointerMove, this)
    this.input.on('pointerup', this.pointerUp, this)
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fitCamera, this)
      this.game.canvas.style.filter = ''
    })
    if (this.levelData?.skipIntroToBattle || this.fromScene4) this.beginBattle()
    else this.showDialogue('AI-PT', 'You can’t do this to me. I will go back to my original temperature once I absorb this water.', () =>
      showBlurredMessage(this, 'Absorb more water than AI-PT and prevent it from cooling', { onContinue: () => this.beginBattle() }))
  }
  fitCamera() {
    fitSceneCamera(this, W, H, '#142b38')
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
      const frameRate = key === 'mc-absorb' ? 12 : key.includes('absorb') ? 5 : 15
      this.anims.create({ key, frames: frames.length ? frames : [{ key, frame: 0 }], frameRate, repeat: key.includes('idle') || key.includes('run') || key.includes('absorb') ? -1 : 0 })
    }
    if (!this.anims.exists('water-bubble-loop')) {
      this.anims.create({ key: 'water-bubble-loop', frames: this.anims.generateFrameNumbers('water-bubble', { start: 0, end: 15 }), frameRate: 13, repeat: -1 })
    }
  }
  label(x, y, text, size = 20, color = '#ffffff') {
    return this.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color, lineSpacing: 5, wordWrap: { width: 760 } })
  }
  button(x, y, text, callback) {
    return this.add.text(x, y, text, { fontFamily: FONT, fontSize: '16px', color: '#fff', backgroundColor: '#173d52', padding: 10 })
      .setInteractive({ useHandCursor: true }).on('pointerdown', (_p, _x, _y, event) => { event.stopPropagation(); callback() })
  }
  clearView() { this.view.removeAll(true) }
  drawPlacedScene() {
    const data = this.levelData
    addSceneMarginBackdrop(this, data, W, H, this.view)
    data.snapshot.forEach((item, index) => {
      if (!this.textures.exists(item.texture)) return
      const transform = mapEditorImage(item, data, W, H)
      const image = blurDialogueBackdrop(this.add.image(transform.x, transform.y, item.texture)
        .setScale(transform.scaleX, transform.scaleY).setDepth(index))
      if (item.crop) image.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
      this.view.add(image)
    })
  }
  showDialogue(speaker, message, next) {
    this.clearView(); this.phase = 'dialogue'; this.nextDialogue = next; this.drawPlacedScene()
    const shade = createDialogueShade(this, W, H)
    const portrait = createDialoguePortrait(this, speaker === 'Antonio' ? 'portrait-mc' : 'portrait-ai', H)
    const name = this.label(270, H - 166, speaker, 21).setShadow(0, 2, '#000000', 5).setDepth(52)
    const text = this.label(270, H - 119, message, 18).setWordWrapWidth(770).setShadow(0, 2, '#000000', 5).setDepth(52)
    const enter = createDialogueContinue(this, 925, H - 53, () => this.advanceDialogue())
    this.view.add([shade, portrait, name, text, enter])
  }
  advanceDialogue() { if (this.phase === 'dialogue') { const next = this.nextDialogue; this.nextDialogue = null; next?.() } }

  beginBattle() {
    this.clearView(); this.phase = 'battle'; this.playerWater = 0; this.aiWater = 0; this.playerHp = 100; this.aiHp = 100
    this.attackReady = 0; this.dashReady = 0; this.parryUntil = 0
    this.aiNextAttackAt = this.time.now + 1000; this.waterReady = 0; this.projectileReady = 0
    this.playerChannel = null; this.aiChannel = null; this.aiBusy = false; this.aiAttackToken = 0
    this.playerSlowUntil = 0; this.aiSlowUntil = 0; this.aiBubbleShots = []; this.aiHitReady = 0
    this.waterLayers = []; this.waterTiles = []; this.tub = null; this.leaf = null; this.leaves = []; this.lbox = null; this.lboxes = []; this.boxDropped = false; this.boxLanded = false
    this.platforms = getMarkedGroundAreas(this.levelData, W, H, true).sort((a, b) => a.left - b.left)
    const data = this.levelData
    addSceneMarginBackdrop(this, data, W, H)
    data.snapshot.forEach((item, index) => {
      if (!this.textures.exists(item.texture)) return
      const name = String(item.assetName || decodeURI(item.name).split('/').at(-1)).toLowerCase()
      const transform = mapEditorImage(item, data, W, H)
      const image = this.add.image(transform.x, transform.y, item.texture)
        .setScale(transform.scaleX, transform.scaleY).setDepth(index === 0 ? 0 : 3)
      if (item.crop) image.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
      image.placedCrop = item.crop
      if (/^tub(?:\.|$)/.test(name)) this.tub = image
      if (/^leaf(?:[\s_.-]|$)/.test(name)) { this.leaves.push(image); if (!this.leaf || image.x < this.leaf.x) this.leaf = image }
      if (/^lbox(?:[\s_.-]|$)/.test(name)) { this.lboxes.push(image); if (!this.lbox || image.x < this.lbox.x) this.lbox = image }
      if (/tile08|tile19|tile45/.test(name)) this.addWaterTile(image)
    })
    this.finishWaterLayers()
    if (!this.platforms.length || !this.tub || !this.waterLayers.length) {
      this.phase = 'setup-error'
      const missing = !this.platforms.length ? 'mark the playable ground' : !this.tub ? 'place the tub' : 'place at least two rows of water tiles inside the tub'
      this.add.text(W / 2, H / 2, `Please ${missing} in the Scene 3 editor, then click DONE.`, {
        fontFamily: FONT, fontSize: '22px', color: '#fff', backgroundColor: '#173d52', padding: 16,
      }).setOrigin(0.5)
      return
    }
    this.totalWater = this.waterLayers.length
    this.targetWater = Math.floor(this.totalWater / 2) + 1
    const leftPlatform = this.platforms[0]
    this.player = this.actor(leftPlatform.left + 36, leftPlatform.y, 'mc-idle', leftPlatform)
    const homePlatform = this.platforms.reduce((best, platform) =>
      Math.abs(platform.y - this.tub.y) < Math.abs(best.y - this.tub.y) ? platform : best,
      this.platforms[0])
    const homeInset = Math.min(24, (homePlatform.right - homePlatform.left) / 3)
    const homeX = Phaser.Math.Clamp(this.tub.x + 96, homePlatform.left + homeInset, homePlatform.right - homeInset)
    this.ai = this.actor(homeX, homePlatform.y, 'ai-idle', homePlatform)
    this.ai.homePlatform = homePlatform; this.ai.homeX = homeX
    // The idle sheet faces right, so face the tub from the AI's home position.
    this.ai.face = this.tub.x < this.ai.x ? -1 : 1
    this.ai.sprite.setPosition(this.ai.x, this.ai.y).setFlipX(this.ai.face < 0)
    this.animate(this.ai, 'ai-idle')
    createCombatHud(this)
    this.absorbPrompt = this.label(0, 0, 'Press E to absorb', 17).setOrigin(0.5).setPadding(9).setDepth(24).setVisible(false)
    this.boxPrompt = createPPrompt(this, () => this.useBoxPortal())
    this.canvasInk = this.add.graphics().setDepth(30)
    this.updateHud()
    this.time.delayedCall(2000, () => {
      if (this.phase === 'battle' && !this.isSlowed(this.ai) && !this.isSlowed(this.player)) this.startAiBubbleAttack()
    })
  }
  actor(x, y, animation, platform) {
    x = Phaser.Math.Clamp(x, platform.left + 12, platform.right - 12)
    const sprite = setActorFeetOrigin(this.add.sprite(x, y, animation), animation).setDepth(10).setDisplaySize(145, 145).play(animation)
    const groundOffset = animation.startsWith('ai-') ? 2 : 0
    y += groundOffset
    sprite.setPosition(x, y)
    return { sprite, x, y, vx: 0, vy: 0, face: 1, grounded: true, locked: 0, stunUntil: 0, platform, groundOffset }
  }
  addWaterTile(image) {
    if (!this.waterTiles) this.waterTiles = []
    this.waterTiles.push(image)
  }
  finishWaterLayers() {
    if (!this.tub) {
      this.waterLayers = []
      return
    }
    // Only tiles whose centers fall inside the placed tub can be consumed.
    const bounds = this.tub.getBounds()
    const inside = {
      left: bounds.left + bounds.width * 0.1,
      right: bounds.right - bounds.width * 0.1,
      top: bounds.top + bounds.height * 0.3,
      bottom: bounds.bottom - bounds.height * 0.15,
    }
    const tiles = (this.waterTiles || []).filter(image =>
      image.x >= inside.left && image.x <= inside.right && image.y >= inside.top && image.y <= inside.bottom,
    ).sort((a, b) => a.y - b.y)
    this.waterLayers = []
    for (const image of tiles) {
      let layer = this.waterLayers.find(item => Math.abs(item.y - image.y) <= 12)
      if (!layer) {
        layer = { y: image.y, images: [], consumed: false }
        this.waterLayers.push(layer)
      }
      layer.images.push(image)
    }
    this.waterLayers.sort((a, b) => a.y - b.y)
    // Leave the lowest row visible as the tub's water floor.
    const bottomLayer = this.waterLayers.pop()
    this.retainedWater = bottomLayer?.images || []
  }
  animate(actor, key, duration = 0) { animateActor(this, actor, key, duration, 145) }
  updateHud() { updateCombatHud(this) }
  nearTub(actor = this.player) {
    return Boolean(actor && this.tub && Phaser.Math.Distance.Between(actor.x, actor.y, this.tub.x, this.tub.y) < 190)
  }
  isSlowed(actor) { return Boolean(actor && this.time.now < actor.slowUntil) }
  canAbsorb(actor, opponent) { return Boolean(actor && opponent && !this.isSlowed(actor) && this.isSlowed(opponent)) }
  absorbDuration(who) { return 5000 * ((who === 'player' ? this.playerWater : this.aiWater) + 1) }
  tryAbsorb() {
    if (this.phase !== 'battle' || !this.nearTub(this.player)) return
    if (!this.canAbsorb(this.player, this.ai)) {
      this.floatText(this.player.x, this.player.y - 105, this.isSlowed(this.player) ? 'YOU ARE SLOWED' : 'SLOW AI-PT FIRST', '#a8f2ff')
      return
    }
    this.playerChannel ||= { progress: 0 }
    this.animate(this.player, 'mc-absorb')
    this.floatText(this.tub.x, this.tub.y - 100, 'ABSORBING WATER', '#a8f2ff')
    this.updateHud()
  }
  consumeLayer(who) {
    const actor = who === 'player' ? this.player : this.ai
    const opponent = who === 'player' ? this.ai : this.player
    if (!this.canAbsorb(actor, opponent)) return false
    const layer = this.waterLayers.filter(item => !item.consumed).sort((a, b) => a.y - b.y)[0]
    if (!layer) return false
    layer.consumed = true
    this.tweens.add({
      targets: layer.images, alpha: 0, y: '+=24', duration: 420,
      onComplete: () => layer.images.forEach(image => image.setVisible(false)),
    })
    if (who === 'player') this.playerWater++
    else this.aiWater++
    this.floatText(this.tub.x, this.tub.y - 100, who === 'player' ? 'WATER ABSORBED' : 'AI-PT COOLS DOWN', '#a8f2ff')
    this.updateHud()
    if (who === 'player' && this.playerWater >= this.targetWater) this.winLevel()
    else if (who === 'ai' && this.aiWater >= this.targetWater) this.failLevel()
    else if (!this.waterLayers.some(item => !item.consumed)) {
      if (this.playerWater > this.aiWater) this.winLevel()
      else this.failLevel()
    }
    return true
  }
  updateAbsorption(delta) {
    const elapsed = Math.min(delta, 40)
    for (const who of ['player', 'ai']) {
      const actor = who === 'player' ? this.player : this.ai
      const opponent = who === 'player' ? this.ai : this.player
      const channel = this[`${who}Channel`]
      if (!actor || !channel) continue
      if (!this.nearTub(actor) || !this.canAbsorb(actor, opponent)) {
        this[`${who}Channel`] = null
        continue
      }
      channel.progress += elapsed
      if (actor.sprite.anims.currentAnim?.key !== (who === 'player' ? 'mc-absorb' : 'ai-absorb')) this.animate(actor, who === 'player' ? 'mc-absorb' : 'ai-absorb')
      if (channel.progress >= this.absorbDuration(who)) {
        this[`${who}Channel`] = null
        this.consumeLayer(who)
      }
    }
  }
  floatText() { return null }
  pointerPoint(pointer) { return this.cameras.main.getWorldPoint(pointer.x, pointer.y) }
  pointerDown(pointer) { if (this.phase === 'canvas' && this.keys.C.isDown) this.stroke = [this.pointerPoint(pointer)] }
  pointerMove(pointer) {
    if (!pointer.isDown || !this.stroke || this.phase !== 'canvas') return
    const p = this.pointerPoint(pointer), last = this.stroke.at(-1)
    this.canvasInk.lineStyle(3, 0xb6f6ff, 0.95).lineBetween(last.x, last.y, p.x, p.y); this.stroke.push(p)
  }
  pointerUp() { if (this.phase === 'canvas' && this.stroke?.length > 1) this.pendingBubble = this.stroke.at(-1); this.stroke = null }
  startCanvas() {
    if (this.phase !== 'battle' || this.time.now < this.waterReady) return
    this.phase = 'canvas'; this.pendingBubble = null; this.time.timeScale = 0; this.tweens.timeScale = 0
    this.oldFilter = this.game.canvas.style.filter; this.game.canvas.style.filter = 'grayscale(1)'
    this.pauseShade = this.add.rectangle(0, 0, W, H, 0x000000, 0.52).setDepth(32)
    this.canvasInk = this.add.graphics().setDepth(33)
  }
  finishCanvas() {
    if (this.phase !== 'canvas') return
    this.game.canvas.style.filter = ''; this.time.timeScale = 1; this.tweens.timeScale = 1
    this.pauseShade?.destroy(); this.phase = 'battle'
    if (this.pendingBubble) this.createBubble(this.pendingBubble.x, this.pendingBubble.y)
    this.pendingBubble = null; this.stroke = null; this.canvasInk.clear()
  }
  createBubble(x, y) {
    this.waterReady = this.time.now + 900
    playElementEffect(this, 'water', 'draw', x, y, { width: 80, height: 80, depth: 16, lifespan: 900 })
    const circle = this.add.circle(x, y, 42, 0x69dff4, 0.2).setStrokeStyle(4, 0x9df5ff, 0.95).setDepth(15)
    const bubble = { circle, x, y, start: this.time.now, broken: false }
    this.bubbles.push(bubble)
    if (Phaser.Math.Distance.Between(x, y, this.ai.x, this.ai.y - 70) < 145) {
      bubble.onAi = true
      this.damageAI(0, 2000)
      this.floatText(x, y, 'AI-PT TRAPPED', '#a8f2ff')
    }
    this.time.delayedCall(1800, () => {
      if (circle.active) circle.destroy()
      this.bubbles = this.bubbles.filter(item => item !== bubble)
    })
  }
  applySlow(actor, duration = 2000) {
    actor.slowUntil = Math.max(actor.slowUntil || 0, this.time.now + duration)
    if (actor === this.ai) actor.wasSlowed = true
    if (actor === this.player) {
      actor.wasSlowed = true
      this.animate(actor, 'mc-damage', 450)
    }
    if (!actor.slowVisual?.active) {
      actor.slowVisual = this.add.sprite(actor.x, actor.y - 64, 'water-bubble')
        .setDisplaySize(78, 96).setAlpha(0.78).setDepth(14).play('water-bubble-loop')
    }
  }
  updateSlowVisual(actor) {
    if (this.isSlowed(actor)) actor.slowVisual?.setPosition(actor.x, actor.y - 70)
    else if (actor.slowVisual?.active) { actor.slowVisual.destroy(); actor.slowVisual = null }
  }
  startAiBubbleAttack() {
    if (this.aiBusy || this.isSlowed(this.ai) || this.isSlowed(this.player)) return
    this.aiBusy = true
    this.aiNextAttackAt = this.time.now + 1500
    const token = ++this.aiAttackToken
    this.ai.sprite.setAlpha(0)
    this.time.delayedCall(240, () => {
      if (this.phase !== 'battle' || token !== this.aiAttackToken || this.isSlowed(this.ai)) return
      const platform = this.player.platform || this.ai.homePlatform
      const inset = Math.min(28, (platform.right - platform.left) / 3)
      const facing = this.player.face || 1
      let x = Phaser.Math.Clamp(this.player.x - facing * 122, platform.left + inset, platform.right - inset)
      if (Math.abs(x - this.player.x) < 72) x = Phaser.Math.Clamp(this.player.x + facing * 122, platform.left + inset, platform.right - inset)
      this.ai.x = x; this.ai.y = platform.y + this.ai.groundOffset; this.ai.vx = 0; this.ai.vy = 0; this.ai.platform = platform
      this.ai.face = this.player.x >= this.ai.x ? 1 : -1
      this.ai.hunting = true
      this.ai.sprite.setPosition(this.ai.x, this.ai.y).setFlipX(this.ai.face < 0).setAlpha(1)
      this.animate(this.ai, 'ai-idle')
      this.time.delayedCall(1000, () => {
        if (this.phase !== 'battle' || token !== this.aiAttackToken || this.isSlowed(this.ai)) return
        if (this.isSlowed(this.player)) { this.returnAiToHome(token); return }
        this.animate(this.ai, 'ai-attack', 650)
        this.floatText(this.ai.x, this.ai.y - 125, 'WATER BUBBLE', '#a8f2ff')
        this.time.delayedCall(300, () => {
          if (this.phase !== 'battle' || token !== this.aiAttackToken || this.isSlowed(this.ai)) return
          const sprite = this.add.sprite(this.ai.x + this.ai.face * 38, this.ai.y - 86, 'water-bubble')
            .setDisplaySize(58, 71).setDepth(18).play('water-bubble-loop')
          const targetX = this.player.x, targetY = this.player.y - 72, travel = 0.72
          this.aiBubbleShots.push({
            sprite, vx: (targetX - sprite.x) / travel, vy: (targetY - sprite.y) / travel,
            expires: this.time.now + 1400, token,
          })
        })
      })
    })
  }
  returnAiToHome(token) {
    if (token !== this.aiAttackToken || this.phase !== 'battle') return
    this.ai.sprite.setAlpha(0)
    this.time.delayedCall(180, () => {
      if (token !== this.aiAttackToken || this.phase !== 'battle') return
      const platform = this.ai.homePlatform || this.platforms.at(-1)
      this.ai.x = Phaser.Math.Clamp(this.ai.homeX, platform.left + 10, platform.right - 10)
      this.ai.y = platform.y + this.ai.groundOffset; this.ai.vx = 0; this.ai.vy = 0; this.ai.platform = platform
      this.ai.hunting = false
      this.ai.face = this.tub && this.tub.x < this.ai.x ? -1 : 1
      this.ai.sprite.setPosition(this.ai.x, this.ai.y).setFlipX(this.ai.face < 0).setAlpha(1)
      this.animate(this.ai, 'ai-idle')
      this.aiBusy = false
    })
  }
  waterAttack(tsunami) {
    if (this.activeAbility !== 'water') {
      if (this.activeAbility === 'wind' && this.tryWindLeaf()) return
      performPowerAttack(this, this.activeAbility, tsunami)
      return
    }
    this.attackReady = this.time.now + (tsunami ? 1150 : 450); this.animate(this.player, 'mc-attack', 330)
    if (tsunami) {
      const wave = playElementEffect(this, 'water', 'ult', this.player.x + this.player.face * 120, this.player.y - 45, {
        width: 215, height: 125, depth: 16, flipX: this.player.face > 0, lifespan: 1300,
      })
      this.tweens.add({ targets: wave, x: this.player.x + this.player.face * 500, alpha: 0, duration: 900, onComplete: () => wave?.destroy() })
      if (Math.abs(this.ai.x - this.player.x) < 490) { this.damageAI(16, 2000) }
    } else {
      const shot = playElementEffect(this, 'water', 'attack', this.player.x + this.player.face * 24, this.player.y - 80, {
        width: 105, height: 79, depth: 14, flipX: this.player.face > 0, lifespan: 1600,
      })
      this.shurikenShots.push({ sprite: shot, vx: this.player.face * 570, expires: this.time.now + 1600 })
    }
  }
  placedBounds(image) {
    const crop = image.placedCrop
    if (crop && Number.isFinite(crop.x) && Number.isFinite(crop.y) && Number.isFinite(crop.width) && Number.isFinite(crop.height) && image.scaleX && image.scaleY) {
      const left = image.x - image.displayWidth / 2 + crop.x * image.scaleX
      const top = image.y - image.displayHeight / 2 + crop.y * image.scaleY
      return { left, top, right: left + crop.width * image.scaleX, bottom: top + crop.height * image.scaleY }
    }
    const halfW = (image.displayWidth || 40) / 2, halfH = (image.displayHeight || 40) / 2
    return { left: image.x - halfW, top: image.y - halfH, right: image.x + halfW, bottom: image.y + halfH }
  }
  tryWindLeaf(stroke) {
    if (!this.leaf || !this.lbox || this.boxDropped || this.fromScene4 || (this.phase !== 'battle' && this.phase !== 'exit-walk')) return false
    const leaves = (this.leaves?.length ? this.leaves : [this.leaf]).slice().sort((a, b) => a.x - b.x)
    let hit = null
    if (stroke) {
      hit = leaves.find(leaf => {
        const b = this.placedBounds(leaf)
        return strokeTouchesBox(stroke, b.left - 60, b.top - 60, b.right + 60, b.bottom + 60)
      })
    } else {
      hit = leaves.find(leaf => {
        const dx = leaf.x - this.player.x
        return dx * this.player.face >= -40 && dx * this.player.face <= 520 && Math.abs(leaf.y - (this.player.y - 75)) <= 450
      })
    }
    if (!hit) return false
    this.leaf = hit
    if (this.lboxes?.length > 1) {
      this.lbox = this.lboxes.reduce((best, box) =>
        Math.hypot(box.x - hit.x, box.y - hit.y) < Math.hypot(best.x - hit.x, best.y - hit.y) ? box : best)
    }
    this.boxDropped = true
    this.attackReady = this.time.now + 500
    this.animate(this.player, 'mc-attack', 350)
    playElementEffect(this, 'wind', 'draw', this.leaf.x, this.leaf.y, { lifespan: 700 })
    this.leaf.setAlpha(0.4)
    const box = this.placedBounds(this.lbox)
    const center = (box.left + box.right) / 2
    const below = this.platforms.filter(floor => floor.active !== false && floor.y > box.bottom + 2 && center >= floor.left - 24 && center <= floor.right + 24)
      .sort((a, b) => a.y - b.y)[0]
      || this.platforms.filter(floor => floor.active !== false && floor.y > box.bottom + 2).sort((a, b) => a.y - b.y)[0]
    const floorY = below?.y ?? Math.max(box.bottom + 60, H - 45)
    this.lbox.setDepth(14)
    this.tweens.add({
      targets: this.lbox, y: this.lbox.y + floorY - box.bottom, duration: 700, ease: 'Quad.easeIn',
      onComplete: () => { this.boxLanded = true; this.useBoxPortal(true) },
    })
    return true
  }
  useBoxPortal(fromCanvas = false) {
    if ((this.phase !== 'battle' && this.phase !== 'exit-walk') || !this.boxLanded || !this.lbox || !this.player || this.fromScene4) return
    if (!fromCanvas && Phaser.Math.Distance.Between(this.player.x, this.player.y - 65, this.lbox.x, this.lbox.y) > 120) return
    showPortalChoice(this, 'Enter portal?', '', () => {
      this.registry.set('lightning-sacrifice', false)
      this.registry.set('scene3-return-data', this.levelData)
      this.scene.stop('BattleScene3')
      this.scene.start('BattleScene4', { autoStartLevel: true })
    })
  }
  enterNextScene() {
    if (this.phase !== 'battle') return
    this.phase = 'transition'
    const next = this.registry.get('lightning-sacrifice') ? 'BattleScene6' : 'BattleScene5'
    this.scene.stop('BattleScene3')
    this.scene.start(next, { autoStartLevel: true })
  }
  damageAI(amount, duration = 2000, sourcePower) {
    if (this.phase !== 'battle') return
    this.aiHp = remainingHealth(this.aiHp, hitDamage(this, 'ai', amount, sourcePower))
    updateCombatHud(this)
    if (!this.aiHp) { this.winLevel(); return }
    this.aiAttackToken++
    this.aiBusy = false
    this.ai.sprite.setAlpha(1)
    this.ai.hunting = false
    this.ai.vx = 0
    this.applySlow(this.ai, duration)
    this.hitTeleport?.remove(false)
    this.hitTeleport = this.time.delayedCall(duration, () => {
      if (this.phase !== 'battle' || Number.isFinite(this.ai.windFallFrom)) return
      const platform = this.player.platform || this.ai.homePlatform
      this.ai.x = Phaser.Math.Clamp(this.player.x - (this.player.face || 1) * 112, platform.left + 10, platform.right - 10)
      this.ai.y = platform.y + this.ai.groundOffset; this.ai.vx = 0; this.ai.vy = 0; this.ai.platform = platform
      this.ai.face = this.player.x >= this.ai.x ? 1 : -1
      this.ai.sprite.setPosition(this.ai.x, this.ai.y).setFlipX(this.ai.face < 0).setAlpha(1)
    })
    this.aiBubbleShots.forEach(shot => shot.sprite.destroy()); this.aiBubbleShots = []
    this.floatText(this.ai.x, this.ai.y - 100, 'AI-PT SLOWED', '#b7f8ff')
  }
  damagePlayer(amount) {
    if (this.phase !== 'battle' || this.time.now < (this.playerHurtUntil || 0)) return
    this.playerHp = remainingHealth(this.playerHp, hitDamage(this, 'player', amount))
    this.playerHurtUntil = this.time.now + 750
    updateCombatHud(this)
    if (!this.playerHp) this.failLevel()
  }
  clearWaterEffects() {
    this.hitTeleport?.remove(false); this.hitTeleport = null
    this.aiAttackToken++; this.aiBusy = false
    this.playerChannel = null; this.aiChannel = null
    for (const actor of [this.player, this.ai]) {
      actor.slowVisual?.destroy(); actor.slowVisual = null; actor.slowUntil = 0; actor.wasSlowed = false
    }
    for (const shot of [...this.aiBubbleShots, ...this.shurikenShots]) shot.sprite.destroy()
    for (const bubble of this.bubbles) bubble.circle.destroy()
    for (const object of [...(this.children?.list || [])]) if (/^(?:water-bubble|scene-fx-water-draw)$/.test(object.texture?.key || '')) object.destroy()
    this.aiBubbleShots = []; this.shurikenShots = []; this.bubbles = []
  }
  winLevel() {
    if (this.phase !== 'battle') return
    this.phase = 'ending'
    this.clearWaterEffects()
    this.showDialogue('AI-PT', 'Come on, kid. What do they feed you on Earth?', () => {
      teleportLevelExit(this, 'BattleScene5')
    })
  }
  failLevel() {
    if (this.phase !== 'battle') return
    this.phase = 'failed'
    showBlurredMessage(this, 'For a moment there AI was cooler than you. Let that sink in', {
      onRetry: () => this.scene.restart({ ...this.levelData, skipIntroToBattle: true }),
      onQuit: () => this.scene.start('StartScene'),
    })
  }
  update(_time, delta) {
    if (updateLevelExit(this, delta)) return
    if (this.phase !== 'battle') return
    const now = this.time.now, dt = Math.min(delta / 1000, 0.033), p = this.player, ai = this.ai
    const just = key => Phaser.Input.Keyboard.JustDown(key)
    const move = Number(this.keys.D.isDown || this.keys.RIGHT.isDown) - Number(this.keys.A.isDown || this.keys.LEFT.isDown)
    if (move) { p.face = move; this.playerChannel = null }
    p.vx = this.isSlowed(p) ? move * 90 : move * 245
    if (just(this.keys.SPACE) && p.grounded) { this.playerChannel = null; p.vy = -570; this.animate(p, 'mc-jump', 350) }
    if (just(this.keys.SHIFT) && now >= this.dashReady) {
      this.dashReady = now + 900
      p.vx = p.face * (this.isSlowed(p) ? 360 : 760)
    }
    if (just(this.keys.K) && now >= this.parryUntil - 400) { this.parryUntil = now + 350; this.animate(p, 'mc-parry', 350) }
    if (just(this.keys.J) && now >= this.attackReady) { this.attackHold = now; this.comboArmed = this.combatPower === 100 }
    if (this.attackHold && !this.keys.J.isDown) {
      const charged = useCombatCombo(this, now - this.attackHold >= 700, this.comboArmed)
      this.attackHold = 0
      this.waterAttack(charged)
    }
    if (now >= p.locked && !this.playerChannel) this.animate(p, p.grounded ? (move ? 'mc-run' : 'mc-idle') : 'mc-jump')

    if (ai.wasSlowed && !this.isSlowed(ai)) {
      ai.wasSlowed = false
      this.aiNextAttackAt = now + 1000
    }
    if (p.wasSlowed && !this.isSlowed(p)) {
      p.wasSlowed = false
      this.aiNextAttackAt = now + 1000
    }

    if (!this.aiBusy && !this.isSlowed(ai) && !this.isSlowed(p) && ai.grounded && !Number.isFinite(ai.windFallFrom) && now >= this.aiNextAttackAt) {
      this.startAiBubbleAttack()
    }

    if (!this.aiBusy && !this.isSlowed(ai)) {
      if (ai.hunting) {
        ai.vx = 0
        ai.face = p.x >= ai.x ? 1 : -1
      } else if (this.nearTub(ai)) {
        ai.vx = 0
        ai.face = this.tub.x < ai.x ? -1 : 1
        if (this.isSlowed(p)) {
          this.aiChannel ||= { progress: 0 }
          if (now >= ai.locked) this.animate(ai, 'ai-absorb')
        } else if (now >= ai.locked && ai.sprite.anims.currentAnim?.key !== 'ai-idle') this.animate(ai, 'ai-idle')
      } else {
        ai.vx = 0
        if (ai.grounded) { this.aiBusy = true; this.returnAiToHome(++this.aiAttackToken) }
      }
    } else ai.vx = 0

    this.updateAbsorption(delta)
    this.updateSlowVisual(p)
    this.updateSlowVisual(ai)
    this.integrate(p, dt)
    this.integrate(ai, dt)

    for (const shot of this.shurikenShots) {
      if (!shot.sprite.active) continue
      shot.sprite.x += shot.vx * dt
      if (Math.abs(shot.sprite.x - ai.x) < 40 && Math.abs(shot.sprite.y - ai.y + 70) < 75) {
        shot.sprite.destroy()
        if (!this.isSlowed(ai) && now >= this.aiHitReady) {
          this.aiHitReady = now + 850
          this.damageAI(9, 2000, 'water')
        }
      } else if (now > shot.expires) shot.sprite.destroy()
    }
    this.shurikenShots = this.shurikenShots.filter(shot => shot.sprite.active)

    for (const shot of this.aiBubbleShots) {
      if (!shot.sprite.active) continue
      shot.sprite.x += shot.vx * dt; shot.sprite.y += shot.vy * dt
      if (Phaser.Math.Distance.Between(shot.sprite.x, shot.sprite.y, p.x, p.y - 72) < 48) {
        shot.sprite.destroy()
        if (now < this.parryUntil) { gainCombatPower(this); this.damageAI(10); this.floatText(p.x, p.y - 115, 'PARRY', '#a8f2ff') }
        else {
          this.damagePlayer(20)
          this.applySlow(p, 2000)
          this.floatText(p.x, p.y - 115, 'BUBBLE TRAP  ·  SLOWED', '#a8f2ff')
        }
        this.returnAiToHome(shot.token)
      } else if (now > shot.expires) {
        shot.sprite.destroy()
        gainCombatPower(this)
        if (shot.token === this.aiAttackToken && this.aiBusy) {
          this.aiBusy = false
          this.aiNextAttackAt = now + 1000
        }
      }
    }
    this.aiBubbleShots = this.aiBubbleShots.filter(shot => shot.sprite.active)

    this.absorbPrompt.setVisible(this.nearTub(p))
    this.absorbPrompt.setPosition(this.tub.x, this.tub.y - this.tub.displayHeight / 2 - 24)
    const nearBox = !this.fromScene4 && this.boxLanded && this.lbox && Phaser.Math.Distance.Between(p.x, p.y - 65, this.lbox.x, this.lbox.y) < 120
    this.boxPrompt.setVisible(Boolean(nearBox))
    if (nearBox) this.boxPrompt.setPosition(this.lbox.x, this.lbox.y - this.lbox.displayHeight / 2 - 28)
    if (this.fromScene4 && move > 0 && p.x >= W - 35) this.enterNextScene()
    this.updateHud()
  } integrate(actor, dt) {
    const previousY = actor.y
    if (actor === this.ai && Number.isFinite(actor.windFallFrom)) {
      actor.windPeakY = Math.min(actor.windPeakY ?? actor.windFallFrom, actor.y)
    }
    if (actor === this.ai) {
      // Villain teleports — no horizontal velocity movement
      actor.vy += 1200 * dt; actor.y += actor.vy * dt
    } else {
      actor.vy += 1200 * dt; actor.x = Phaser.Math.Clamp(actor.x + actor.vx * dt, 20, W - 20); actor.y += actor.vy * dt
    }
    const markedLanding = this.platforms?.filter(platform => {
      const groundY = platform.y + (actor.groundOffset || 0)
      return platform.active && actor.vy >= 0 && previousY <= groundY + 2 && actor.y >= groundY &&
        actor.x + 14 > platform.left && actor.x - 14 < platform.right
    }).sort((a, b) => a.y - b.y)[0]
    if (markedLanding) {
      actor.y = markedLanding.y + (actor.groundOffset || 0); actor.vy = 0; actor.grounded = true; actor.platform = markedLanding
    } else {
      actor.grounded = false
      if (actor.y > previousY + 1) actor.platform = null
    }
    const fellOut = actor.y > H + 100
    const fallOrigin = Number.isFinite(actor.windFallFrom) ? Math.min(actor.windFallFrom, actor.windPeakY ?? actor.windFallFrom) : Infinity
    const windFall = actor === this.ai && Number.isFinite(actor.windFallFrom) && (fellOut || (actor.grounded && actor.y > fallOrigin + 40))
    if (actor === this.ai && actor.grounded && Number.isFinite(actor.windFallFrom) && actor.vy === 0) {
      actor.windFallFrom = null; actor.windPeakY = null
    }
    if (this.platforms?.length && fellOut) {
      const safe = actor === this.player ? this.platforms[0] : (actor.homePlatform || this.platforms.at(-1))
      actor.x = actor === this.player
        ? Phaser.Math.Clamp(safe.left + 36, safe.left + 18, safe.right - 18)
        : Phaser.Math.Clamp(actor.homeX, safe.left + 18, safe.right - 18)
      actor.y = safe.y + (actor.groundOffset || 0); actor.vx = 0; actor.vy = 0; actor.grounded = true
      actor.platform = safe
    }
    actor.sprite.setPosition(actor.x, actor.y).setFlipX(actor.face < 0)
    if (windFall && this.phase === 'battle') {
      actor.windFallFrom = null; actor.windPeakY = null
      this.damageAI(1, 2000, 'wind')
    }
  }
  exitLevel() {
    this.game.canvas.style.filter = ''; this.time.timeScale = 1; this.tweens.timeScale = 1
    this.scene.wake('BattleScene3'); this.scene.stop()
  }
}
