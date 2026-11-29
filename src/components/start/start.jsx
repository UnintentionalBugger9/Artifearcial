import { openOptions, layoutOptions } from './options.js'
import Phaser from 'phaser'
import { createDialogueContinue } from '../battle/dialogueFx.js'

const PROMPTS = [
  { text: 'Hello how may i help you', color: '#f8f5f3' },
  { text: 'Hello how may i manipulate you', color: '#ff646b' },
]

export default class StartScene extends Phaser.Scene {
  constructor() {
    super('StartScene')
    this.promptIndex = 0
    this.promptText = ''
    this.cursorVisible = true
  }

  init(data = {}) {
    this.optionsState = null; this.optionsObjects = []
    this.playEnding = Boolean(data.playEnding)
    this.endingSequenceRunning = false
    this.endingHomeMode = false
    this.endingCanAdvance = false
    this.endingOverlay = null
    this.endingContinue = null
  }

  preload() {
    this.load.image('room', '/start/home%20bg.png')
    this.load.image('laptop', '/start/laptop.png')
    this.load.image('ending-sleeping', '/ending/guy%20sleeping.png')
    this.load.image('ending-awake', '/ending/guy%20woken%20up.png')
    this.load.svg('plus-icon', '/start/plus.svg')
    this.load.svg('microphone-icon', '/start/microphone.svg')
  }

  create() {
    this.background = this.add.image(0, 0, 'room').setOrigin(0.5)
    this.laptop = this.add.image(0, 0, 'laptop').setOrigin(0.5)
    this.screenFace = this.add.graphics()

    this.title = this.add.text(0, 0, 'ARTIFERCIAL', {
      fontFamily: 'Bricolage Grotesque, sans-serif',
      fontSize: '28px',
      color: '#f8f7f6',
    }).setOrigin(0.5)
    this.promptPill = this.add.graphics()
    this.prompt = this.add.text(0, 0, '', {
      fontFamily: 'Bricolage Grotesque, sans-serif',
      fontSize: '12px',
      color: '#f8f5f3',
    }).setOrigin(0, 0.5)
    this.cursor = this.add.rectangle(0, 0, 1.4, 13, 0xf8f5f3).setOrigin(0, 0.5)
    this.plusIcon = this.add.image(0, 0, 'plus-icon')
    this.micIcon = this.add.image(0, 0, 'microphone-icon')
    this.component = this.add.text(0, 0, 'Component 3', {
      fontFamily: 'Bricolage Grotesque, sans-serif',
      fontSize: '14px',
      color: '#bb8be8',
    }).setOrigin(0.5)

    this.menuButtons = ['Start', 'Options', 'End Scene', 'Scene 1', 'Scene 2', 'Scene 3', 'Scene 4', 'Scene 5', 'Scene 6', ...(localStorage.getItem('artifearcia:completed') ? ['Replay'] : [])].map((label) => {
      const hover = this.add.graphics().setVisible(false)
      const text = this.add.text(0, 0, label, {
        fontFamily: 'Bricolage Grotesque, sans-serif',
        fontSize: '22px',
        color: '#faf9f8',
      }).setOrigin(0.5)
      const hitArea = this.add.zone(0, 0, 1, 1).setOrigin(0.5).setInteractive({ useHandCursor: true })
      hitArea.on('pointerover', () => hover.setVisible(true))
      hitArea.on('pointerout', () => hover.setVisible(false))
      hitArea.on('pointerdown', () => {
        if (label === 'Start' || label === 'Replay') {
          this.registry.set('replay-unlocked', label === 'Replay')
          this.registry.set('active-ability', 'wind')
          this.registry.set('lightning-sacrifice', false)
          this.registry.set('story-flow', false)
          this.scene.launch('CutsceneStart')
          this.scene.sleep()
        } else if (label === 'Options') {
          openOptions(this)
        } else if (label === 'End Scene') {
          this.registry.set('story-flow', false)
          this.startEndingSequence()
        } else if (label.startsWith('Scene ')) {
          this.registry.set('story-flow', false)
          if (Number(label.slice(-1)) <= 4) this.registry.set('lightning-sacrifice', false)
          this.scene.start(`BattleScene${label.slice(-1)}`)
        } else {
          window.dispatchEvent(new CustomEvent(`game:${label.toLowerCase()}`))
        }
      })
      return { label, hover, text, hitArea }
    })

    this.layout()
    this.scale.on('resize', this.layout, this)
    this.startPromptLoop()
    this.input.keyboard.on('keydown-ENTER', this.advanceEndingSequence, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.layout, this)
      this.input.keyboard.off('keydown-ENTER', this.advanceEndingSequence, this)
    })
    this.time.addEvent({
      delay: 480,
      loop: true,
      callback: () => {
        if (this.endingSequenceRunning || this.endingHomeMode || this.optionsState) {
          this.cursor.setVisible(false)
          return
        }
        this.cursorVisible = !this.cursorVisible
        this.cursor.setVisible(this.cursorVisible)
      },
    })
    if (this.playEnding) this.startEndingSequence()
  }

  layout() {
    const { width, height } = this.scale
    const bgScale = Math.max(width / this.background.width, height / this.background.height)
    this.background.setScale(bgScale).setPosition(width / 2, height / 2)

    const laptopWidth = Math.min(width * 0.88, height * 1.44)
    const laptopHeight = laptopWidth * this.laptop.height / this.laptop.width
    this.laptop.setDisplaySize(laptopWidth, laptopHeight).setPosition(width / 2, height * 0.515)

    const imageLeft = width / 2 - laptopWidth / 2
    const imageTop = height * 0.515 - laptopHeight / 2
    const screen = {
      x: imageLeft + laptopWidth * 0.186,
      y: imageTop + laptopHeight * 0.131,
      width: laptopWidth * 0.632,
      height: laptopHeight * 0.557,
    }
    this.screenBounds = screen
    const unit = screen.width / 568
    const font = (size, minimum = 9) => `${Math.max(minimum, size * unit)}px`

    this.screenFace.clear().fillStyle(0x1e1e1e, 1)
      .fillRoundedRect(screen.x, screen.y, screen.width, screen.height, 7 * unit)
    this.title.setPosition(screen.x + screen.width / 2, screen.y + screen.height * 0.20)
      .setFontSize(font(28, 17))

    const pillWidth = screen.width * 0.59
    const pillHeight = Math.max(38 * unit, 28)
    const pillX = screen.x + (screen.width - pillWidth) / 2
    const pillY = screen.y + screen.height * 0.365
    this.promptPill.clear().fillStyle(0x454243, 0.98)
      .fillRoundedRect(pillX, pillY, pillWidth, pillHeight, pillHeight / 2)
    this.prompt.setFontSize(font(12, 8)).setPosition(pillX + pillHeight * 0.92, pillY + pillHeight / 2)
      .setColor(PROMPTS[this.promptIndex].color).setText(this.promptText)
    this.cursor.setSize(Math.max(1, 1.4 * unit), Math.max(9, 13 * unit))
      .setPosition(this.prompt.x + this.prompt.width + 1, pillY + pillHeight / 2)
      .setFillStyle(PROMPTS[this.promptIndex].color)
    const iconSize = Math.max(10, 14 * unit)
    this.plusIcon.setPosition(pillX + pillHeight * 0.43, pillY + pillHeight / 2).setDisplaySize(iconSize, iconSize)
    this.micIcon.setPosition(pillX + pillWidth - pillHeight * 0.48, pillY + pillHeight / 2).setDisplaySize(iconSize, iconSize)

    this.cursor.setVisible(this.endingHomeMode ? false : this.cursorVisible)

    // this.component.setPosition(screen.x + screen.width / 2, screen.y + screen.height * 0.515)
    //   .setFontSize(font(14, 10))
    const positions = { Start: [0.5, 0.50], Options: [0.5, 0.60], 'End Scene': [0.82, 0.50], Replay: [0.18, 0.50], 'Scene 1': [0.32, 0.70], 'Scene 2': [0.68, 0.70], 'Scene 3': [0.32, 0.80], 'Scene 4': [0.68, 0.80], 'Scene 5': [0.32, 0.90], 'Scene 6': [0.68, 0.90] }
    this.menuButtons.forEach((button, index) => {
      const centerX = screen.x + screen.width * positions[button.label][0]
      const centerY = screen.y + screen.height * positions[button.label][1]
      const isHomeAction = index === 0 || index === 1
      button.text.setPosition(centerX, centerY).setFontSize(font(index === 0 ? 22 : index === 1 ? 14 : 17, index === 0 ? 15 : 11))
      const boxWidth = Math.max(button.text.width + 30 * unit, index === 0 ? 92 * unit : isHomeAction ? 88 * unit : 72 * unit)
      const boxHeight = Math.max(button.text.height + 10 * unit, 25 * unit)
      button.hover.clear().fillStyle(0x9800e3, 1)
        .fillRoundedRect(centerX - boxWidth / 2, centerY - boxHeight / 2, boxWidth, boxHeight, boxHeight / 2)
      button.hitArea.setPosition(centerX, centerY).setSize(Math.max(boxWidth, screen.width * 0.25), boxHeight + 5 * unit)
    })
    layoutOptions(this)
  }

  startPromptLoop() {
    const prompt = PROMPTS[this.promptIndex]
    this.promptText = ''
    this.prompt.setText('').setColor(prompt.color)
    this.cursor.setFillStyle(Phaser.Display.Color.HexStringToColor(prompt.color).color).setVisible(true)
    let character = 0

    const typeNext = () => {
      if (this.endingSequenceRunning || this.endingHomeMode) return
      if (character < prompt.text.length) {
        this.promptText += prompt.text[character++]
        this.prompt.setText(this.promptText)
        this.cursor.setPosition(this.prompt.x + this.prompt.width + 1, this.cursor.y)
        this.time.delayedCall(58, typeNext)
      } else {
        this.time.delayedCall(2350, eraseNext)
      }
    }

    const eraseNext = () => {
      if (this.endingSequenceRunning || this.endingHomeMode) return
      if (this.promptText.length) {
        this.promptText = this.promptText.slice(0, -1)
        this.prompt.setText(this.promptText)
        this.cursor.setPosition(this.prompt.x + this.prompt.width + 1, this.cursor.y)
        this.time.delayedCall(31, eraseNext)
      } else {
        this.promptIndex = (this.promptIndex + 1) % PROMPTS.length
        this.layout()
        this.time.delayedCall(240, () => this.startPromptLoop())
      }
    }

    typeNext()
  }

  startEndingSequence() {
    if (this.endingSequenceRunning) return
    this.endingSequenceRunning = true
    this.endingStage = 'chat'
    this.endingCanAdvance = false
    this.menuButtons.forEach(({ hitArea, hover }) => {
      hitArea.disableInteractive()
      hover.setVisible(false)
    })
    const { width, height } = this.scale
    const overlay = this.add.container(width / 2, height / 2).setDepth(1000).setAlpha(0)
    const image = this.add.image(0, 0, 'ending-sleeping').setDisplaySize(width, height)
    overlay.add(image)
    this.endingOverlay = { overlay, image, width, height }
    this.tweens.add({
      targets: overlay,
      alpha: 1,
      duration: 550,
      ease: 'Sine.easeOut',
    })
    this.time.delayedCall(1800, () => {
      if (this.endingStage === 'chat' && this.endingOverlay) this.scene.launch('Chat', { endingMode: true })
    })
  }

  advanceEndingSequence(event) {
    if (event?.repeat) return
    if (!this.endingSequenceRunning || !this.endingCanAdvance) return
    if (this.endingStage === 'awake') this.showEndingHomeCloseup()
  }

  showAwakeEnding() {
    if (!this.endingOverlay) return
    this.endingStage = 'awake'
    this.endingCanAdvance = false
    const { overlay, image, width, height } = this.endingOverlay
    image.setTexture('ending-awake').setDisplaySize(width, height).setAlpha(1)
    overlay.setAlpha(1)
    const dialogue = this.add.text(0, 0, 'That was a dream? I thought I got rid of AI from the world.', {
      fontFamily: 'Bricolage Grotesque, sans-serif',
      fontSize: `${Math.max(18, Math.min(30, width * 0.025))}px`,
      color: '#ffffff',
      align: 'center',
      wordWrap: { width: width * 0.7 },
    }).setOrigin(0.5).setShadow(0, 2, '#000000', 6)
    overlay.add(dialogue)
    this.endingContinue = createDialogueContinue(this, width - 135, height - 60, () => this.advanceEndingSequence()).setDepth(1001)
    this.time.delayedCall(250, () => {
      if (this.endingStage === 'awake') this.endingCanAdvance = true
    })
  }

  showEndingHomeCloseup() {
    const { overlay, width, height } = this.endingOverlay
    this.endingStage = 'home-closeup'
    this.endingCanAdvance = false
    this.endingContinue?.destroy()
    this.endingContinue = null
    overlay.removeAll(true)
    const blackScreen = this.add.rectangle(0, 0, width, height, 0x1e1e1e)
    const title = this.add.text(0, -height * 0.15, 'ARTIFEARCIAL', {
      fontFamily: 'Bricolage Grotesque, sans-serif',
      fontSize: `${Math.max(28, Math.min(64, width * 0.044))}px`,
      color: '#f8f5f3',
    }).setOrigin(0.5)
    const barWidth = width * 0.59, barHeight = Math.max(38 * width / 568, 28)
    const composer = this.add.graphics()
      .fillStyle(0x454243, 0.98)
      .fillRoundedRect(-barWidth / 2, -height * 0.02, barWidth, barHeight, barHeight / 2)
    const greeting = this.add.text(-barWidth * 0.40, -height * 0.02 + barHeight / 2, 'How may I help you?', {
      fontFamily: 'Bricolage Grotesque, sans-serif',
      fontSize: `${Math.max(15, Math.min(26, width * 0.021))}px`,
      color: '#f8f5f3',
    }).setOrigin(0, 0.5)
    overlay.add([blackScreen, title, composer, greeting])
    this.time.delayedCall(700, () => this.zoomOutEnding())
  }

  zoomOutEnding() {
    if (!this.endingOverlay) return
    this.endingHomeMode = true
    this.promptText = 'How may I help you?'
    this.promptIndex = 0
    this.prompt.setText(this.promptText).setColor('#f8f5f3')
    this.cursor.setVisible(false)
    this.layout()

    const { overlay, width, height } = this.endingOverlay
    const screen = this.screenBounds
    const endScaleX = screen.width / width
    const endScaleY = screen.height / height
    this.tweens.add({
      targets: overlay,
      x: screen.x + screen.width / 2,
      y: screen.y + screen.height / 2,
      scaleX: endScaleX,
      scaleY: endScaleY,
      duration: 1700,
      ease: 'Cubic.easeInOut',
      onComplete: () => {
        overlay.destroy(true)
        this.endingOverlay = null
        this.endingSequenceRunning = false
        this.endingCanAdvance = false
        this.menuButtons.forEach(({ hitArea }) => hitArea.setInteractive({ useHandCursor: true }))
        this.layout()
      },
    })
    this.tweens.add({ targets: overlay, alpha: 0, delay: 1100, duration: 600, ease: 'Sine.easeIn' })
  }
}
