export function getMarkedGroundAreas(levelData, width, height, preserveAspect = false) {
  const source = levelData?.groundAreas || []
  if (!source.length) return []
  const layout = preserveAspect ? getEditorLayoutTransform(levelData, width, height) : null
  const scaleX = layout?.scale ?? width / levelData.width
  const scaleY = layout?.scale ?? height / levelData.height
  const offsetX = layout?.offsetX ?? 0
  const offsetY = layout?.offsetY ?? 0
  return source.map(mark => ({
    left: Math.min(mark.x1, mark.x2) * scaleX + offsetX,
    right: Math.max(mark.x1, mark.x2) * scaleX + offsetX,
    y: mark.y * scaleY + offsetY,
    active: true,
    marked: true,
  })).filter(area => area.right - area.left >= 12)
}

export function getEditorLayoutTransform(levelData, width, height) {
  const scale = Math.min(width / levelData.width, height / levelData.height)
  return {
    scale,
    offsetX: (width - levelData.width * scale) / 2,
    offsetY: (height - levelData.height * scale) / 2,
  }
}

export function mapEditorImage(item, levelData, width, height) {
  const layout = getEditorLayoutTransform(levelData, width, height)
  return {
    x: item.x * layout.scale + layout.offsetX,
    y: item.y * layout.scale + layout.offsetY,
    scaleX: item.scaleX * layout.scale,
    scaleY: item.scaleY * layout.scale,
  }
}

export function setActorFeetOrigin(sprite, animationKey) {
  const isVillain = /(?:ai|villain)/i.test(animationKey)
  return sprite.setOrigin(0.5, isVillain ? 222 / 256 : 218 / 256)
}
