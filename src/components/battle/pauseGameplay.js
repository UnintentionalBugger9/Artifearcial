// Pause animations and timers as well as the movement gated by the scene phase.
export function pauseGameplay(scene, { grayscale = false } = {}) {
  const started = scene.time.now
  const timeScale = scene.time.timeScale, tweenScale = scene.tweens.timeScale
  const canvas = scene.game?.canvas, filter = canvas?.style.filter || ''
  const animations = []
  const visit = object => {
    if (object.anims?.isPlaying && !object.anims.isPaused) { object.anims.pause(); animations.push(object.anims) }
    for (const child of object.list || []) visit(child)
  }
  for (const object of scene.children?.list || []) visit(object)
  const deadlines = []
  for (const object of [scene, scene.player, scene.ai, ...(scene.projectiles || []), ...(scene.shurikenShots || []), ...(scene.aiBubbleShots || [])]) {
    if (!object) continue
    for (const [key, value] of Object.entries(object)) {
      if (/(?:Until|Ready|At|Hold|Held)$|^(?:nextAI|locked|stunned|expires|life)$/.test(key) && Number.isFinite(value) && value > 0) deadlines.push({ object, key, value })
    }
  }
  scene.time.timeScale = 0; scene.tweens.timeScale = 0
  if (grayscale && canvas) canvas.style.filter = `${filter} grayscale(1)`.trim()
  let resumed = false
  return () => {
    if (resumed) return
    resumed = true
    const elapsed = scene.time.now - started
    for (const { object, key, value } of deadlines) if (object[key] === value) object[key] += elapsed
    scene.time.timeScale = timeScale; scene.tweens.timeScale = tweenScale
    for (const animation of animations) if (animation.parent?.active) animation.resume()
    if (grayscale && canvas) canvas.style.filter = filter
  }
}
