import { mapEditorImage } from './groundAreas.js'

export function blurDialogueBackdrop(image) {
  if (!image?.enableFilters || !image.scene?.game?.renderer?.gl) return image
  try {
    image.enableFilters().filters.external.addBlur(0, 2.4, 2.4, 0.9, 0xffffff, 3)
  } catch {
    // The dialogue layout remains readable if the active renderer has no blur support.
  }
  return image
}

export function createDialogueShade(scene, width, height) {
  return scene.add.zone(width / 2, height - 94, width, 188).setDepth(50)
}

export function createDialoguePortrait(scene, key, height, depth = 51) {
  return scene.add.image(126, height, key).setOrigin(0.5, 1).setScale(0.58).setDepth(depth)
}

export function createDialogueContinue(scene, x, y, callback) {
  return scene.add.text(x, y, 'ENTER  \u2192', {
    fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '16px', color: '#ffffff',
    padding: { left: 8, right: 8, top: 6, bottom: 6 },
    shadow: { offsetX: 0, offsetY: 2, color: '#000000', blur: 5, fill: true },
  }).setInteractive({ useHandCursor: true }).on('pointerdown', (_pointer, _x, _y, event) => {
    event.stopPropagation()
    callback()
  }).setDepth(52)
}

export function showBlurredMessage(scene, message, { onContinue, onRetry, onQuit } = {}) {
  scene.clearMessageOverlay?.()
  scene.clearView?.()
  const previousPhase = scene.phase
  scene.phase = 'message'
  scene.nextDialogue = null
  const width = 1100, height = 620
  const liveBattle = Boolean(scene.player?.sprite?.active)
  const blurred = []
  const animations = []
  if (liveBattle) {
    for (const object of [...scene.children.list]) {
      if (!object.active || !object.visible) continue
      if (object.anims?.isPlaying && !object.anims.isPaused) {
        object.anims.pause()
        animations.push(object.anims)
      }
      if (!object.enableFilters || !scene.game.renderer?.gl) continue
      try {
        const filters = object.enableFilters().filters.external
        blurred.push({ filters, filter: filters.addBlur(0, 2.4, 2.4, 0.9, 0xffffff, 3) })
      } catch { /* The shade still provides contrast without WebGL filters. */ }
    }
  }
  const overlay = scene.add.container().setDepth(2000)
  const add = object => { overlay.add(object); return object }
  const data = scene.levelData
  const coverWidth = Math.max(width, scene.visibleWorldWidth || width)
  const coverHeight = Math.max(height, scene.visibleWorldHeight || height)
  if (!liveBattle) {
    add(scene.add.rectangle(width / 2, height / 2, coverWidth, coverHeight, 0x08090d))
    data?.snapshot?.forEach(item => {
      if (!scene.textures.exists(item.texture)) return
      const transform = mapEditorImage(item, data, width, height)
      const image = blurDialogueBackdrop(scene.add.image(transform.x, transform.y, item.texture)
        .setScale(transform.scaleX, transform.scaleY))
      if (item.crop) image.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
      add(image)
    })
  }
  add(scene.add.rectangle(width / 2, height / 2, coverWidth, coverHeight, 0x08090d, 0.42)
    .setInteractive().on('pointerdown', (_pointer, _x, _y, event) => event.stopPropagation()))
  add(scene.add.text(width / 2, height * 0.38, message, {
    fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '27px', color: '#ffffff', align: 'center',
    wordWrap: { width: width * 0.76 }, lineSpacing: 7,
    shadow: { offsetX: 0, offsetY: 2, color: '#000000', blur: 5, fill: true },
  }).setOrigin(0.5))
  const timeScale = scene.time.timeScale, tweenScale = scene.tweens.timeScale
  scene.time.timeScale = 0
  scene.tweens.timeScale = 0
  let closed = false
  const cleanup = () => {
    if (closed) return
    closed = true
    scene.input.keyboard.off('keydown-ENTER', continueMessage)
    scene.events.off('shutdown', cleanup)
    overlay.destroy(true)
    blurred.forEach(({ filters, filter }) => { if (filters.list?.includes(filter)) filters.remove(filter) })
    animations.forEach(animation => { if (animation.parent?.active) animation.resume() })
    scene.clearMessageOverlay = null
    scene.time.timeScale = timeScale
    scene.tweens.timeScale = tweenScale
  }
  const finish = callback => {
    if (closed) return
    cleanup()
    scene.phase = previousPhase
    callback?.()
  }
  const continueMessage = event => {
    if (!event?.repeat) finish(onContinue)
  }
  const button = (label, x, callback) => add(scene.add.text(x, height * 0.62, label, {
    fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '18px', color: '#ffffff',
    padding: { left: 24, right: 24, top: 11, bottom: 11 },
  }).setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', (_pointer, _x, _y, event) => {
    event.stopPropagation()
    finish(callback)
  }))
  if (onContinue) {
    button('ENTER  \u2192', width / 2, onContinue)
    scene.input.keyboard.on('keydown-ENTER', continueMessage)
  }
  if (onRetry) {
    button('RETRY', width / 2 - 80, onRetry)
    button('QUIT', width / 2 + 80, onQuit || (() => scene.scene.start('StartScene')))
  }
  scene.clearMessageOverlay = cleanup
  scene.events.once('shutdown', cleanup)
  return overlay
}
