import Phaser from 'phaser'
import { preloadCombatHud } from '../battle/combatHud.js'
import { preloadAbilityMenu } from '../battle/abilityMenu.js'
import { SCENE_ASSETS } from '../battle/sceneAssets.generated.js'

const SCENE_BACKGROUNDS = [
  ['BattleScene1', 'scene1', '/scenes/scene1/wind%20bg.png'],
  ['BattleScene2', 'scene2', '/scenes/scene2/fire%20bg.png'],
  ['BattleScene3', 'scene3', '/scenes/scene3/water%20bg.png'],
  ['BattleScene4', 'scene4', '/scenes/scene4/lightning%20bg.png'],
  ['BattleScene5', 'scene5', '/scenes/scene5/ice%20bg.png'],
  ['BattleScene6', 'scene6', '/scenes/scene6/earth%20bg.png'],
]

const SHARED_SHEETS = [
  ['mc-idle', 'mc/mc idle.png', 256],
  ['mc-run', 'mc/mc run.png', 256],
  ['mc-jump', 'mc/mc jump.png', 256],
  ['mc-attack', 'mc/mc attack.png', 256],
  ['mc-parry', 'mc/mc parry.png', 256],
  ['mc-damage', 'mc/mc damage.png', 256],
  ['mc-absorb', 'mc/mc absorb.png', 256],
  ['ai-idle', 'villain/villain idle.png', 256],
  ['ai-attack', 'villain/villain attack 1.png', 512],
  ['ai-absorb', 'villain/villain absorb.png', 256],
  ['s5-mc-idle', 'mc/mc idle.png', 256],
  ['s5-mc-run', 'mc/mc run.png', 256],
  ['s5-mc-jump', 'mc/mc jump.png', 256],
  ['s5-mc-attack', 'mc/mc attack.png', 256],
  ['s6-mc-idle', 'mc/mc idle.png', 256],
  ['s6-mc-run', 'mc/mc run.png', 256],
  ['s6-mc-jump', 'mc/mc jump.png', 256],
  ['s6-mc-attack', 'mc/mc attack.png', 256],
  ['s6-ai-idle', 'villain/villain idle.png', 256],
  ['s6-ai-sword', 'villain/villain attack 1.png', 512],
  ['s6-ai-throw', 'villain/villain attack 2.png', 256],
  ['s6-ai-parry', 'villain/villain parry.png', 256],
]

const S4_SHEETS = [
  ['s4-mc-idle', 'mc/mc idle.png', 256, 5],
  ['s4-mc-run', 'mc/mc run.png', 256, 3],
  ['s4-mc-jump', 'mc/mc jump.png', 256, 5],
]

const START_AND_LEVEL_IMAGES = [
  ['room', '/start/home%20bg.png'],
  ['laptop', '/start/laptop.png'],
  ['ending-sleeping', '/ending/guy%20sleeping.png'],
  ['ending-awake', '/ending/guy%20woken%20up.png'],
  ['frustrated', '/cutsceneStart/guy%20frustrated.png'],
  ['slop', '/cutsceneStart/slop%20sight.png'],
  ['portrait-mc', '/dialogue/mc%20dialogue.png'],
  ['portrait-ai', '/dialogue/villain%20dialogue.png'],
  ['s5-portrait-mc', '/dialogue/mc%20dialogue.png'],
  ['s5-portrait-ai', '/dialogue/villain%20dialogue.png'],
  ['s6-portrait-mc', '/dialogue/mc%20dialogue.png'],
  ['s6-portrait-ai', '/dialogue/villain%20dialogue.png'],
  ['wind-reference', '/scenes/scene1/wind%20image.jpg'],
  ['fire-lava', '/scenes/scene2/lava%20%201.png'],
  ['fire-barrel', '/scenes/scene2/barrel%201.png'],
]

export default class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene')
  }

  preload() {
    this.progressValue = 0
    this.createLoaderUi()
    this.layout()
    this.scale.on('resize', this.layout, this)
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layout, this)
    })

    const loadImage = (key, url) => {
      if (!this.textures.exists(key)) this.load.image(key, url)
    }
    const loadSvg = (key, url, config) => {
      if (!this.textures.exists(key)) this.load.svg(key, url, config)
    }

    this.load.on('progress', (value) => {
      this.progressValue = value
      this.drawBar(value)
      this.percentText?.setText(`${Math.round(value * 100)}%`)
    })
    this.load.on('fileprogress', (file) => {
      this.statusText?.setText(`Downloading ${file.key}...`)
    })

    preloadCombatHud(this)
    preloadAbilityMenu(this)

    for (const [key, url] of START_AND_LEVEL_IMAGES) loadImage(key, url)
    loadSvg('plus-icon', '/start/plus.svg')
    loadSvg('microphone-icon', '/start/microphone.svg')
    loadSvg('chat-search', '/chat-icons/search.svg', { width: 24, height: 24 })
    loadSvg('chat-bubble-icon', '/chat-icons/chat-bubble.svg', { width: 24, height: 24 })

    if (!this.textures.exists('water-bubble')) {
      this.load.spritesheet('water-bubble', '/scenes/water/bubble.png', { frameWidth: 72, frameHeight: 88 })
    }
    for (const [key, path, size] of SHARED_SHEETS) {
      if (!this.textures.exists(key)) {
        this.load.spritesheet(key, `/animations/${encodeURI(path)}`, { frameWidth: size, frameHeight: size })
      }
    }
    for (const [key, path, size, rows] of S4_SHEETS) {
      if (!this.textures.exists(key)) {
        this.load.spritesheet(key, `/animations/${encodeURI(path)}`, {
          frameWidth: size,
          frameHeight: size,
          endFrame: rows * 5 - 1,
        })
      }
    }

    for (const [sceneKey, assetGroup, backgroundUrl] of SCENE_BACKGROUNDS) {
      loadImage(`${sceneKey}-background`, backgroundUrl)
      const assets = SCENE_ASSETS[assetGroup] || []
      assets.forEach((asset, index) => loadImage(`${sceneKey}-asset-${index}`, asset.url))
    }
  }

  create() {
    this.drawBar(1)
    this.percentText?.setText('100%')
    this.statusText?.setText('Ready')
    this.scene.start('StartScene')
  }

  createLoaderUi() {
    this.backdrop = this.add.rectangle(0, 0, 1, 1, 0x111014).setOrigin(0)
    this.panel = this.add.graphics()
    this.title = this.add.text(0, 0, 'ARTIFERCIAL', {
      fontFamily: 'Bricolage Grotesque, sans-serif',
      fontSize: '42px',
      fontStyle: 'bold',
      color: '#d9d9d9',
      letterSpacing: 3,
    }).setOrigin(0.5)
    this.statusText = this.add.text(0, 0, 'Preparing game assets...', {
      fontFamily: 'Bricolage Grotesque, sans-serif',
      fontSize: '18px',
      color: '#a8b8df',
    }).setOrigin(0.5)
    this.barTrack = this.add.graphics()
    this.barFill = this.add.graphics()
    this.percentText = this.add.text(0, 0, '0%', {
      fontFamily: 'Bricolage Grotesque, sans-serif',
      fontSize: '18px',
      color: '#f8f7f6',
    }).setOrigin(0.5)
  }

  layout() {
    const { width, height } = this.scale
    this.backdrop.setSize(width, height)
    const panelWidth = Math.min(480, width * 0.84)
    const panelHeight = 200
    const cx = width / 2
    const cy = height / 2
    this.panel.clear()
      .fillStyle(0x161b35, 0.94)
      .fillRoundedRect(cx - panelWidth / 2, cy - panelHeight / 2, panelWidth, panelHeight, 18)
      .lineStyle(2, 0x3b487d, 0.9)
      .strokeRoundedRect(cx - panelWidth / 2, cy - panelHeight / 2, panelWidth, panelHeight, 18)
    this.title.setPosition(cx, cy - 52)
    this.statusText.setPosition(cx, cy - 8).setWordWrapWidth(panelWidth - 48)
    this.barWidth = panelWidth - 72
    this.barX = cx - this.barWidth / 2
    this.barY = cy + 26
    this.barTrack.clear()
      .fillStyle(0x0c0f1f, 1)
      .fillRoundedRect(this.barX, this.barY, this.barWidth, 16, 8)
    this.drawBar(this.progressValue || 0)
    this.percentText.setPosition(cx, cy + 64)
  }

  drawBar(value) {
    if (!this.barFill || !this.barWidth) return
    const clamped = Phaser.Math.Clamp(value, 0, 1)
    this.barFill.clear()
    if (clamped > 0) {
      this.barFill.fillStyle(0x91b8ff, 1)
        .fillRoundedRect(this.barX, this.barY, Math.max(12, this.barWidth * clamped), 16, 8)
    }
  }
}

