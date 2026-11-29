import { playElementEffect } from './sceneEffects.js'
import { pauseGameplay } from './pauseGameplay.js'
import { strokeTouchesBox } from './strokeHit.js'

export function installPowerCanvas(scene) {
  scene.aiFrozenUntil = 0
  let stroke = null, ink = null, shade = null, power, ready = 0, resume = null, prevPhase = 'battle'
  const point = p => scene.cameras.main.getWorldPoint(p.x, p.y)
  const restore = () => {
    ink?.destroy(); shade?.destroy(); ink = null; shade = null
    resume?.(); resume = null
  }
  scene.cancelPowerCanvas = () => { if (scene.phase === 'power-canvas') { restore(); stroke = null; scene.phase = prevPhase } }
  scene.input.keyboard.on('keydown-C', event => {
    if (event.repeat || (scene.phase !== 'battle' && scene.phase !== 'exit-walk') || scene.time.now < ready) return
    power = scene.activeAbility
    prevPhase = scene.phase
    scene.phase = 'power-canvas'; stroke = []
    resume = pauseGameplay(scene, { grayscale: true })
    shade = scene.add.rectangle(550, 310, 1100, 620, 0x000000, 0.35).setDepth(300)
    ink = scene.add.graphics().setDepth(301)
  })
  scene.input.on('pointerdown', p => {
    if (scene.phase !== 'power-canvas') return
    const start = point(p)
    stroke = [start]
    ink.fillStyle(0xffffff, 0.9).fillCircle(start.x, start.y, 2)
  })
  scene.input.on('pointermove', p => {
    if (scene.phase !== 'power-canvas' || !p.isDown || !stroke.length) return
    const end = point(p), start = stroke.at(-1)
    ink.lineStyle(4, 0xffffff, 0.9).lineBetween(start.x, start.y, end.x, end.y)
    stroke.push(end)
  })
  const castStroke = () => {
    if (scene.phase !== 'power-canvas' || !stroke.length) return
    restore(); scene.phase = prevPhase; ready = scene.time.now + 1400
    const end = stroke.at(-1), ai = scene.ai
    if (power === 'earth' && scene.eraseDrawnGround) { scene.eraseDrawnGround(stroke); return }
    if (power === 'wind' && scene.tryWindLeaf?.(stroke)) return
    playElementEffect(scene, power, power === 'ice' ? 'freeze' : 'draw', end.x, end.y, { lifespan: 2000, depth: 35 })
    if (!ai || prevPhase === 'exit-walk') {
      for (const shot of scene.projectiles || []) if (shot.image && Math.hypot(shot.image.x - end.x, shot.image.y - end.y) < 160) scene.resetProjectile?.(shot)
      return
    }
    const touches = strokeTouchesBox(stroke, ai.x - 130, ai.y - 210, ai.x + 130, ai.y + 90)
    if (!touches) return
    if (power === 'wind') {
      ai.windFallFrom = ai.y
      ai.windPeakY = ai.y
      const dx = end.x - stroke[0].x || scene.player.face, dy = end.y - stroke[0].y
      const length = Math.hypot(dx, dy)
      let pushedX = Math.max(20, Math.min(1080, ai.x + dx / length * 100))
      for (const tile of scene.platforms || []) {
        if (!tile.active || !Number.isFinite(tile.bottom) || ai.y <= tile.y || ai.y - 90 >= tile.bottom) continue
        if (pushedX > ai.x && ai.x + 16 <= tile.left && pushedX + 16 > tile.left) pushedX = Math.min(pushedX, tile.left - 16)
        if (pushedX < ai.x && ai.x - 16 >= tile.right && pushedX - 16 < tile.right) pushedX = Math.max(pushedX, tile.right + 16)
      }
      ai.x = pushedX
      ai.vy = dy / length * 400 - 160
      ai.sprite.setPosition(ai.x, ai.y)
    }
    if (['ice', 'water', 'earth', 'wind'].includes(power)) {
      const until = scene.time.now + 2000
      ai.stunned = until; ai.slowUntil = until; ai.locked = until; ai.vx = 0
      scene.aiFrozenUntil = until
      scene.aiActionAt = Math.max(scene.aiActionAt || 0, until)
      scene.aiRoutineUntil = Math.max(scene.aiRoutineUntil || 0, until)
      ai.sprite.setAlpha(1)
      if ('aiAttackToken' in scene) { scene.aiAttackToken++; scene.aiBusy = false }
      if (scene.applySlow) scene.applySlow(ai, 2000)
    }
    if (['fire', 'lightning'].includes(power)) {
      if (scene.damageAI) scene.damageAI(1, undefined, power)
      else scene.damageActor?.(ai, 1, undefined, power)
    }
  }
  scene.input.on('pointerup', castStroke)
  scene.input.on('pointerupoutside', castStroke)
  scene.events.once('shutdown', restore)
}
