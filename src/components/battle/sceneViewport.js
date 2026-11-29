import { blurDialogueBackdrop } from './dialogueFx.js'

export function fitSceneCamera(scene, width, height, backgroundColor) {
  const zoom = Math.min(scene.scale.width / width, scene.scale.height / height)
  scene.visibleWorldWidth = scene.scale.width / zoom
  scene.visibleWorldHeight = scene.scale.height / zoom
  scene.cameras.main.setViewport(0, 0, scene.scale.width, scene.scale.height)
    .setZoom(zoom).centerOn(width / 2, height / 2).setBackgroundColor(backgroundColor)
}

export function addSceneMarginBackdrop(scene, levelData, width, height, container = null) {
  const background = levelData?.snapshot?.[0]
  if (!background || !scene.textures.exists(background.texture)) return null
  const image = scene.add.image(width / 2, height / 2, background.texture)
    .setDepth(-20)
    .setScale(Math.max(scene.visibleWorldWidth / scene.textures.get(background.texture).getSourceImage().width,
      scene.visibleWorldHeight / scene.textures.get(background.texture).getSourceImage().height))
    .setAlpha(0.58)
  blurDialogueBackdrop(image)
  container?.add(image)
  return image
}
