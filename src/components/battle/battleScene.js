import Phaser from 'phaser'
import { SCENE_ASSETS } from './sceneAssets.generated.js'

const FONT = 'Bricolage Grotesque, sans-serif'

export function createBattleScene(sceneKey, backgroundPath, sceneContent = null) {
  return class BattleScene extends Phaser.Scene {
    constructor() {
      super(sceneKey)
      this.backgroundKey = `${sceneKey}-background`
      this.objectCount = 0
      this.sceneName = sceneKey.replace('BattleScene', 'scene').toLowerCase()
      this.assetList = SCENE_ASSETS[this.sceneName] || []
    }

    preload() {
      this.load.image(this.backgroundKey, backgroundPath)
      this.assetList.forEach((asset, index) => this.load.image(`${this.scene.key}-asset-${index}`, asset.url))
      sceneContent?.preload?.(this)
    }

    create() {
      this.background = this.add.image(0, 0, this.backgroundKey).setOrigin(0.5)
      this.menuButton = this.add.text(26, 24, '\u2190  MENU', {
        fontFamily: FONT,
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#00000099',
        padding: { left: 12, right: 12, top: 8, bottom: 8 },
      }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.menuButton.on('pointerdown', () => this.scene.start('StartScene'))

      this.dropHint = this.add.text(0, 0, 'Drop image files to add movable objects', {
        fontFamily: FONT,
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: '#00000099',
        padding: { left: 12, right: 12, top: 8, bottom: 8 },
      }).setOrigin(0.5, 0).setDepth(1000)
      this.doneButton = this.add.text(0, 0, 'DONE', {
        fontFamily: FONT, fontSize: '16px', color: '#ffffff', backgroundColor: '#5434bb',
        padding: { left: 18, right: 18, top: 9, bottom: 9 },
      }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.doneButton.on('pointerdown', () => this.saveScene())
      this.assetsButton = this.add.text(0, 0, 'ASSETS', {
        fontFamily: FONT, fontSize: '15px', color: '#ffffff', backgroundColor: '#00000099',
        padding: { left: 14, right: 14, top: 9, bottom: 9 },
      }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.assetsButton.on('pointerdown', () => this.toggleAssetPanel())
      this.assetScrollStart = 0
      this.input.on('wheel', (pointer, _over, _dx, deltaY) => {
        if (!this.assetPanelOpen || pointer.x < this.scale.width - 300 || pointer.y > this.scale.height - 70) return
        this.assetScrollStart = Phaser.Math.Clamp(this.assetScrollStart + Math.sign(deltaY), 0, Math.max(0, this.assetRows.length - 1))
        this.layoutAssetPanel(this.scale.width, this.scale.height)
      })
      this.assetPanel = this.add.graphics().setDepth(800).setVisible(false)
      this.assetTitle = this.add.text(0, 0, '', {
        fontFamily: FONT, fontSize: '16px', color: '#ffffff',
      }).setDepth(801).setVisible(false)
      this.assetRows = this.assetList.map((asset, index) => {
        const thumbnail = this.add.image(0, 0, `${this.scene.key}-asset-${index}`).setDisplaySize(54, 54).setDepth(801).setVisible(false)
        const label = this.add.text(0, 0, asset.name, {
          fontFamily: FONT, fontSize: '12px', color: '#f5f5f5', wordWrap: { width: 150 },
        }).setDepth(801).setVisible(false)
        const hit = this.add.zone(0, 0, 1, 1).setInteractive({ useHandCursor: true }).setDepth(802)
        hit.setVisible(false).on('pointerdown', () => {
          this.pendingAsset = index
          this.toggleAssetPanel()
          this.dropHint.setText('Click the scene to place this asset')
        })
        return { thumbnail, label, hit }
      })
      this.defaultImageSize = Number(localStorage.getItem(`artifearcia:${this.scene.key}:default-size`)) || 0.34
      this.gridSize = 32
      this.gridOn = false
      this.grid = this.add.graphics().setDepth(5)
      this.gridButton = this.add.text(26, 110, 'GRID OFF', { fontFamily: FONT, fontSize: '14px', color: '#fff', backgroundColor: '#00000099', padding: 8 }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.gridButton.on('pointerdown', () => {
        this.gridOn = !this.gridOn
        this.grid.clear()
        this.gridButton.setText(`GRID ${this.gridOn ? 'ON' : 'OFF'}`)
        if (this.gridOn) {
          this.grid.lineStyle(1, 0xffffff, 0.18)
          for (let x = 0; x <= this.scale.width; x += this.gridSize) this.grid.lineBetween(x, 0, x, this.scale.height)
          for (let y = 0; y <= this.scale.height; y += this.gridSize) this.grid.lineBetween(0, y, this.scale.width, y)
        }
      })
      this.undoStack = []
      this.redoStack = []
      this.sizeLabel = this.add.text(0, 0, '', {
        fontFamily: FONT, fontSize: '14px', color: '#ffffff', backgroundColor: '#00000099',
        padding: { left: 10, right: 10, top: 8, bottom: 8 },
      }).setDepth(1000)
      this.sizeMinus = this.add.text(0, 0, '−', {
        fontFamily: FONT, fontSize: '18px', color: '#ffffff', backgroundColor: '#00000099',
        padding: { left: 12, right: 12, top: 4, bottom: 4 },
      }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.sizePlus = this.add.text(0, 0, '+', {
        fontFamily: FONT, fontSize: '18px', color: '#ffffff', backgroundColor: '#00000099',
        padding: { left: 12, right: 12, top: 4, bottom: 4 },
      }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.sizeMinus.on('pointerdown', () => this.changeDefaultSize(-0.05))
      this.sizePlus.on('pointerdown', () => this.changeDefaultSize(0.05))
      this.updateSizeLabel()
      this.undoButton = this.add.text(26, 154, 'UNDO', { fontFamily: FONT, fontSize: '14px', color: '#fff', backgroundColor: '#00000099', padding: 8 }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.redoButton = this.add.text(94, 154, 'REDO', { fontFamily: FONT, fontSize: '14px', color: '#fff', backgroundColor: '#00000099', padding: 8 }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.undoButton.on('pointerdown', () => this.undo())
      this.redoButton.on('pointerdown', () => this.redo())
      this.selectedSizeLabel = this.add.text(26, 198, 'Select an object', { fontFamily: FONT, fontSize: '13px', color: '#fff', backgroundColor: '#00000099', padding: 8 }).setDepth(1000)
      this.selectedSizeDown = this.add.text(26, 238, '− SIZE', { fontFamily: FONT, fontSize: '13px', color: '#fff', backgroundColor: '#00000099', padding: 8 }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.selectedSizeUp = this.add.text(100, 238, '+ SIZE', { fontFamily: FONT, fontSize: '13px', color: '#fff', backgroundColor: '#00000099', padding: 8 }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.selectedSizeDown.on('pointerdown', () => this.resizeSelected(0.9))
      this.selectedSizeUp.on('pointerdown', () => this.resizeSelected(1.1))
      this.selectedObject = null

      this.input.on('gameobjectdown', (_pointer, gameObject) => {
        if (gameObject.getData('sceneImage')) {
          this.selectedObject = gameObject
          this.updateSelectedSize()
        }
      })
      this.input.on('pointerdown', (pointer, currentlyOver) => {
        if (this.pendingAsset === undefined || currentlyOver?.length) return
        this.addCatalogAsset(this.pendingAsset, pointer.x, pointer.y)
        this.pendingAsset = undefined
        this.dropHint.setText('Drop image files to add movable objects')
      })
      this.input.on('dragstart', (_pointer, gameObject) => {
        if (gameObject.getData('sceneImage')) this.pushUndo()
      })
      this.input.on('drag', (_pointer, gameObject, dragX, dragY) => {
        const halfWidth = gameObject.displayWidth / 2
        const halfHeight = gameObject.displayHeight / 2
        gameObject.setPosition(
          Phaser.Math.Clamp(this.gridOn ? Math.round(dragX / this.gridSize) * this.gridSize : dragX, halfWidth, this.scale.width - halfWidth),
          Phaser.Math.Clamp(this.gridOn ? Math.round(dragY / this.gridSize) * this.gridSize : dragY, halfHeight, this.scale.height - halfHeight),
        )
        if (gameObject === this.selectedObject) this.updateSelectedSize()
      })
      this.input.keyboard.on('keydown-ESC', () => this.scene.start('StartScene'))
      this.input.keyboard.on('keydown-Z', (event) => {
        if (!event.ctrlKey && !event.metaKey) return
        event.preventDefault()
        if (event.shiftKey) this.redo()
        else this.undo()
      })
      this.input.keyboard.on('keydown-Y', (event) => {
        if (event.ctrlKey || event.metaKey) { event.preventDefault(); this.redo() }
      })
      this.scale.on('resize', this.layout, this)
      this.bindImageDrop()
      this.restoreScene()
      sceneContent?.create?.(this)
      this.layout()

      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        this.scale.off('resize', this.layout, this)
        this.unbindImageDrop()
      })
    }

    bindImageDrop() {
      this.canvas = this.game.canvas
      this.onDragOver = (event) => event.preventDefault()
      this.onDrop = (event) => {
        event.preventDefault()
        const bounds = this.canvas.getBoundingClientRect()
        const x = (event.clientX - bounds.left) * (this.scale.width / bounds.width)
        const y = (event.clientY - bounds.top) * (this.scale.height / bounds.height)
        Array.from(event.dataTransfer?.files || []).forEach((file) => {
          if (!file.type.startsWith('image/')) return
          this.loadDroppedImage(file, x, y)
        })
      }
      this.canvas.addEventListener('dragover', this.onDragOver)
      this.canvas.addEventListener('drop', this.onDrop)
    }

    unbindImageDrop() {
      if (!this.canvas) return
      this.canvas.removeEventListener('dragover', this.onDragOver)
      this.canvas.removeEventListener('drop', this.onDrop)
    }

    loadDroppedImage(file, x, y) {
      const key = `${this.scene.key}-object-${Date.now()}-${this.objectCount++}`
      const objectUrl = URL.createObjectURL(file)
      this.pushUndo()
      const handleLoadError = (fileEntry) => {
        if (fileEntry.key !== key) return
        URL.revokeObjectURL(objectUrl)
        this.load.off('loaderror', handleLoadError)
      }
      this.load.on('loaderror', handleLoadError)
      this.load.once(`filecomplete-image-${key}`, () => {
        const object = this.add.image(x, y, key).setDepth(10)
        const maxSize = Math.min(this.scale.width, this.scale.height) * this.defaultImageSize
        const fitScale = Math.min(this.scale.width / object.width, this.scale.height / object.height, maxSize / Math.max(object.width, object.height))
        object.setScale(fitScale).setData('sceneImage', true).setInteractive({ useHandCursor: true })
        this.input.setDraggable(object)
        this.selectedObject = object
        this.updateSelectedSize()
        URL.revokeObjectURL(objectUrl)
        this.load.off('loaderror', handleLoadError)
      })
      this.load.image(key, objectUrl)
      this.load.start()
    }

    layout() {
      const { width, height } = this.scale
      const scale = Math.max(width / this.background.width, height / this.background.height)
      this.background.setScale(scale).setPosition(width / 2, height / 2)
      this.menuButton.setPosition(26, 24)
      this.dropHint.setPosition(width / 2, 22)
      this.doneButton.setPosition(width - this.doneButton.width - 24, 22)
      this.assetsButton.setPosition(width - this.doneButton.width - this.assetsButton.width - 38, 22)
      this.layoutAssetPanel(width, height)
      this.sizeLabel.setPosition(width - 220, 66)
      this.sizeMinus.setPosition(width - 110, 66)
      this.sizePlus.setPosition(width - 64, 66)
      if (this.selectedObject) {
        this.clampImage(this.selectedObject)
        this.updateSelectedSize()
      }
      sceneContent?.layout?.(this, width, height)
    }

    clampImage(image) {
      const halfWidth = image.displayWidth / 2
      const halfHeight = image.displayHeight / 2
      image.setPosition(
        Phaser.Math.Clamp(image.x, halfWidth, this.scale.width - halfWidth),
        Phaser.Math.Clamp(image.y, halfHeight, this.scale.height - halfHeight),
      )
    }

    updateSelectedSize() {
      if (this.selectedObject?.active && this.selectedSizeLabel) {
        this.selectedSizeLabel.setText(`SIZE  ${Math.round(this.selectedObject.displayWidth)} x ${Math.round(this.selectedObject.displayHeight)} px`)
      }
    }

    resizeSelected(multiplier) {
      if (!this.selectedObject?.active) return
      this.pushUndo()
      const image = this.selectedObject
      const maxScale = Math.min(this.scale.width / image.width, this.scale.height / image.height)
      image.setScale(Phaser.Math.Clamp(image.scaleX * multiplier, 0.05, maxScale))
      this.clampImage(image)
      this.updateSelectedSize()
    }

    captureState() {
      return this.children.list.filter((item) => item.getData?.('sceneImage')).map((image) => ({ image, x: image.x, y: image.y, scaleX: image.scaleX, scaleY: image.scaleY }))
    }

    pushUndo() {
      this.undoStack.push(this.captureState())
      if (this.undoStack.length > 100) this.undoStack.shift()
      this.redoStack = []
    }

    applyState(state) {
      const keep = new Set(state.map((item) => item.image))
      this.children.list.filter((item) => item.getData?.('sceneImage')).forEach((item) => item.setVisible(keep.has(item)))
      state.forEach(({ image, x, y, scaleX, scaleY }) => image.active && image.setVisible(true).setPosition(x, y).setScale(scaleX, scaleY))
      this.selectedObject = null
    }

    undo() {
      if (!this.undoStack.length) return
      this.redoStack.push(this.captureState())
      this.applyState(this.undoStack.pop())
    }

    redo() {
      if (!this.redoStack.length) return
      this.undoStack.push(this.captureState())
      this.applyState(this.redoStack.pop())
    }

    changeDefaultSize(amount) {
      this.defaultImageSize = Phaser.Math.Clamp(Math.round((this.defaultImageSize + amount) * 100) / 100, 0.1, 0.7)
      localStorage.setItem(`artifearcia:${this.scene.key}:default-size`, String(this.defaultImageSize))
      this.updateSizeLabel()
    }

    updateSizeLabel() {
      this.sizeLabel.setText(`NEW IMAGE SIZE  ${Math.round(this.defaultImageSize * 100)}%`)
    }

    restoreScene() {
      try {
        const stored = JSON.parse(localStorage.getItem(`artifearcia:${this.scene.key}:objects`) || '[]')
        stored.forEach((item) => {
          if (!this.textures.exists(item.texture)) return
          const image = this.add.image(item.x, item.y, item.texture).setScale(item.scale)
            .setDepth(10).setData('sceneImage', true).setInteractive({ useHandCursor: true })
          this.input.setDraggable(image)
        })
      } catch {
        localStorage.removeItem(`artifearcia:${this.scene.key}:objects`)
      }
    }

    saveScene() {
      const objects = this.children.list.filter((item) => item.getData?.('sceneImage') && item.visible)
        .map((item) => ({ texture: item.texture.key, x: item.x, y: item.y, scale: item.scaleX }))
      localStorage.setItem(`artifearcia:${this.scene.key}:objects`, JSON.stringify(objects))
      this.scene.start('StartScene')
    }

    toggleAssetPanel() {
      this.assetPanelOpen = !this.assetPanelOpen
      this.assetPanel.setVisible(this.assetPanelOpen)
      this.assetTitle.setVisible(this.assetPanelOpen)
      this.assetRows.forEach(({ thumbnail, label, hit }) => {
        thumbnail.setVisible(this.assetPanelOpen)
        label.setVisible(this.assetPanelOpen)
        hit.setVisible(this.assetPanelOpen)
      })
      this.layoutAssetPanel(this.scale.width, this.scale.height)
    }

    layoutAssetPanel(width, height) {
      if (!this.assetPanelOpen) return
      const panelWidth = Math.min(280, width * 0.34)
      const panelX = width - panelWidth - 18
      const panelY = 62
      const rowHeight = 68
      const panelHeight = Math.min(height - 90, Math.max(100, this.assetRows.length * rowHeight + 54))
      const visibleRows = Math.max(1, Math.floor((panelHeight - 54) / rowHeight))
      this.assetScrollStart = Phaser.Math.Clamp(this.assetScrollStart, 0, Math.max(0, this.assetRows.length - visibleRows))
      this.assetPanel.clear().fillStyle(0x171717, 0.94).fillRoundedRect(panelX, panelY, panelWidth, panelHeight, 14)
      this.assetTitle.setText(`SCENE ASSETS (${this.assetRows.length})`).setPosition(panelX + 14, panelY + 12)
      this.assetRows.forEach(({ thumbnail, label, hit }, index) => {
        const row = index - this.assetScrollStart
        const y = panelY + 52 + row * rowHeight
        const shown = row >= 0 && row < visibleRows
        thumbnail.setVisible(shown).setPosition(panelX + 38, y + 24)
        label.setVisible(shown).setPosition(panelX + 76, y + 4).setWordWrapWidth(panelWidth - 90)
        hit.setVisible(shown).setPosition(panelX + panelWidth / 2, y + rowHeight / 2).setSize(panelWidth - 12, rowHeight)
      })
    }

    addCatalogAsset(index, x = this.scale.width * 0.5, y = this.scale.height * 0.55) {
      this.pushUndo()
      const image = this.add.image(x, y, `${this.scene.key}-asset-${index}`)
        .setDepth(10).setData('sceneImage', true).setInteractive({ useHandCursor: true })
      const maxSize = Math.min(this.scale.width, this.scale.height) * this.defaultImageSize
      image.setScale(Math.min(this.scale.width / image.width, this.scale.height / image.height, maxSize / Math.max(image.width, image.height)))
      this.input.setDraggable(image)
      this.clampImage(image)
      this.selectedObject = image
      this.updateSelectedSize()
    }
  }
}
