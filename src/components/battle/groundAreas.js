export function getMarkedGroundAreas(levelData, width, height, preserveAspect = false) {
  const source = levelData?.groundAreas || []
  if (!source.length) return []
  const layout = preserveAspect ? getEditorLayoutTransform(levelData, width, height) : null
  const scaleX = layout?.scaleX ?? width / levelData.width
  const scaleY = layout?.scaleY ?? height / levelData.height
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
  return {
    scaleX: width / levelData.width,
    scaleY: height / levelData.height,
    offsetX: 0,
    offsetY: 0,
  }
}

export function mapEditorImage(item, levelData, width, height) {
  const layout = getEditorLayoutTransform(levelData, width, height)
  return {
    x: item.x * layout.scaleX + layout.offsetX,
    y: item.y * layout.scaleY + layout.offsetY,
    scaleX: item.scaleX * layout.scaleX,
    scaleY: item.scaleY * layout.scaleY,
  }
}

export function setActorFeetOrigin(sprite, animationKey) {
  const isVillain = /(?:ai|villain)/i.test(animationKey)
  return sprite.setOrigin(0.5, isVillain ? 222 / 256 : 218 / 256)
}
