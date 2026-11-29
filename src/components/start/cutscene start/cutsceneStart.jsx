import Phaser from 'phaser'

const STORY = [
  {
    type: 'text',
    text: 'Antonio was a graphic designer at a cooler company Mavells and started to initially use AI-PT as a friend with whom he sometimes shared his feelings and used as an Assistant',
  },
  {
    type: 'text',
    text: 'But he soon saw this AI take over the world. People losing their jobs the new shops and cafes around using ai generated posters instead of hiring real designers made it all frustrating to him.',
  },
  { type: 'image', key: 'frustrated' },
  { type: 'image', key: 'slop' },
  {
    type: 'text',
    text: 'One monday morning, frustrated he casually does something that would break his understanding of the world for a moment',
  },
]

export default class CutsceneStart extends Phaser.Scene {
  constructor() {
    super('CutsceneStart')
    this.step = 0
    this.typingWords = []
    this.typingIndex = 0
    this.typingEvent = null
  }

  init() { this.step = 0 }

  preload() {
    if (!this.textures.exists('frustrated')) this.load.image('frustrated', '/cutsceneStart/guy%20frustrated.png')
    if (!this.textures.exists('slop')) this.load.image('slop', '/cutsceneStart/slop%20sight.png')
    if (!this.cache.audio.exists('typing-click')) this.load.audio('typing-click', '/typing-click.wav')
  }

  create() {
    this.backdrop = this.add.rectangle(0, 0, 1, 1, 0x1e1e1e).setOrigin(0)
    this.storyText = this.add.text(0, 0, '', {
      fontFamily: 'Bricolage Grotesque, sans-serif',
      fontSize: '30px',
      color: '#f8f7f6',
      lineSpacing: 12,
      align: 'center',
      wordWrap: { width: 800 },
    }).setOrigin(0.5)

    this.art = this.add.image(0, 0, 'frustrated').setOrigin(0.5).setVisible(false)
    this.dialogueShade = this.add.rectangle(0, 0, 1, 1, 0x000000, 0.38).setOrigin(0.5).setVisible(false)
    this.continueHint = this.add.text(0, 0, 'ENTER  \u2192', {
      fontFamily: 'Bricolage Grotesque, sans-serif',
      fontSize: '16px',
      color: '#d1d1d1',
    }).setOrigin(1, 1).setInteractive({ useHandCursor: true })
    this.continueHint.on('pointerdown', () => this.advance())

    this.enterKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER)
    this.enterKey.on('down', this.advance, this)
    this.scale.on('resize', this.layout, this)
    this.showStep()
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.layout, this)
      this.enterKey.off('down', this.advance, this)
    })
  }

  advance() {
    if (this.typingWords.length && this.typingIndex < this.typingWords.length) {
      this.finishTyping()
      return
    }
    if (this.step >= STORY.length - 1) {
      this.scene.start('Chat')
      return
    }
    this.step += 1
    this.showStep()
  }

  showStep() {
    const current = STORY[this.step]
    this.tweens.killTweensOf(this.storyText)
    this.storyText.setAlpha(1)
    this.stopTyping()
    this.storyText.setText('')
    this.storyText.setVisible(current.type === 'text')
    this.art.setVisible(current.type === 'image')
    this.dialogueShade.setVisible(Boolean(current.overlay))
    this.continueHint.setVisible(true)
    if (current.type === 'image') {
      this.art.setTexture(current.key)
    } else {
      this.typingWords = current.text.match(/\S+\s*/g) || []
      this.typingIndex = 0
      this.typeNextWord()
    }
    this.layout()
    if (current.type === 'text') {
      const textY = this.storyText.y
      this.storyText.setAlpha(0).setY(textY + 8)
      this.tweens.add({
        targets: this.storyText,
        alpha: 1,
        y: textY,
        duration: 360,
        ease: 'Cubic.Out',
      })
    }
  }

  typeNextWord() {
    if (this.typingIndex >= this.typingWords.length) return
    this.storyText.setText(this.storyText.text + this.typingWords[this.typingIndex])
    this.typingIndex += 1
    if (this.cache.audio.exists('typing-click')) {
      this.sound.play('typing-click', { volume: 0.25 })
    }
    if (this.typingIndex < this.typingWords.length) {
      this.typingEvent = this.time.delayedCall(170, this.typeNextWord, [], this)
    }
  }

  finishTyping() {
    if (this.typingEvent) {
      this.typingEvent.remove(false)
      this.typingEvent = null
    }
    this.storyText.setText(STORY[this.step].text)
    this.typingIndex = this.typingWords.length
  }

  stopTyping() {
    if (this.typingEvent) {
      this.typingEvent.remove(false)
      this.typingEvent = null
    }
    this.typingWords = []
    this.typingIndex = 0
  }

  layout() {
    const { width, height } = this.scale
    const current = STORY[this.step]
    this.backdrop.setSize(width, height)
    this.storyText
      .setPosition(width / 2, height / 2)
      .setFontSize(`${Math.max(19, Math.min(24, width * 0.022))}px`)
      .setWordWrapWidth(Math.min(width * 0.78, 920))

    if (current.type === 'image') {
      const scale = Math.max(width / this.art.width, height / this.art.height)
      this.art.setDisplaySize(this.art.width * scale, this.art.height * scale).setPosition(width / 2, height / 2)
    }

    const hintMargin = Math.max(24, width * 0.035)
    this.continueHint.setPosition(width - hintMargin, height - Math.max(24, height * 0.055))
    const overlayWidth = Math.min(width * 0.54, 640)
    const overlayHeight = Math.min(88, height * 0.13)
    this.dialogueShade.setPosition(width / 2, height - overlayHeight / 2 - Math.max(20, height * 0.035))
      .setSize(overlayWidth, overlayHeight)
  }
}
