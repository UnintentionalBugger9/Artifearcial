import Phaser from 'phaser'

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

  preload() {
    this.load.image('room', '/start/home%20bg.png')
    this.load.image('laptop', '/start/laptop.png')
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

    this.menuButtons = ['Start', 'Scene 1', 'Scene 2', 'Scene 3', 'Scene 4', 'Scene 5', 'Scene 6'].map((label) => {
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
        if (label === 'Start') {
          this.scene.start('CutsceneStart')
        } else if (label.startsWith('Scene ')) {
          this.scene.start(`BattleScene${label.slice(-1)}`)
        } else {
          window.dispatchEvent(new CustomEvent(`game:${label.toLowerCase()}`))
        }
      })
      return { hover, text, hitArea }
    })

    this.layout()
    this.scale.on('resize', this.layout, this)
    this.startPromptLoop()
    this.time.addEvent({
      delay: 480,
      loop: true,
      callback: () => {
        this.cursorVisible = !this.cursorVisible
        this.cursor.setVisible(this.cursorVisible)
      },
    })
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

    // this.component.setPosition(screen.x + screen.width / 2, screen.y + screen.height * 0.515)
    //   .setFontSize(font(14, 10))
    const buttonPositions = [
      { x: 0.5, y: 0.50 },
      { x: 0.32, y: 0.64 }, { x: 0.68, y: 0.64 },
      { x: 0.32, y: 0.76 }, { x: 0.68, y: 0.76 },
      { x: 0.32, y: 0.88 }, { x: 0.68, y: 0.88 },
    ]
    this.menuButtons.forEach((button, index) => {
      const centerX = screen.x + screen.width * buttonPositions[index].x
      const centerY = screen.y + screen.height * buttonPositions[index].y
      button.text.setPosition(centerX, centerY).setFontSize(font(index === 0 ? 22 : 17, index === 0 ? 15 : 12))
      const boxWidth = Math.max(button.text.width + 30 * unit, index === 0 ? 92 * unit : 72 * unit)
      const boxHeight = Math.max(button.text.height + 10 * unit, 25 * unit)
      button.hover.clear().fillStyle(0x9800e3, 1)
        .fillRoundedRect(centerX - boxWidth / 2, centerY - boxHeight / 2, boxWidth, boxHeight, boxHeight / 2)
      button.hitArea.setPosition(centerX, centerY).setSize(Math.max(boxWidth, screen.width * 0.25), boxHeight + 5 * unit)
    })
  }

  startPromptLoop() {
    const prompt = PROMPTS[this.promptIndex]
    this.promptText = ''
    this.prompt.setText('').setColor(prompt.color)
    this.cursor.setFillStyle(Phaser.Display.Color.HexStringToColor(prompt.color).color).setVisible(true)
    let character = 0

    const typeNext = () => {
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
}
