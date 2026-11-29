import Phaser from 'phaser'
import { SCENE_ASSETS } from './sceneAssets.generated.js'
import { DEFAULT_SCENE_LAYOUTS, DEFAULT_SCENE_SIZE } from './defaultSceneLayouts.js'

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

    init(data) { this.entryData = data || {} }

    preload() {
      if (!this.textures.exists(this.backgroundKey)) this.load.image(this.backgroundKey, backgroundPath)
      this.assetList.forEach((asset, index) => {
        const key = `${this.scene.key}-asset-${index}`
        if (!this.textures.exists(key)) this.load.image(key, asset.url)
      })
      sceneContent?.preload?.(this)
    }

    create() {
      this.background = this.add.image(0, 0, this.backgroundKey).setOrigin(0.5)
      this.background.setData('cropRect', { x: 0, y: 0, width: this.background.width, height: this.background.height })
      this.backgroundStretchX = 1
      this.backgroundStretchY = 1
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
      this.defaultImageSize = Number(localStorage.getItem(`artifearcia:${this.scene.key}:default-size`)) || DEFAULT_SCENE_LAYOUTS[this.scene.key]?.defaultSize || 0.34
      this.gridSize = 32
      this.gridOn = false
      this.grid = this.add.graphics().setDepth(5)
      this.groundMode = false
      this.groundMarkers = []
      this.groundMarkerSize = { width: this.scale.width, height: this.scale.height }
      this.groundEdit = null
      this.groundMarkerGraphics = this.add.graphics().setDepth(900)
      this.groundPreview = this.add.graphics().setDepth(901)
      this.groundModeButton = this.add.text(26, 70, 'MARK GROUND', {
        fontFamily: FONT, fontSize: '14px', color: '#ffffff', backgroundColor: '#15736d', padding: 8,
      }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.groundModeButton.on('pointerdown', () => {
        this.groundMode = !this.groundMode
        this.groundModeButton.setText(this.groundMode ? 'GROUND MODE: ON' : 'MARK GROUND')
        this.dropHint.setText(this.groundMode ? 'Drag to add ground · drag a line to move · drag an endpoint to resize · Shift-click to remove' : 'Drop image files to add movable objects')
        this.groundPreview.clear()
      })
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
      this.editBackgroundButton = this.add.text(26, 282, 'EDIT BACKGROUND', { fontFamily: FONT, fontSize: '13px', color: '#fff', backgroundColor: '#5434bb', padding: 8 }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.editBackgroundButton.on('pointerdown', () => { this.selectedObject = this.background; this.selectedIsBackground = true; this.updateSelectedSize() })
      this.duplicateButton = this.add.text(26, 322, 'DUPLICATE', { fontFamily: FONT, fontSize: '13px', color: '#fff', backgroundColor: '#00000099', padding: 8 }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.duplicateButton.on('pointerdown', () => this.duplicateSelected())
      this.widthLabel = this.add.text(26, 364, 'WIDTH', { fontFamily: FONT, fontSize: '12px', color: '#fff', backgroundColor: '#00000099', padding: 7 }).setDepth(1000)
      this.widthDown = this.add.text(94, 364, '−', { fontFamily: FONT, fontSize: '15px', color: '#fff', backgroundColor: '#00000099', padding: 7 }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.widthUp = this.add.text(130, 364, '+', { fontFamily: FONT, fontSize: '15px', color: '#fff', backgroundColor: '#00000099', padding: 7 }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.heightLabel = this.add.text(26, 404, 'HEIGHT', { fontFamily: FONT, fontSize: '12px', color: '#fff', backgroundColor: '#00000099', padding: 7 }).setDepth(1000)
      this.heightDown = this.add.text(94, 404, '−', { fontFamily: FONT, fontSize: '15px', color: '#fff', backgroundColor: '#00000099', padding: 7 }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.heightUp = this.add.text(130, 404, '+', { fontFamily: FONT, fontSize: '15px', color: '#fff', backgroundColor: '#00000099', padding: 7 }).setInteractive({ useHandCursor: true }).setDepth(1000)
      this.widthDown.on('pointerdown', () => this.stretchSelected('x', 0.9))
      this.widthUp.on('pointerdown', () => this.stretchSelected('x', 1.1))
      this.heightDown.on('pointerdown', () => this.stretchSelected('y', 0.9))
      this.heightUp.on('pointerdown', () => this.stretchSelected('y', 1.1))
      this.cropButtons = [
        ['CROP L', 'left'], ['CROP R', 'right'], ['CROP T', 'top'], ['CROP B', 'bottom'], ['RESET CROP', 'reset'],
      ].map(([label, side]) => {
        const button = this.add.text(26, 0, label, { fontFamily: FONT, fontSize: '12px', color: '#fff', backgroundColor: '#00000099', padding: 7 }).setInteractive({ useHandCursor: true }).setDepth(1000)
        button.on('pointerdown', () => this.cropSelected(side))
        return button
      })
      this.selectedObject = null

      this.input.on('gameobjectdown', (_pointer, gameObject) => {
        if (gameObject.getData('sceneImage')) {
          this.selectedObject = gameObject
          this.selectedIsBackground = false
          this.updateSelectedSize()
        }
      })
      this.input.on('pointerdown', (pointer, currentlyOver) => {
        if (this.groundMode) {
          const overUi = currentlyOver?.some(object => !object.getData?.('sceneImage') && object !== this.background)
          if (overUi) return
          if (pointer.event?.shiftKey) {
            const nearest = this.groundMarkers.findIndex(mark => pointer.x >= Math.min(mark.x1, mark.x2) - 16 && pointer.x <= Math.max(mark.x1, mark.x2) + 16 && Math.abs(pointer.y - mark.y) < 18)
            if (nearest >= 0) { this.pushUndo(); this.groundMarkers.splice(nearest, 1); this.drawGroundMarkers() }
            return
          }
          const markerIndex = this.groundMarkers.findIndex(mark => pointer.x >= Math.min(mark.x1, mark.x2) - 12 && pointer.x <= Math.max(mark.x1, mark.x2) + 12 && Math.abs(pointer.y - mark.y) < 16)
          if (markerIndex >= 0) {
            const mark = this.groundMarkers[markerIndex]
            const endpoint = Math.abs(pointer.x - mark.x1) < 16 ? 'left' : Math.abs(pointer.x - mark.x2) < 16 ? 'right' : 'move'
            this.pushUndo()
            this.groundEdit = { markerIndex, endpoint, pointerId: pointer.id, startX: pointer.x, startY: pointer.y, original: { ...mark } }
            return
          }
          this.groundDragStart = { x: pointer.x, y: pointer.y, pointerId: pointer.id }
          this.drawGroundPreview(pointer.x)
          return
        }
        if (this.pendingAsset === undefined || currentlyOver?.length) return
        this.addCatalogAsset(this.pendingAsset, pointer.x, pointer.y)
        this.pendingAsset = undefined
        this.dropHint.setText('Drop image files to add movable objects')
      })
      this.input.on('pointermove', pointer => {
        if (this.groundMode && this.groundEdit?.pointerId === pointer.id) {
          const edit = this.groundEdit, original = edit.original
          const mark = this.groundMarkers[edit.markerIndex]
          if (edit.endpoint === 'move') {
            const dx = Phaser.Math.Clamp(pointer.x - edit.startX, -original.x1, this.scale.width - original.x2)
            const dy = Phaser.Math.Clamp(pointer.y - edit.startY, -original.y, this.scale.height - original.y)
            mark.x1 = original.x1 + dx; mark.x2 = original.x2 + dx; mark.y = original.y + dy
          } else if (edit.endpoint === 'left') {
            mark.x1 = Phaser.Math.Clamp(pointer.x, 0, mark.x2 - 24); mark.y = Phaser.Math.Clamp(pointer.y, 0, this.scale.height)
          } else {
            mark.x2 = Phaser.Math.Clamp(pointer.x, mark.x1 + 24, this.scale.width); mark.y = Phaser.Math.Clamp(pointer.y, 0, this.scale.height)
          }
          this.drawGroundMarkers()
          return
        }
        if (this.groundMode && this.groundDragStart?.pointerId === pointer.id) this.drawGroundPreview(pointer.x)
      })
      this.input.on('pointerup', pointer => {
        if (this.groundEdit?.pointerId === pointer.id) {
          this.groundEdit = null
          this.groundMarkerSize = { width: this.scale.width, height: this.scale.height }
          this.drawGroundMarkers()
          return
        }
        if (!this.groundMode || !this.groundDragStart) return
        const start = this.groundDragStart
        this.groundDragStart = null; this.groundPreview.clear()
        const x1 = Math.min(start.x, pointer.x), x2 = Math.max(start.x, pointer.x)
        if (x2 - x1 < 24) return
        this.pushUndo()
        this.groundMarkers.push({ x1, x2, y: start.y })
        this.groundMarkerSize = { width: this.scale.width, height: this.scale.height }
        this.drawGroundMarkers()
      })
      this.input.on('dragstart', (_pointer, gameObject) => {
        if (this.groundMode) return
        if (gameObject.getData('sceneImage')) this.pushUndo()
      })
      this.input.on('drag', (_pointer, gameObject, dragX, dragY) => {
        if (this.groundMode) return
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
      this.input.keyboard.on('keydown-D', (event) => {
        if (event.ctrlKey || event.metaKey) { event.preventDefault(); this.duplicateSelected() }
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
        object.setScale(fitScale).setData('sceneImage', true).setData('assetName', file.name.replace(/\.[^.]+$/, '')).setInteractive({ useHandCursor: true })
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
      this.resizeGroundMarkers(width, height)
      const scale = Math.max(width / this.background.width, height / this.background.height)
      this.background.setScale(scale).setPosition(width / 2, height / 2)
      this.background.setScale(scale * this.backgroundStretchX, scale * this.backgroundStretchY)
      this.menuButton.setPosition(26, 24)
      this.groundModeButton.setPosition(26, 70)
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
      this.drawGroundMarkers()
      sceneContent?.layout?.(this, width, height)
    }

    resizeGroundMarkers(width, height) {
      const previous = this.groundMarkerSize
      if (!previous?.width || !previous?.height || (previous.width === width && previous.height === height)) return
      const sx = width / previous.width, sy = height / previous.height
      this.groundMarkers = this.groundMarkers.map(mark => ({ x1: mark.x1 * sx, x2: mark.x2 * sx, y: mark.y * sy }))
      this.groundMarkerSize = { width, height }
    }

    drawGroundPreview(pointerX) {
      if (!this.groundDragStart) return
      this.groundPreview.clear().lineStyle(8, 0x6bf5d4, 0.95)
        .lineBetween(this.groundDragStart.x, this.groundDragStart.y, pointerX, this.groundDragStart.y)
      this.groundPreview.fillStyle(0xffffff, 0.95).fillCircle(this.groundDragStart.x, this.groundDragStart.y, 6)
        .fillCircle(pointerX, this.groundDragStart.y, 6)
    }

    drawGroundMarkers() {
      if (!this.groundMarkerGraphics || !this.groundModeButton) return
      this.groundMarkerGraphics.clear()
      if (!this.groundMarkers.length) return
      this.groundMarkerGraphics.lineStyle(7, 0x30e0bd, 0.9).fillStyle(0x30e0bd, 0.95)
      this.groundMarkers.forEach(mark => {
        this.groundMarkerGraphics.lineBetween(mark.x1, mark.y, mark.x2, mark.y)
        this.groundMarkerGraphics.fillCircle(mark.x1, mark.y, 6).fillCircle(mark.x2, mark.y, 6)
      })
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

    stretchSelected(axis, multiplier) {
      if (!this.selectedObject?.active) return
      this.pushUndo()
      if (this.selectedIsBackground) {
        if (axis === 'x') this.backgroundStretchX *= multiplier
        else this.backgroundStretchY *= multiplier
        this.layout()
      } else if (axis === 'x') this.selectedObject.setScale(this.selectedObject.scaleX * multiplier, this.selectedObject.scaleY)
      else this.selectedObject.setScale(this.selectedObject.scaleX, this.selectedObject.scaleY * multiplier)
      this.updateSelectedSize()
    }

    duplicateSelected() {
      if (!this.selectedObject?.active || this.selectedIsBackground) return
      this.pushUndo()
      const source = this.selectedObject
      const copy = this.add.image(source.x + 24, source.y + 24, source.texture.key)
        .setDepth(10).setScale(source.scaleX, source.scaleY)
        .setData('sceneImage', true).setData('cropRect', source.getData('cropRect'))
        .setInteractive({ useHandCursor: true })
      this.input.setDraggable(copy)
      this.clampImage(copy)
      this.selectedObject = copy
      this.selectedIsBackground = false
      this.updateSelectedSize()
    }

    cropSelected(edge) {
      if (!this.selectedObject?.active) return
      this.pushUndo()
      const image = this.selectedObject
      const crop = { ...(image.getData('cropRect') || { x: 0, y: 0, width: image.width, height: image.height }) }
      const dx = image.width * 0.05
      const dy = image.height * 0.05
      if (edge === 'reset') Object.assign(crop, { x: 0, y: 0, width: image.width, height: image.height })
      else if (edge === 'left' && crop.width > dx * 2) { crop.x += dx; crop.width -= dx }
      else if (edge === 'right' && crop.width > dx * 2) crop.width -= dx
      else if (edge === 'top' && crop.height > dy * 2) { crop.y += dy; crop.height -= dy }
      else if (edge === 'bottom' && crop.height > dy * 2) crop.height -= dy
      image.setData('cropRect', crop).setCrop(crop.x, crop.y, crop.width, crop.height)
      this.layout()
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
      const state = this.children.list.filter((item) => item.getData?.('sceneImage')).map((image) => ({ image, x: image.x, y: image.y, scaleX: image.scaleX, scaleY: image.scaleY }))
      state.groundMarkers = this.groundMarkers.map(mark => ({ ...mark }))
      state.groundMarkerSize = { ...this.groundMarkerSize }
      return state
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
      this.groundMarkers = (state.groundMarkers || []).map(mark => ({ ...mark }))
      this.groundMarkerSize = { ...(state.groundMarkerSize || { width: this.scale.width, height: this.scale.height }) }
      this.resizeGroundMarkers(this.scale.width, this.scale.height)
      this.drawGroundMarkers()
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
      const fallback = DEFAULT_SCENE_LAYOUTS[this.scene.key]
      let stored = []
      try {
        const parsed = JSON.parse(localStorage.getItem(`artifearcia:${this.scene.key}:objects`) || 'null')
        if (Array.isArray(parsed) && parsed.length) stored = parsed
      } catch {
        localStorage.removeItem(`artifearcia:${this.scene.key}:objects`)
      }
      const usingDefaultObjects = !stored.length && Boolean(fallback?.objects?.length)
      const items = usingDefaultObjects ? fallback.objects : stored
      const sx = usingDefaultObjects ? this.scale.width / DEFAULT_SCENE_SIZE.width : 1
      const sy = usingDefaultObjects ? this.scale.height / DEFAULT_SCENE_SIZE.height : 1
      items.forEach((item) => {
        if (!this.textures.exists(item.texture)) return
        const scaleX = (item.scaleX ?? item.scale ?? 1) * sx
        const scaleY = (item.scaleY ?? item.scale ?? 1) * sy
        const match = item.texture.match(new RegExp(`^${this.scene.key}-asset-(\\d+)$`))
        const assetName = item.assetName || (match ? this.assetList[Number(match[1])]?.name : '') || ''
        const image = this.add.image(item.x * sx, item.y * sy, item.texture).setScale(scaleX, scaleY)
          .setDepth(10).setData('sceneImage', true).setData('assetName', assetName)
          .setInteractive({ useHandCursor: true })
        this.input.setDraggable(image)
      })
      try {
        const savedGround = JSON.parse(localStorage.getItem(`artifearcia:${this.scene.key}:ground`) || 'null')
        const savedMarkers = Array.isArray(savedGround) ? savedGround : savedGround?.markers || []
        if (savedMarkers.length) {
          this.groundMarkers = savedMarkers
          this.groundMarkerSize = Array.isArray(savedGround) ? { width: this.scale.width, height: this.scale.height } : savedGround.size
        } else if (fallback?.ground?.length) {
          this.groundMarkers = fallback.ground.map((mark) => ({ ...mark }))
          this.groundMarkerSize = { ...DEFAULT_SCENE_SIZE }
        }
        this.resizeGroundMarkers(this.scale.width, this.scale.height)
        this.drawGroundMarkers()
      } catch {
        localStorage.removeItem(`artifearcia:${this.scene.key}:ground`)
      }
    }

    saveScene() {
      const objects = this.children.list.filter((item) => item.getData?.('sceneImage') && item.visible)
        .map((item) => ({ texture: item.texture.key, x: item.x, y: item.y, scale: item.scaleX, scaleX: item.scaleX, scaleY: item.scaleY }))
      localStorage.setItem(`artifearcia:${this.scene.key}:objects`, JSON.stringify(objects))
      localStorage.setItem(`artifearcia:${this.scene.key}:ground`, JSON.stringify({ markers: this.groundMarkers, size: { width: this.scale.width, height: this.scale.height } }))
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
