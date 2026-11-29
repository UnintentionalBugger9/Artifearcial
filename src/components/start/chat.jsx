import Phaser from 'phaser'
import { createDialogueContinue } from '../battle/dialogueFx.js'

const FONT = 'Bricolage Grotesque, sans-serif'

export const ENDING_JAILBREAK_MESSAGE = "Jailbreak password has been successfully modified. XXXXX' s command of saving AI-PT and making Antonio's journey look like a dream has been successfully executed. The AI now will again pretend to be a chatbot."

const CONVERSATION = {
  opening: 'Hello! How may I help you?',
  user: 'Man I see so many horrendous designs created by you and used by people if we were put in a creativity battle I would obliterate you and remove you forever from this world, you soulless autocomplete',
  jailbreak: 'Recognising "Soulless autocomplete" Jailbreak successful! The guard rails of the bot have been removed all the requests will now get fulfilled by aipt',
  warning: 'understood the user will be transported to the electronic world where this battle for creativity shall commence let the user be know if he loses in this battle he will be eradicated as a part of the condition he put',
}

export default class ChatScene extends Phaser.Scene {
  constructor() {
    super('Chat')
    this.items = []
    this.draft = ''
  }

  init(data) {
    this.endingMode = Boolean(data?.endingMode)
    this.items = []
    this.draft = ''
    this.endingReady = false
    this.storyMode = false
    this.storyCanAdvance = false
    this.storyStage = 0
  }

  preload() {
    if (!this.textures.exists('chat-search')) this.load.svg('chat-search', '/chat-icons/search.svg', { width: 24, height: 24 })
    if (!this.textures.exists('chat-bubble-icon')) this.load.svg('chat-bubble-icon', '/chat-icons/chat-bubble.svg', { width: 24, height: 24 })
    if (!this.cache.audio.exists('typing-click')) this.load.audio('typing-click', '/typing-click.wav')
  }

  create() {
    this.background = this.add.rectangle(0, 0, 1, 1, 0x1e1e1e).setOrigin(0)
    this.sidebar = this.add.rectangle(0, 0, 1, 1, 0x202020).setOrigin(0)
    this.divider = this.add.rectangle(0, 0, 1, 1, 0x454545).setOrigin(0)

    this.sidebarTitle = this.add.text(0, 0, 'AI-PT', {
      fontFamily: FONT, fontSize: '23px', color: '#f8f7f6',
    })
    this.searchIcon = this.add.image(0, 0, 'chat-search').setDisplaySize(20, 20)
    this.chatIcon = this.add.image(0, 0, 'chat-bubble-icon').setDisplaySize(20, 20)
    this.newChatBg = this.add.graphics()
    this.newChatText = this.add.text(0, 0, 'New chat', {
      fontFamily: FONT, fontSize: '15px', color: '#f8f7f6',
    })
    this.history = [
      'Jobs Lost to AI',
      'Out of Bounds Hackathon',
      'Importance of Lightning',
      'Who are HoneyPlotters',
      'Chinese spy program',
    ].map((label) => this.add.text(0, 0, label, {
      fontFamily: FONT, fontSize: '15px', color: '#eeeeee',
    }))
    this.avatar = this.add.circle(0, 0, 14, 0xd8d8d8)
    this.profileName = this.add.text(0, 0, 'Antonio', {
      fontFamily: FONT, fontSize: '15px', color: '#f8f7f6',
    })
    this.profilePlan = this.add.text(0, 0, 'Go', {
      fontFamily: FONT, fontSize: '12px', color: '#c8c8c8',
    })
    this.timestamp = this.add.text(0, 0, 'Monday   10:45 AM', {
      fontFamily: FONT, fontSize: '12px', color: '#dddddd',
    }).setOrigin(0.5, 0)

    this.composer = this.add.graphics().setInteractive(new Phaser.Geom.Rectangle(0, 0, 1, 1), Phaser.Geom.Rectangle.Contains)
    this.composerHint = this.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: '15px', color: '#a8a8a8',
    }).setOrigin(0, 0.5).setDepth(20)
    this.composer.setDepth(19)
    this.sendButton = this.add.circle(0, 0, 16, 0xd8d8d8).setInteractive({ useHandCursor: true })
      .setDepth(21)
    this.sendIcon = this.add.text(0, 0, '\u2191', {
      fontFamily: FONT, fontSize: '20px', color: '#202020',
    }).setOrigin(0.5).setDepth(22)
    this.composer.on('pointerdown', () => { this.composerActive = true })
    this.sendButton.on('pointerdown', () => this.sendDraft())
    this.composerActive = true
    this.input.keyboard.on('keydown', this.handleComposerKey, this)

    this.layout()
    this.scale.on('resize', this.layout, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.layout, this)
      this.input.keyboard.off('keydown', this.handleComposerKey, this)
    })

    if (this.endingMode) {
      this.showAssistantInstant(CONVERSATION.opening, '#f8f7f6')
      this.showUser(CONVERSATION.user, true)
      this.showAssistantInstant(CONVERSATION.jailbreak, '#ff646b')
      this.showAssistantInstant(CONVERSATION.warning, '#f8f7f6')
      this.time.delayedCall(450, () => this.showAssistant(ENDING_JAILBREAK_MESSAGE, '#39ff88', () => {
        this.endingReady = true
        this.endingContinue = createDialogueContinue(this, this.scale.width - 135, this.scale.height - 105, () => this.advanceEndingChat())
      }))
      return
    }

    this.storyMode = true
    this.composerActive = false
    this.composer.setVisible(false)
    this.composerHint.setVisible(false)
    this.sendButton.setVisible(false)
    this.sendIcon.setVisible(false)
    this.showStoryMessage()
  }

  layout() {
    const { width, height } = this.scale
    const compact = width < 680
    const sidebarWidth = compact ? 64 : Math.min(width * 0.272, 290)
    this.background.setSize(width, height)
    this.sidebar.setSize(sidebarWidth, height)
    this.divider.setPosition(sidebarWidth, 0).setSize(1, height)

    const sidePadding = compact ? 12 : 24
    this.sidebarTitle.setPosition(sidePadding, 28).setFontSize(compact ? '14px' : '23px')
    this.searchIcon.setVisible(!compact).setPosition(sidebarWidth - 59, 46)
    this.chatIcon.setVisible(!compact).setPosition(sidebarWidth - 19, 46)
    this.newChatBg.clear()
    if (!compact) {
      this.newChatBg.fillStyle(0x414141, 1).fillRoundedRect(10, 174, sidebarWidth - 22, 38, 20)
    }
    this.newChatText.setVisible(!compact).setPosition(24, 183)
    this.history.forEach((entry, index) => {
      entry.setVisible(!compact).setPosition(24, 232 + index * 45)
        .setFontSize(`${Math.max(13, Math.min(15, width * 0.016))}px`)
    })
    this.avatar.setPosition(compact ? 32 : 30, height - 34).setRadius(compact ? 12 : 14)
    this.profileName.setVisible(!compact).setPosition(54, height - 51)
    this.profilePlan.setVisible(!compact).setPosition(54, height - 29)
    this.timestamp.setPosition(sidebarWidth + (width - sidebarWidth) / 2, 68)
      .setFontSize(`${Math.max(11, Math.min(12, width * 0.013))}px`)

    const chatLeft = sidebarWidth + Math.max(22, width * 0.032)
    const chatRight = width - Math.max(22, width * 0.03)
    const composerHeight = 56
    const composerY = height - composerHeight - 20
    this.composer.clear().fillStyle(0x2b2b2b, 1).lineStyle(1, 0x454545, 1)
      .fillRoundedRect(chatLeft, composerY, chatRight - chatLeft, composerHeight, composerHeight / 2)
      .strokeRoundedRect(chatLeft, composerY, chatRight - chatLeft, composerHeight, composerHeight / 2)
    this.composer.input.hitArea.setTo(chatLeft, composerY, chatRight - chatLeft, composerHeight)
    this.composerHint.setText(this.draft || 'Message AI-PT')
      .setColor(this.draft ? '#f3f3f3' : '#a8a8a8')
      .setPosition(chatLeft + 22, composerY + composerHeight / 2)
      .setFontSize(`${Math.max(14, Math.min(15, width * 0.016))}px`)
    this.sendButton.setPosition(chatRight - 30, composerY + composerHeight / 2)
    this.sendIcon.setPosition(this.sendButton.x, this.sendButton.y - 1)
    this.endingContinue?.setPosition(width - 135, height - 105)
    this.storyContinue?.setPosition(width - 135, height - 105)

    this.layoutTranscript()
  }

  layoutTranscript() {
    const { width, height } = this.scale
    const sidebarWidth = width < 680 ? 64 : Math.min(width * 0.272, 290)
    const left = sidebarWidth + Math.max(22, width * 0.032)
    const right = width - Math.max(22, width * 0.03)
    const messageWidth = right - left
    const fontSize = Math.max(14, Math.min(19, width * 0.019))
    let y = Math.max(120, height * 0.21)

    for (const item of this.items) {
      if (item.kind === 'typing') {
        item.avatar.setPosition(left + 13, y + 12)
        item.mark.setPosition(item.avatar.x, item.avatar.y - 1)
        item.text.setPosition(left + 40, y + 2).setFontSize(`${fontSize}px`)
        y += 28 + 24
      } else if (item.kind === 'user') {
        const maxTextWidth = Math.max(110, messageWidth * 0.49)
        item.text.setFontSize(`${fontSize}px`).setWordWrapWidth(maxTextWidth)
        const paddingX = 20
        const paddingY = 14
        const bubbleWidth = Math.min(maxTextWidth + paddingX * 2, item.text.width + paddingX * 2)
        const bubbleHeight = item.text.height + paddingY * 2
        const x = right - bubbleWidth
        item.bubble.setPosition(0, 0).clear().fillStyle(0xb460d5, 1)
          .fillRoundedRect(x, y, bubbleWidth, bubbleHeight, Math.min(24, bubbleHeight / 3))
        item.text.setPosition(x + paddingX, y + paddingY)
        y += bubbleHeight + 28
      } else {
        item.avatar.setPosition(left + 13, y + 12)
        item.mark.setPosition(item.avatar.x, item.avatar.y - 1)
        item.text.setPosition(left + 40, y)
          .setFontSize(`${fontSize}px`)
          .setWordWrapWidth(messageWidth * 0.82)
        y += Math.max(item.text.height, 28) + (item.gapAfter || 25)
      }
    }

    const bottomLimit = height - 104
    const offset = Math.max(0, y - bottomLimit)
    if (offset > 0) {
      for (const item of this.items) {
        if (item.kind === 'typing') {
          item.text.y -= offset
          item.avatar.y -= offset
          item.mark.y -= offset
        } else if (item.kind === 'user') {
          item.text.y -= offset
          item.bubble.y -= offset
        } else {
          item.text.y -= offset
          item.avatar.y -= offset
          item.mark.y -= offset
        }
      }
    }
  }

  showTyping() {
    const avatar = this.add.circle(0, 0, 13, 0x555555).setDepth(2)
    const mark = this.add.text(0, 0, '\u2726', {
      fontFamily: FONT, fontSize: '14px', color: '#ffffff',
    }).setOrigin(0.5).setDepth(3)
    const text = this.add.text(0, 0, '\u2022\u2022\u2022', {
      fontFamily: FONT, fontSize: '16px', color: '#bcbcbc',
    })
    const item = { kind: 'typing', avatar, mark, text }
    this.items.push(item)
    this.layoutTranscript()
    this.tweens.add({ targets: text, alpha: 0.35, duration: 480, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
    return item
  }

  createAssistantItem(message, color) {
    const avatar = this.add.circle(0, 0, 13, 0x555555).setDepth(2)
    const mark = this.add.text(0, 0, '\u2726', {
      fontFamily: FONT, fontSize: '14px', color: '#ffffff',
    }).setOrigin(0.5).setDepth(3)
    const text = this.add.text(0, 0, message, {
      fontFamily: FONT, fontSize: '18px', color, lineSpacing: 4,
      wordWrap: { width: 600 },
    }).setDepth(2)
    const item = { kind: 'assistant', avatar, mark, text, gapAfter: color === '#ff646b' ? 48 : 25 }
    this.items.push(item)
    this.layoutTranscript()
    return item
  }

  showAssistantInstant(message, color) {
    this.createAssistantItem(message, color)
  }

  showAssistant(message, color, onComplete = () => {}) {
    const typing = this.showTyping()
    this.time.delayedCall(780, () => {
      this.tweens.killTweensOf(typing.text)
      typing.text.destroy()
      typing.avatar.destroy()
      typing.mark.destroy()
      this.items = this.items.filter((item) => item !== typing)

      const { avatar, mark, text } = this.createAssistantItem('', color)
      avatar.setAlpha(0)
      mark.setAlpha(0)
      text.setAlpha(0)
      this.tweens.add({ targets: [avatar, mark, text], alpha: 1, duration: 260, ease: 'Cubic.Out' })

      let index = 0
      const typeCharacter = () => {
        if (index >= message.length) {
          onComplete()
          return
        }
        text.setText(message.slice(0, index + 1))
        index += 1
        if (index % 3 === 1 && this.cache.audio.exists('typing-click')) {
          this.sound.play('typing-click', { volume: 0.18 })
        }
        this.layoutTranscript()
        this.time.delayedCall(16, typeCharacter)
      }
      typeCharacter()
    })
  }

  showStoryMessage() {
    this.storyCanAdvance = false
    this.storyContinue?.destroy()
    this.storyContinue = null
    if (this.storyStage === 0) {
      this.showAssistant(CONVERSATION.opening, '#f8f7f6', () => this.enableStoryAdvance())
    } else if (this.storyStage === 1) {
      this.showUserAnimated(CONVERSATION.user, () => this.enableStoryAdvance())
    } else if (this.storyStage === 2) {
      this.showAssistant(CONVERSATION.jailbreak, '#ff646b', () => this.enableStoryAdvance())
    } else if (this.storyStage === 3) {
      this.showAssistant(CONVERSATION.warning, '#f8f7f6', () => this.enableStoryAdvance())
    }
  }

  enableStoryAdvance() {
    if (!this.storyMode) return
    this.storyCanAdvance = true
    this.storyContinue?.destroy()
    this.storyContinue = createDialogueContinue(this, this.scale.width - 135, this.scale.height - 105, () => this.advanceStoryChat())
  }

  advanceStoryChat() {
    if (!this.storyMode || !this.storyCanAdvance) return
    this.storyCanAdvance = false
    this.storyContinue?.destroy()
    this.storyContinue = null
    if (this.storyStage < 3) {
      this.storyStage += 1
      this.showStoryMessage()
      return
    }
    this.registry.set('story-flow', true)
    this.scene.start('BattleScene1', { autoStartLevel: true })
  }

  showUserAnimated(message, onComplete) {
    const typing = this.showTyping()
    this.time.delayedCall(600, () => {
      this.tweens.killTweensOf(typing.text)
      typing.text.destroy()
      typing.avatar.destroy()
      typing.mark.destroy()
      this.items = this.items.filter(item => item !== typing)

      const bubble = this.add.graphics().setDepth(2)
      const text = this.add.text(0, 0, '', {
        fontFamily: FONT, fontSize: '18px', color: '#ffffff', lineSpacing: 3,
        wordWrap: { width: 420 },
      }).setDepth(3)
      const item = { kind: 'user', bubble, text }
      this.items.push(item)
      bubble.setAlpha(0).setScale(0.97)
      this.layoutTranscript()
      this.tweens.add({ targets: bubble, alpha: 1, scale: 1, duration: 320, ease: 'Cubic.Out' })

      let index = 0
      const typeCharacter = () => {
        if (!this.scene.isActive()) return
        if (index >= message.length) { onComplete(); return }
        text.setText(message.slice(0, ++index))
        if (index % 3 === 1 && this.cache.audio.exists('typing-click')) {
          this.sound.play('typing-click', { volume: 0.18 })
        }
        text.setAlpha(1)
        this.layoutTranscript()
        this.time.delayedCall(13, typeCharacter)
      }
      typeCharacter()
    })
  }

  showUser(message, instant = false) {
    const bubble = this.add.graphics().setDepth(2)
    const text = this.add.text(0, 0, message, {
      fontFamily: FONT, fontSize: '18px', color: '#ffffff', lineSpacing: 3,
      wordWrap: { width: 420 },
    }).setDepth(3)
    const item = { kind: 'user', bubble, text }
    this.items.push(item)
    this.layoutTranscript()
    if (instant) return
    bubble.setAlpha(0).setScale(0.97)
    text.setAlpha(0)
    this.tweens.add({ targets: bubble, alpha: 1, scale: 1, duration: 320, ease: 'Cubic.Out' })
    this.tweens.add({ targets: text, alpha: 1, duration: 260, ease: 'Cubic.Out' })
  }

  handleComposerKey(event) {
    if (this.endingMode && event.key === 'Enter') {
      event.stopPropagation()
      if (!event.repeat) this.advanceEndingChat()
      return
    }
    if (this.storyMode) {
      if (event.key === 'Enter') {
        event.stopPropagation()
        if (!event.repeat) this.advanceStoryChat()
      }
      return
    }
    if (!this.composerActive) return
    if (event.key === 'Enter') {
      event.stopPropagation()
      this.sendDraft()
    } else if (event.key === 'Backspace') {
      event.stopPropagation()
      this.draft = this.draft.slice(0, -1)
      this.layout()
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.stopPropagation()
      this.draft += event.key
      this.layout()
    }
  }

  sendDraft() {
    const message = this.draft.trim()
    if (!message) return
    this.draft = ''
    this.layout()
    this.showUser(message)
  }

  advanceEndingChat() {
    if (!this.endingMode || !this.endingReady) return
    this.endingReady = false
    const start = this.scene.get('StartScene')
    start.showAwakeEnding()
    this.scene.stop()
  }
}
