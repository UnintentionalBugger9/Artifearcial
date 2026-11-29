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
  return scene.add.text(x, y, 'ENTER  →', {
    fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '16px', color: '#ffffff',
    padding: { left: 8, right: 8, top: 6, bottom: 6 },
    shadow: { offsetX: 0, offsetY: 2, color: '#000000', blur: 5, fill: true },
  }).setInteractive({ useHandCursor: true }).on('pointerdown', (_pointer, _x, _y, event) => {
    event.stopPropagation()
    callback()
  }).setDepth(52)
}

export function showBlurredMessage(scene, message, { onContinue, onRetry, onQuit } = {}) {
  scene.messageOverlay?.forEach(object => object.destroy())
  const { width, height } = scene.levelData?.width && scene.levelData?.height
    ? { width: 1100, height: 620 }
    : { width: scene.scale.width, height: scene.scale.height }
  const objects = []
  const add = object => { objects.push(object); return object }
  const data = scene.levelData
  if (data?.snapshot?.length) data.snapshot.forEach((item, index) => {
    if (!scene.textures.exists(item.texture)) return
    const transform = mapEditorImage(item, data, width, height)
    const image = blurDialogueBackdrop(scene.add.image(transform.x, transform.y, item.texture)
      .setScale(transform.scaleX, transform.scaleY).setDepth(150 + index))
    if (item.crop) image.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
    add(image)
  })
  add(scene.add.rectangle(0, 0, width, height, 0x08090d, 0.52).setOrigin(0).setDepth(180))
  add(scene.add.text(width / 2, height * 0.38, message, {
    fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '27px', color: '#ffffff', align: 'center',
    wordWrap: { width: width * 0.76 }, lineSpacing: 7, shadow: { offsetX: 0, offsetY: 2, color: '#000000', blur: 5, fill: true },
  }).setOrigin(0.5).setDepth(181))
  const finish = callback => {
    scene.clearMessageOverlay?.()
    callback?.()
  }
  if (onContinue) {
    const continueMessage = () => {
      scene.input.keyboard.off('keydown-ENTER', continueMessage)
      finish(onContinue)
    }
    add(scene.add.text(width / 2, height * 0.62, 'ENTER  →', {
      fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '17px', color: '#ffffff', padding: 8,
    }).setOrigin(0.5).setDepth(182).setInteractive({ useHandCursor: true }).on('pointerdown', continueMessage))
    scene.input.keyboard.once('keydown-ENTER', continueMessage)
  }
  if (onRetry) {
    const addButton = (label, x, callback) => add(scene.add.text(x, height * 0.61, label, {
      fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '18px', color: '#ffffff', backgroundColor: '#222222', padding: { left: 24, right: 24, top: 11, bottom: 11 },
    }).setOrigin(0.5).setDepth(182).setInteractive({ useHandCursor: true }).on('pointerdown', () => finish(callback)))
    addButton('RETRY', width / 2 - 80, onRetry)
    addButton('QUIT', width / 2 + 80, onQuit || (() => scene.scene.start('StartScene')))
  }
  scene.messageOverlay = objects
  scene.clearMessageOverlay = () => {
    scene.messageOverlay?.forEach(object => object.destroy())
    scene.messageOverlay = null
  }
  return scene.messageOverlay
}
