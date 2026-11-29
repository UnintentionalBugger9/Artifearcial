// Match visible head-to-feet height, not the differently padded sheet rectangles.
export function actorFrameStyle(key, idleSize = 145) {
  const villain = /(?:ai|villain)/i.test(key)
  if (/mc-(?:attack|absorb)$/.test(key)) return { size: idleSize * 178 / 215, originY: 236 / 256 }
  if (/^(?:ai-attack|s6-ai-sword)$/.test(key)) return { size: idleSize * 512 / 256 * 188 / 176, originY: 481 / 512 }
  return { size: idleSize, originY: (villain ? 223 : 218) / 256 }
}

export function animateActor(scene, actor, key, duration = 0, idleSize = 145) {
  const { size, originY } = actorFrameStyle(key, idleSize)
  actor.sprite.setOrigin(0.5, originY).play(key, true).setDisplaySize(size, size)
  if (duration) actor.locked = scene.time.now + duration
}
