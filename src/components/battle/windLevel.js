import Phaser from 'phaser'
import { createCombatHud, gainCombatPower, preloadCombatHud, updateCombatHud, useCombatCombo } from './combatHud.js'
import { initAbilityMenu, preloadAbilityMenu } from './abilityMenu.js'
import { createElementEffectAnimations, playElementEffect, preloadElementEffects } from './sceneEffects.js'
import { blurDialogueBackdrop, createDialogueContinue, createDialoguePortrait, createDialogueShade, showBlurredMessage } from './dialogueFx.js'
import { getMarkedGroundAreas, setActorFeetOrigin } from './groundAreas.js'

const W = 1100, H = 620
const FONT = 'Bricolage Grotesque, sans-serif'
const SHEETS = [
  ['mc-idle', 'mc/mc idle.png', 256, 5], ['mc-run', 'mc/mc run.png', 256, 3],
  ['mc-jump', 'mc/mc jump.png', 256, 5], ['mc-attack', 'mc/mc attack.png', 256, 5],
  ['mc-parry', 'mc/mc parry.png', 256, 5], ['mc-damage', 'mc/mc damage.png', 256, 5],
  ['ai-idle', 'villain/villain idle.png', 256, 5], ['ai-attack', 'villain/villain attack 1.png', 512, 5],
]

export default class WindLevel extends Phaser.Scene {
  constructor() { super('WindLevel') }
  init(data) { this.levelData = data }
  preload() {
    preloadCombatHud(this)
    preloadAbilityMenu(this)
    preloadElementEffects(this, 'wind')
    this.load.image('wind-reference', '/scenes/scene1/wind%20image.jpg')
    this.load.image('portrait-mc', '/dialogue/mc%20dialogue.png')
    this.load.image('portrait-ai', '/dialogue/villain%20dialogue.png')
    for (const [key, path, size] of SHEETS) {
      if (!this.textures.exists(key)) this.load.spritesheet(key, `/animations/${encodeURI(path)}`, { frameWidth: size, frameHeight: size })
    }
  }

  create() {
    this.phase = 'intro'
    this.projectiles = []
    this.playerRespawn = null
    this.attackHeld = null
    this.gesture = null
    this.strokes = []
    this.view = this.add.container()
    this.makeAnimations()
    createElementEffectAnimations(this, 'wind')
    this.fitCamera()
    this.scale.on('resize', this.fitCamera, this)
    this.keys = this.input.keyboard.addKeys('A,D,LEFT,RIGHT,SPACE,SHIFT,J,K,C,ENTER,ESC')
    initAbilityMenu(this, 1, 'wind')
    this.input.keyboard.on('keydown-ENTER', () => this.advanceDialogue())
    this.input.keyboard.on('keydown-C', () => this.startCanvasDraw())
    this.input.keyboard.on('keyup-C', () => this.finishCanvasDraw())
    this.input.keyboard.on('keydown-ESC', () => this.exitLevel())
    this.input.on('pointerdown', this.pointerDown, this)
    this.input.on('pointermove', this.pointerMove, this)
    this.input.on('pointerup', this.pointerUp, this)
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fitCamera, this)
      this.input.removeAllListeners()
      this.input.keyboard.removeAllListeners()
      if (this.textures.exists('wind-drawing')) this.textures.remove('wind-drawing')
    })
    if (this.levelData?.skipIntroToBattle) this.beginBattle()
    else this.showDialogue('AI-PT', 'Welcome to my world. The battle for creativity shall commence here.', () =>
      this.showDialogue('AI-PT', 'I have grabbed a recent prompt someone gave to AI-PT about creating a crayon style version of an image.', () =>
        this.showDialogue('AI-PT', 'You and I will fulfill this request together. If you win, I erase myself, but if I win…', () =>
          this.showDialogue('AI-PT', 'You will be erased.', () => this.startDrawing()))))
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
      const source = this.textures.get(key).getSourceImage()
      const canvas = document.createElement('canvas')
      canvas.width = source.width; canvas.height = source.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(source, 0, 0)
      const frames = []
      for (let frame = 0; frame < rows * 5; frame++) {
        const pixels = ctx.getImageData((frame % 5) * size, Math.floor(frame / 5) * size, size, size).data
        let occupied = false
        for (let i = 3; i < pixels.length; i += 64) if (pixels[i] > 30) { occupied = true; break }
        if (occupied) frames.push({ key, frame })
      }
      this.anims.create({ key, frames: frames.length ? frames : [{ key, frame: 0 }], frameRate: 16, repeat: key.includes('idle') || key.includes('run') ? -1 : 0 })
    }
  }

  label(x, y, text, size = 20, color = '#222222') {
    return this.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color, wordWrap: { width: 760 }, lineSpacing: 5 })
  }
  button(x, y, text, callback) {
    return this.add.text(x, y, text, { fontFamily: FONT, fontSize: '16px', color: '#ffffff', backgroundColor: '#222222', padding: 10 })
      .setInteractive({ useHandCursor: true }).on('pointerdown', (_p, _x, _y, event) => { event.stopPropagation(); callback() })
  }
  clearView() { this.view.removeAll(true) }

  showDialogue(speaker, text, next) {
    this.clearView()
    this.phase = 'dialogue'
    this.nextDialogue = next
    this.addEditorBackdrop()
    const shade = createDialogueShade(this, W, H)
    const portrait = createDialoguePortrait(this, speaker === 'Antonio' ? 'portrait-mc' : 'portrait-ai', H)
    const name = this.label(270, H - 166, speaker, 21, '#ffffff').setDepth(52)
    const words = this.label(270, H - 119, text, 18, '#ffffff').setWordWrapWidth(770).setShadow(0, 2, '#000000', 5).setDepth(52)
    const enter = createDialogueContinue(this, 925, H - 53, () => this.advanceDialogue())
    this.view.add([shade, portrait, name, words, enter])
  }

  addEditorBackdrop() {
    const data = this.levelData
    if (!data?.snapshot?.length) { this.view.add(this.add.rectangle(0, 0, W, H, 0x1e1e1e)); return }
    data.snapshot.forEach((item, i) => {
      if (!this.textures.exists(item.texture)) return
      const image = blurDialogueBackdrop(this.add.image(item.x * W / data.width, item.y * H / data.height, item.texture)
        .setScale(item.scaleX * W / data.width, item.scaleY * H / data.height).setDepth(i))
      if (item.crop) image.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
      this.view.add(image)
    })
  }
  advanceDialogue() {
    if (this.phase === 'replica') { this.startPostDrawingDialogue(); return }
    if (this.phase !== 'dialogue') return
    const next = this.nextDialogue; this.nextDialogue = null
    next?.()
  }

  startDrawing() {
    this.clearView()
    this.phase = 'drawing'
    this.strokes = []
    this.remaining = 20
    this.addEditorBackdrop()
    const shade = this.add.rectangle(0, 0, W, H, 0x0d1118, 0.84).setOrigin(0).setDepth(1)
    const panels = this.add.graphics().setDepth(2)
    panels.fillStyle(0x202630, 0.98).lineStyle(2, 0x536071, 0.9)
      .fillRoundedRect(34, 165, 510, 370, 20).strokeRoundedRect(34, 165, 510, 370, 20)
      .fillRoundedRect(556, 165, 510, 370, 20).strokeRoundedRect(556, 165, 510, 370, 20)
    const heading = this.label(42, 24, 'CREATIVE BATTLE', 17, '#aebbd0').setDepth(3)
    const title = this.label(42, 50, 'Draw the wind ball', 31, '#ffffff').setDepth(3)
    const prompt = this.label(42, 94, 'Sketch it in your own style. Your drawing becomes your weapon.', 17, '#d3d9e3').setDepth(3)
    const drawTitle = this.label(58, 178, 'YOUR CANVAS', 15, '#b6c4d8').setDepth(4)
    const refTitle = this.label(580, 178, 'REFERENCE', 15, '#b6c4d8').setDepth(4)
    this.drawBounds = new Phaser.Geom.Rectangle(68, 216, 442, 285)
    const paper = this.add.rectangle(this.drawBounds.centerX, this.drawBounds.centerY, this.drawBounds.width, this.drawBounds.height, 0xf4f0e6)
      .setStrokeStyle(2, 0xd8d0c0).setDepth(3)
    const refFrame = this.add.rectangle(811, 359, 442, 285, 0x151a21).setStrokeStyle(1, 0x414c5b).setDepth(3)
    const ref = this.add.image(811, 359, 'wind-reference').setDepth(4)
    ref.setScale(Math.min(410 / ref.width, 255 / ref.height))
    this.ink = this.add.graphics().setDepth(4)
    this.timerLabel = this.add.text(1055, 42, '20s', {
      fontFamily: FONT, fontSize: '22px', color: '#ffffff', backgroundColor: '#3b4554', padding: 12,
    }).setOrigin(1, 0).setDepth(4)
    const submit = this.button(420, 557, 'SUBMIT DRAWING', () => this.submitDrawing()).setDepth(4)
    const clear = this.button(42, 557, 'CLEAR CANVAS', () => { this.strokes = []; this.stroke = null; this.ink.clear() }).setDepth(4)
    const controls = this.label(580, 515, 'Hold and drag to draw  ·  Clear to start over', 14, '#b6c4d8').setDepth(4)
    this.view.add([shade, panels, heading, title, prompt, drawTitle, refTitle, paper, refFrame, ref, this.ink, this.timerLabel, submit, clear, controls])
  }
  point(pointer) { return this.cameras.main.getWorldPoint(pointer.x, pointer.y) }
  pointerDown(pointer) {
    const p = this.point(pointer)
    if (this.phase === 'drawing' && this.drawBounds.contains(p.x, p.y)) {
      this.stroke = [{ x: p.x - this.drawBounds.x, y: p.y - this.drawBounds.y }]; this.strokes.push(this.stroke)
      this.ink.fillStyle(0x263746).fillCircle(p.x, p.y, 2)
    } else if (this.phase === 'canvas' && this.keys.C.isDown) {
      this.gesture = [p]
      this.gestureInk.clear()
    }
  }
  pointerMove(pointer) {
    if (!pointer.isDown) return
    const p = this.point(pointer)
    if (this.phase === 'drawing' && this.stroke) {
      const next = { x: Phaser.Math.Clamp(p.x - this.drawBounds.x, 0, this.drawBounds.width), y: Phaser.Math.Clamp(p.y - this.drawBounds.y, 0, this.drawBounds.height) }
      const last = this.stroke.at(-1)
      this.ink.lineStyle(4, 0x263746, 1).lineBetween(last.x + this.drawBounds.x, last.y + this.drawBounds.y, next.x + this.drawBounds.x, next.y + this.drawBounds.y)
      this.stroke.push(next)
    } else if (this.phase === 'canvas' && this.gesture) {
      const last = this.gesture.at(-1)
      this.gestureInk.lineStyle(3, 0xffffff, 0.8).lineBetween(last.x, last.y, p.x, p.y)
      this.gesture.push(p)
    }
  }
  pointerUp() {
    this.stroke = null
    if (!this.gesture) return
    if (this.phase === 'canvas') { this.lastCanvasGesture = this.gesture; this.gesture = null }
    else { this.gesture = null; this.gestureInk.clear() }
  }

  startCanvasDraw() {
    if (this.phase !== 'battle' || this.time.now < this.windReady) return
    this.phase = 'canvas'; this.lastCanvasGesture = null
    this.time.timeScale = 0; this.tweens.timeScale = 0
    this.previousCanvasFilter = this.game.canvas.style.filter
    this.game.canvas.style.filter = 'grayscale(1)'
    this.canvasShade = this.add.rectangle(0, 0, W, H, 0x000000, 0.56).setScrollFactor(0).setDepth(35)
    this.gestureInk = this.add.graphics().setDepth(36)
    this.canvasPrompt = this.label(W / 2, 24, 'CANVAS PAUSED · DRAW A WIND DIRECTION · RELEASE C', 18, '#ffffff').setOrigin(0.5).setDepth(37)
  }

  finishCanvasDraw() {
    if (this.phase !== 'canvas') return
    this.game.canvas.style.filter = this.previousCanvasFilter || ''
    this.time.timeScale = 1; this.tweens.timeScale = 1
    this.canvasShade?.destroy()
    this.canvasPrompt?.destroy()
    this.phase = 'battle'
    const gesture = this.gesture || this.lastCanvasGesture
    if (gesture?.length > 1) {
      const from = gesture[0], to = gesture.at(-1)
      this.applyWindStroke(new Phaser.Math.Vector2(to.x - from.x, to.y - from.y))
    }
    this.gesture = null; this.lastCanvasGesture = null
    this.gestureInk.clear()
  }

  applyWindStroke(direction) {
    if (direction.length() <= 30 || this.time.now < this.windReady) return
    direction.normalize()
    this.ai.vx = direction.x * 650
    this.ai.vy = direction.y * 550 - 160
    this.ai.stunned = this.time.now + 1200
    this.aiRoutineState = 'recover'
    this.aiRoutineUntil = this.time.now + 1000
    this.windReady = this.time.now + 2500
    playElementEffect(this, 'wind', 'draw', this.ai.x, this.ai.y - 58, { lifespan: 800, flipX: direction.x < 0 })
    this.floatText(this.ai.x, this.ai.y - 100, 'WIND PUSH', '#c7efff')
  }

  submitDrawing() {
    if (this.phase !== 'drawing') return
    this.stroke = null
    if (this.textures.exists('wind-drawing')) this.textures.remove('wind-drawing')
    const texture = this.textures.createCanvas('wind-drawing', this.drawBounds.width, this.drawBounds.height)
    const ctx = texture.getContext()
    ctx.strokeStyle = '#263746'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    this.strokes.forEach(stroke => {
      if (stroke.length === 1) { ctx.fillStyle = '#263746'; ctx.beginPath(); ctx.arc(stroke[0].x, stroke[0].y, 2, 0, Math.PI * 2); ctx.fill() }
      ctx.beginPath(); stroke.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke()
    })
    texture.refresh()
    this.clearView(); this.phase = 'replica'
    this.addEditorBackdrop()
    const bg = this.add.rectangle(0, 0, W, H, 0x0d1118, 0.84).setOrigin(0).setDepth(1)
    const panels = this.add.graphics().setDepth(2)
    panels.fillStyle(0x202630, 0.98).lineStyle(2, 0x536071, 0.9)
      .fillRoundedRect(34, 165, 510, 370, 20).strokeRoundedRect(34, 165, 510, 370, 20)
      .fillRoundedRect(556, 165, 510, 370, 20).strokeRoundedRect(556, 165, 510, 370, 20)
    const drawing = this.add.image(this.drawBounds.centerX, this.drawBounds.centerY, 'wind-drawing')
      .setDisplaySize(this.drawBounds.width, this.drawBounds.height).setDepth(3)
    const generatedDetails = this.add.graphics().setDepth(3.5)
    generatedDetails.lineStyle(3, 0x58d3e3, 0.36).strokeEllipse(811, 359, 394, 248)
      .lineStyle(2, 0xb879e5, 0.32).strokeEllipse(811, 359, 346, 212)
      .lineStyle(1, 0xf1d179, 0.4).strokeEllipse(811, 359, 420, 270)
    ;[[620, 300, 13], [1000, 325, 11], [660, 425, 9], [974, 430, 14], [755, 465, 8], [910, 285, 7]]
      .forEach(([x, y, radius], index) => this.drawGeneratedSparkle(generatedDetails, x, y, radius, index % 2 ? 0x75e1e8 : 0xf6d276))
    const replica = this.add.graphics().setDepth(4)
    const headings = [
      this.label(42, 24, 'CREATIVE BATTLE', 17, '#aebbd0').setDepth(5),
      this.label(42, 50, 'Your drawing / AI-PT’s version', 29, '#ffffff').setDepth(5),
      this.label(58, 178, 'ANTONIO', 15, '#b6c4d8').setDepth(5),
      this.label(580, 178, 'AI-PT  ·  GENERATED INTERPRETATION', 15, '#b6c4d8').setDepth(5),
    ]
    const extraWords = [
      this.label(590, 478, 'ULTRA DETAIL  ·  WIND MASTER', 11, '#86e2e9').setDepth(5),
      this.label(870, 478, '8K  ·  ELEMENTAL POWER', 11, '#e9ce7b').setDepth(5),
    ]
    this.view.add([bg, panels, drawing, generatedDetails, replica, ...headings, ...extraWords])
    let index = 0
    const segments = this.strokes.flatMap(stroke => stroke.slice(1).map((point, i) => [stroke[i], point]))
    this.time.addEvent({ delay: 20, repeat: Math.max(0, Math.ceil(segments.length / 8) - 1), callback: () => {
      for (let i = 0; i < 8 && index < segments.length; i++, index++) {
        const [a, b] = segments[index]
        const wobble = Math.sin(index * 1.7) * 2.5
        replica.lineStyle(8, 0xb56be2, 0.28).lineBetween(590 + a.x + wobble, 216 + a.y + wobble, 590 + b.x + wobble, 216 + b.y + wobble)
        replica.lineStyle(3.5, 0x9ddfea, 0.94).lineBetween(590 + a.x + wobble, 216 + a.y + wobble, 590 + b.x + wobble, 216 + b.y + wobble)
      }
    } })
    const crown = this.drawCrown(835, 225, 0.68)
    const next = this.button(820, 550, 'ENTER  →', () => this.startPostDrawingDialogue())
    const windText = this.add.text(788, 215, 'wind', {
      fontFamily: 'cursive', fontSize: '42px', fontStyle: 'italic', color: '#d9bd72',
      shadow: { offsetX: 1, offsetY: 2, color: '#382b16', blur: 4, fill: true },
    }).setDepth(6)
    this.view.add([crown, this.drawCrown(725, 230, 0.52), this.drawCrown(952, 230, 0.5), windText, next])
  }

  startPostDrawingDialogue() {
    if (this.phase !== 'replica') return
    this.showDialogue('AI-PT', 'I may have overdone the request part.', () =>
      this.showDialogue('AI-PT', 'Let’s see how creative you are when your life is in danger.', () =>
        showBlurredMessage(this, 'Defeat AI-PT using your wind powers', { onContinue: () => this.beginBattle() })))
  }

  drawCrown(x, y, scale = 1) {
    const crown = this.add.graphics().setPosition(x, y).setScale(scale).setDepth(6)
    const points = [{ x: -25, y: -8 }, { x: -23, y: 12 }, { x: 23, y: 12 }, { x: 25, y: -8 }, { x: 10, y: 2 }, { x: 0, y: -18 }, { x: -10, y: 2 }]
    crown.fillStyle(0xe5bb50, 1).lineStyle(2, 0x76531c, 1).fillPoints(points, true).strokePoints(points, true)
    crown.fillStyle(0xa83e55, 1).fillCircle(-13, 8, 3).fillCircle(0, 5, 3).fillCircle(13, 8, 3)
    crown.fillStyle(0xf7d985, 1).fillCircle(-25, -9, 3).fillCircle(0, -19, 3).fillCircle(25, -9, 3)
    return crown
  }
  drawGeneratedSparkle(graphics, x, y, radius, color) {
    graphics.fillStyle(color, 0.85).fillPoints([
      { x, y: y - radius }, { x: x + radius * 0.25, y: y - radius * 0.25 },
      { x: x + radius, y }, { x: x + radius * 0.25, y: y + radius * 0.25 },
      { x, y: y + radius }, { x: x - radius * 0.25, y: y + radius * 0.25 },
      { x: x - radius, y }, { x: x - radius * 0.25, y: y - radius * 0.25 },
    ], true)
  }

  beginBattle() {
    this.clearView(); this.phase = 'battle'
    this.hp = 100; this.aiHp = 100; this.windReady = 0; this.dashReady = 0; this.parryReady = 0
    this.attackReady = 0; this.hurtUntil = 0; this.parryUntil = 0; this.dashUntil = 0
    this.platforms = []
    const data = this.levelData
    data.snapshot.forEach((item, i) => {
      const art = this.add.image(item.x * W / data.width, item.y * H / data.height, item.texture)
        .setScale(item.scaleX * W / data.width, item.scaleY * H / data.height).setDepth(i === 0 ? 0 : 2)
      if (item.crop) art.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
      const assetName = decodeURI(item.name).split('/').at(-1)
      const terrain = !/tree\s*02|spike/i.test(assetName)
      if (i && terrain) {
        const c = item.crop || { x: 0, y: 0, width: art.width, height: art.height }
        this.platforms.push({ left: art.x - art.displayWidth / 2 + c.x * art.scaleX,
          right: art.x - art.displayWidth / 2 + (c.x + c.width) * art.scaleX,
          y: art.y - art.displayHeight / 2 + c.y * art.scaleY + 5 })
      }
    })
    const markedPlatforms = getMarkedGroundAreas(data, W, H)
    this.platforms = markedPlatforms.sort((a, b) => a.left - b.left)
    if (!this.platforms.length) {
      this.phase = 'setup-error'
      this.add.text(W / 2, H / 2, 'Mark the playable ground in the Scene 1 editor, then click DONE.', {
        fontFamily: FONT, fontSize: '22px', color: '#fff', backgroundColor: '#222', padding: 16,
      }).setOrigin(0.5).setDepth(60)
      return
    }
    const firstPlatform = this.platforms[0], lastPlatform = this.platforms.at(-1)
    this.player = this.actor(firstPlatform.left + 36, 'mc-idle')
    this.playerRespawn = { x: this.player.x, platform: firstPlatform }
    this.ai = this.actor(lastPlatform.right - 36, 'ai-idle')
    this.ai.returnPlatform = lastPlatform
    this.aiRoutineState = 'start-wait'
    this.aiRoutineUntil = this.time.now + 1000
    createCombatHud(this)
    this.hud = this.label(25, 90, '', 18, '#ffffff').setBackgroundColor('#222222').setPadding(8).setDepth(20)
    this.controls = this.label(25, H - 58, 'A/D or ←/→ Move • Space Jump • Shift Dash • K Parry\nJ: wind ball / hold 0.7s: cyclone • Hold C + draw a line: wind push', 16, '#ffffff').setBackgroundColor('#222222').setPadding(6).setDepth(20)
    this.gestureInk = this.add.graphics().setDepth(30)
    this.updateHUD()
  }
  actor(x, key) {
    const floor = this.platforms.find(p => x >= p.left && x <= p.right)
      || this.platforms.reduce((best, p) => Math.abs((p.left + p.right) / 2 - x) < Math.abs((best.left + best.right) / 2 - x) ? p : best)
    x = Phaser.Math.Clamp(x, floor.left + 10, floor.right - 10)
    const sprite = setActorFeetOrigin(this.add.sprite(x, floor.y, key), key).setDepth(10)
    sprite.play(key).setDisplaySize(150, 150)
    return { sprite, x, y: floor.y, vx: 0, vy: 0, grounded: true, face: 1, locked: 0, stunned: 0, platform: floor }
  }
  animate(actor, key, duration = 0) {
    if (key === 'ai-attack') actor.sprite.setOrigin(0.5, 480 / 512).play(key, true).setDisplaySize(300, 300)
    else {
      if (actor === this.ai) actor.sprite.setOrigin(0.5, 222 / 256)
      else actor.sprite.setOrigin(0.5, key === 'mc-attack' ? 234 / 256 : 218 / 256)
      const size = key === 'mc-attack' ? 126 : 150
      actor.sprite.play(key, true).setDisplaySize(size, size)
    }
    if (duration) actor.locked = this.time.now + duration
  }
  teleportVillainNearPlayer() {
    const ai = this.ai
    ai.sprite.setAlpha(0)
    this.aiRoutineState = 'teleporting-near'
    this.aiRoutineUntil = Infinity
    this.time.delayedCall(250, () => {
      if (this.phase !== 'battle') return
      const player = this.player
      const platform = player.platform || this.platforms.reduce((best, item) => Math.abs(item.y - player.y) < Math.abs(best.y - player.y) ? item : best)
      const facing = player.face || 1
      const inset = Math.min(28, (platform.right - platform.left) / 3)
      let x = Phaser.Math.Clamp(player.x + facing * 118, platform.left + inset, platform.right - inset)
      if (Math.abs(x - player.x) < 70) x = Phaser.Math.Clamp(player.x - facing * 118, platform.left + inset, platform.right - inset)
      ai.x = x; ai.y = platform.y; ai.vx = 0; ai.vy = 0; ai.platform = platform
      ai.face = player.x >= ai.x ? 1 : -1
      ai.sprite.setPosition(ai.x, ai.y).setFlipX(ai.face < 0).setAlpha(1)
      this.aiRoutineState = 'windup'
      const windup = this.aiHp < 50 ? 0 : 1000
      this.aiRoutineUntil = this.time.now + windup
      if (windup) this.floatText(ai.x, ai.y - 125, 'SWORD WINDUP', '#ffd594')
    })
  }
  teleportVillainBack() {
    const ai = this.ai
    let platform = ai.returnPlatform
    if (!platform || !this.platforms.includes(platform)) platform = this.platforms.at(-1)
    if (platform === ai.platform && this.platforms.length > 1) platform = this.platforms.find(item => item !== ai.platform)
    ai.sprite.setAlpha(0)
    this.aiRoutineState = 'teleporting-back'
    this.aiRoutineUntil = Infinity
    this.time.delayedCall(250, () => {
      if (this.phase !== 'battle') return
      const x = platform === this.player.platform ? platform.left + 30 : platform.right - 30
      ai.x = Phaser.Math.Clamp(x, platform.left + 10, platform.right - 10)
      ai.y = platform.y; ai.vx = 0; ai.vy = 0; ai.platform = platform
      ai.face = this.player.x >= ai.x ? 1 : -1
      ai.sprite.setPosition(ai.x, ai.y).setFlipX(ai.face < 0).setAlpha(1)
      this.aiRoutineState = 'return-wait'
      this.aiRoutineUntil = this.time.now + 1000
    })
  }
  startVillainSwing() {
    const ai = this.ai, player = this.player
    ai.face = player.x >= ai.x ? 1 : -1
    ai.sprite.setFlipX(ai.face < 0)
    this.animate(ai, 'ai-attack', 650)
    this.floatText(ai.x, ai.y - 125, 'WIND SWORD', '#ffd594')
    this.aiRoutineState = 'swing'
    this.aiRoutineUntil = this.time.now + 650
    this.time.delayedCall(330, () => {
      if (this.phase !== 'battle') return
      const forwardDistance = (this.player.x - ai.x) * ai.face
      const facingPlayer = forwardDistance >= 28 && forwardDistance <= 168
      const samePlatformHeight = Math.abs(this.player.y - ai.y) < 88
      if (facingPlayer && samePlatformHeight) this.damagePlayer(20)
      else gainCombatPower(this)
    })
  }
  updateVillain(now) {
    if (now < this.aiRoutineUntil) return
    if (this.aiRoutineState === 'start-wait' || this.aiRoutineState === 'return-wait') this.teleportVillainNearPlayer()
    else if (this.aiRoutineState === 'windup') this.startVillainSwing()
    else if (this.aiRoutineState === 'swing') {
      this.animate(this.ai, 'ai-idle')
      this.aiRoutineState = 'recover'
      this.aiRoutineUntil = now + 1000
    } else if (this.aiRoutineState === 'recover') this.teleportVillainBack()
  }
  floatText() { return null }
  updateHUD() {
    this.hud.setText(`${this.attackHeld !== null ? 'CHARGING' : 'WIND'} · Dash ${this.time.now >= this.dashReady ? 'ready' : 'cooling'} · Parry ${this.time.now >= this.parryReady ? 'ready' : 'cooling'}`)
    updateCombatHud(this)
  }
  damageAI(amount) {
    if (this.phase !== 'battle') return
    this.aiHp = Math.max(0, this.aiHp - amount)
    updateCombatHud(this)
    this.floatText(this.ai.x, this.ai.y - 110, `-${amount}`, '#ffb9b9')
    if (this.aiHp === 0) {
      this.phase = 'ending'
      this.showDialogue('AI-PT', 'NO I CANT DIE THIS EASILY I NEED TO RUN AWAY', () => {
        this.clearView(); this.phase = 'escape'
        this.tweens.add({ targets: this.ai.sprite, x: W + 150, duration: 1500, onComplete: () => {
          if (this.registry.get('story-flow')) this.scene.start('BattleScene2', { autoStartLevel: true })
          else this.exitLevel()
        } })
      })
    }
  }
  damagePlayer(amount) {
    if (this.phase !== 'battle') return
    if (this.time.now < this.hurtUntil) return
    if (this.time.now < this.dashUntil) { gainCombatPower(this); return }
    if (this.time.now < this.parryUntil) {
      gainCombatPower(this)
      this.floatText(this.player.x, this.player.y - 100, 'PARRY', '#b8f5e1')
      this.ai.stunned = this.time.now + 1400
      this.aiRoutineState = 'recover'; this.aiRoutineUntil = this.time.now + 1000
      this.damageAI(12); return
    }
    this.hp = Math.max(0, this.hp - amount); this.hurtUntil = this.time.now + 900
    updateCombatHud(this)
    this.animate(this.player, 'mc-damage', 450)
    this.floatText(this.player.x, this.player.y - 110, `-${amount}`, '#ff9999')
    if (!this.hp) {
      this.phase = 'failed'
      showBlurredMessage(this, 'Who knew an AI had better creativity than you', {
        onRetry: () => this.scene.restart({ ...this.levelData, skipIntroToBattle: true }),
        onQuit: () => this.scene.start('StartScene'),
      })
    }
  }
  fireAttack(charged) {
    this.attackReady = this.time.now + (charged ? 1100 : 420)
    this.animate(this.player, 'mc-attack', 400)
    if (charged) {
      this.floatText(this.player.x + this.player.face * 85, this.player.y - 125, 'CYCLONE', '#c7efff')
      const sprite = playElementEffect(this, 'wind', 'ult', this.player.x + this.player.face * 54, this.player.y - 78, {
        lifespan: 1450, width: 75, height: 115, depth: 14, flipX: this.player.face < 0,
      })
      this.projectiles.push({ sprite, vx: this.player.face * 470, damage: 25, expires: this.time.now + 1450 })
    } else {
      const sprite = playElementEffect(this, 'wind', 'attack', this.player.x + this.player.face * 28, this.player.y - 65, {
        width: 100, height: 46, depth: 14, flipX: this.player.face < 0, lifespan: 1700,
      })
      this.projectiles.push({ sprite, vx: this.player.face * 620, damage: 10, expires: this.time.now + 1800 })
    }
  }
  integrate(actor, dt) {
    const previousY = actor.y
    actor.vy += 1200 * dt
    actor.x = Phaser.Math.Clamp(actor.x + actor.vx * dt, 20, W - 20)
    actor.y += actor.vy * dt; actor.grounded = false
    if (actor.vy >= 0) {
      const landing = this.platforms.filter(p => actor.x + 14 > p.left && actor.x - 14 < p.right && previousY <= p.y + 2 && actor.y >= p.y).sort((a, b) => a.y - b.y)[0]
      if (landing) { actor.y = landing.y; actor.vy = 0; actor.grounded = true; actor.platform = landing }
    }
    if (actor === this.player && actor.y > H + 90) {
      const { x, platform } = this.playerRespawn
      actor.x = Phaser.Math.Clamp(x, platform.left + 10, platform.right - 10)
      actor.y = platform.y; actor.vx = 0; actor.vy = 0; actor.grounded = true
      actor.platform = platform
      this.floatText(actor.x, actor.y - 105, 'RESPAWN', '#c7efff')
    }
    actor.sprite.setPosition(actor.x, actor.y).setFlipX(actor.face < 0)
  }
  update(_time, delta) {
    if (this.phase === 'drawing') {
      this.remaining -= delta / 1000
      this.timerLabel.setText(`${Math.max(0, Math.ceil(this.remaining))}s`)
      if (this.remaining <= 0) this.submitDrawing()
    }
    if (this.phase !== 'battle') return
    const dt = Math.min(delta / 1000, 0.033), now = this.time.now, p = this.player, ai = this.ai
    const just = key => Phaser.Input.Keyboard.JustDown(key)
    const move = Number(this.keys.D.isDown || this.keys.RIGHT.isDown) - Number(this.keys.A.isDown || this.keys.LEFT.isDown)
    if (move) p.face = move
    p.vx = now < this.dashUntil ? p.face * 850 : move * 250
    if (just(this.keys.SPACE) && p.grounded) { p.vy = -590; this.animate(p, 'mc-jump', 350) }
    if (just(this.keys.SHIFT) && now >= this.dashReady) { this.dashUntil = now + 180; this.dashReady = now + 1000 }
    if (just(this.keys.K) && now >= this.parryReady) { this.parryUntil = now + 320; this.parryReady = now + 850; this.animate(p, 'mc-parry', 350) }
    if (just(this.keys.J) && now >= this.attackReady) { this.attackHeld = now; this.comboArmed = this.combatPower === 100 }
    if (this.attackHeld !== null && !this.keys.J.isDown) { const charge = useCombatCombo(this, now - this.attackHeld >= 700, this.comboArmed); this.attackHeld = null; this.fireAttack(charge) }
    if (now >= p.locked) this.animate(p, p.grounded ? (move ? 'mc-run' : 'mc-idle') : 'mc-jump')
    this.updateVillain(now)
    if (now >= ai.locked) this.animate(ai, 'ai-idle')
    this.integrate(p, dt); this.integrate(ai, dt)
    for (const shot of this.projectiles) {
      if (!shot.sprite.active) continue
      shot.sprite.x += shot.vx * dt
      if (Math.abs(shot.sprite.x - ai.x) < 42 && Math.abs(shot.sprite.y - (ai.y - 65)) < 70) { shot.sprite.destroy(); this.damageAI(shot.damage || 10) }
      else if (now > shot.expires) shot.sprite.destroy()
    }
    this.projectiles = this.projectiles.filter(shot => shot.sprite.active)
    this.updateHUD()
  }
  exitLevel() {
    this.game.canvas.style.filter = this.previousCanvasFilter || ''
    this.time.timeScale = 1; this.tweens.timeScale = 1
    this.scene.wake('BattleScene1'); this.scene.stop()
  }
}
