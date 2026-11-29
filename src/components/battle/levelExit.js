import Phaser from 'phaser'

export function teleportLevelExit(scene, nextScene) {
  scene.clearView()
  scene.phase = 'escape'
  const ai = scene.ai
  if (!ai) { prepareLevelExit(scene, nextScene); return }
  ai.vx = 0; ai.vy = 0
  ai.slowVisual?.destroy(); ai.slowVisual = null
  scene.tweens.killTweensOf(ai.sprite)
  scene.animate(ai, 'ai-idle')
  ai.sprite.anims.pause()
  ai.sprite.setAlpha(1).setTintFill(0xffffff)
  scene.time.delayedCall(120, () => {
    if (scene.phase !== 'escape') return
    ai.sprite.setVisible(false).clearTint()
    prepareLevelExit(scene, nextScene)
  })
}

export function prepareLevelExit(scene, nextScene) {
  scene.clearView()
  scene.phase = 'exit-walk'
  scene.nextSceneAtBorder = nextScene
  scene.crossingBorder = false
  scene.ai?.sprite.setVisible(false)
  scene.combatHealthAi?.setVisible(false)
  scene.prompt?.setVisible(false)
  scene.absorbPrompt?.setVisible(false)
  scene.boxPrompt?.setVisible(false)
  scene.player.vx = 0
  scene.player.locked = 0
}

export function updateLevelExit(scene, delta) {
  if (scene.phase !== 'exit-walk') return false
  const player = scene.player, dt = Math.min(delta / 1000, 0.033)
  const move = Number(scene.keys.D.isDown || scene.keys.RIGHT.isDown) - Number(scene.keys.A.isDown || scene.keys.LEFT.isDown)
  if (move) player.face = move
  player.vx = move * 245
  if (Phaser.Input.Keyboard.JustDown(scene.keys.SPACE) && player.grounded) player.vy = -590
  if (move > 0 && player.x >= 1065) scene.crossingBorder = true
  if (scene.crossingBorder) {
    player.x += player.vx * dt
    if (player.x < 1065) scene.crossingBorder = false
    player.sprite.setPosition(player.x, player.y).setFlipX(player.face < 0)
  } else scene.integrate(player, dt)
  const prefix = scene.scene.key === 'Scene5Level' ? 's5-' : ''
  scene.animate(player, prefix + 'mc-' + (player.grounded ? (move ? 'run' : 'idle') : 'jump'))
  if (player.x > 1100 + player.sprite.displayWidth / 2) {
    scene.phase = 'transition'
    const editor = { WindLevel: 'BattleScene1', FireLevel: 'BattleScene2', WaterLevel: 'BattleScene3', Scene5Level: 'BattleScene5' }[scene.scene.key]
    if (editor) scene.scene.stop(editor)
    scene.scene.start(scene.nextSceneAtBorder, { autoStartLevel: true })
  }
  return true
}
