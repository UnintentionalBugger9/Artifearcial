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
