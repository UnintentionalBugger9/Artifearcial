import Phaser from 'phaser'
import { updateCombatHud } from './combatHud.js'
import { playElementEffect } from './sceneEffects.js'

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
  scene.exitAttackHold = 0
  scene.ai?.sprite.setVisible(false)
  scene.combatHealthAi?.setVisible(false)
  scene.prompt?.setVisible(false)
  scene.absorbPrompt?.setVisible(false)
  scene.boxPrompt?.setVisible(false)
  scene.player.vx = 0
  scene.player.locked = 0
}

function triggerExitAttack(scene, prefix, charged) {
  const player = scene.player
  const power = scene.activeAbility || 'wind'
  scene.attackReady = scene.time.now + (charged ? 1100 : 450)
  if ('fireReady' in scene) scene.fireReady = scene.attackReady
  if (scene.scene.key === 'WaterLevel' && power === 'wind' && scene.tryWindLeaf?.()) return
  if (scene.anims.exists(prefix + 'mc-attack')) scene.animate(player, prefix + 'mc-attack', charged ? 500 : 350)
  if (charged && power === 'ice' && typeof scene.createSnowfallUltimate === 'function') {
    scene.createSnowfallUltimate()
    return
  }
  const effect = charged ? (scene.elementEffects?.[power]?.ult ? 'ult' : 'draw') : 'attack'
  const shot = playElementEffect(scene, power, effect, player.x + player.face * 38, player.y - 75, {
    flipX: power === 'water' ? player.face > 0 : player.face < 0, lifespan: 1500, depth: 35,
  })
  if (shot) {
    scene.tweens?.add({
      targets: shot, x: player.x + player.face * 540, alpha: 0.25, duration: 750,
      onComplete: () => { if (shot.active) shot.destroy() },
    })
  }
}

export function updateLevelExit(scene, delta) {
  if (scene.phase !== 'exit-walk') return false
  const player = scene.player, dt = Math.min(delta / 1000, 0.033), now = scene.time.now
  const just = key => Boolean(key && Phaser.Input.Keyboard.JustDown(key))
  const move = Number(scene.keys.D.isDown || scene.keys.RIGHT.isDown) - Number(scene.keys.A.isDown || scene.keys.LEFT.isDown)
  const prefix = scene.scene.key === 'Scene5Level' ? 's5-' : ''
  if (move) player.face = move
  if (just(scene.keys.SHIFT) && now >= (scene.dashReady || 0)) {
    scene.dashUntil = now + 180
    scene.dashReady = now + 950
  }
  player.vx = now < (scene.dashUntil || 0) ? player.face * 780 : move * 245
  if (just(scene.keys.SPACE) && player.grounded) {
    player.vy = -590
    scene.animate(player, prefix + 'mc-jump', 350)
  }
  if (just(scene.keys.K) && now >= (scene.parryReady || 0)) {
    scene.parryUntil = now + 350
    scene.parryReady = now + 850
    if (scene.anims.exists(prefix + 'mc-parry')) scene.animate(player, prefix + 'mc-parry', 350)
  }
  if (just(scene.keys.J) && now >= (scene.attackReady || 0) && now >= (scene.fireReady || 0)) {
    scene.exitAttackHold = now
    scene.exitComboArmed = scene.combatPower === 100
  }
  if (scene.exitAttackHold && !scene.keys.J.isDown) {
    const held = now - scene.exitAttackHold >= 700
    const armed = scene.exitComboArmed
    scene.exitAttackHold = 0
    const charged = Boolean(held && armed && scene.combatPower === 100)
    if (charged) { scene.combatPower = 0; updateCombatHud(scene) }
    triggerExitAttack(scene, prefix, charged)
  }
  if (move > 0 && player.x >= 1065) scene.crossingBorder = true
  if (scene.crossingBorder) {
    player.x += player.vx * dt
    if (player.x < 1065) scene.crossingBorder = false
    player.sprite.setPosition(player.x, player.y).setFlipX(player.face < 0)
  } else scene.integrate(player, dt)
  if (now >= (player.locked || 0)) scene.animate(player, prefix + 'mc-' + (player.grounded ? (move ? 'run' : 'idle') : 'jump'))
  if (scene.scene.key === 'WaterLevel' && !scene.fromScene4 && scene.boxLanded && scene.lbox && scene.boxPrompt) {
    const nearBox = Phaser.Math.Distance.Between(player.x, player.y - 65, scene.lbox.x, scene.lbox.y) < 120
    scene.boxPrompt.setVisible(nearBox)
    if (nearBox) scene.boxPrompt.setPosition(scene.lbox.x, scene.lbox.y - scene.lbox.displayHeight / 2 - 28)
  }
  if (scene.scene.key === 'FireLevel' && scene.barrels?.length && scene.prompt) {
    scene.nearBarrel = scene.barrels.some(barrel => Math.abs(player.x - barrel.x) < 190)
    scene.prompt.setVisible(scene.nearBarrel)
    if (scene.nearBarrel) {
      const barrel = scene.barrels.find(item => Math.abs(player.x - item.x) < 190)
      scene.prompt.setPosition(barrel.x, barrel.y - Math.max(45, barrel.sprite.displayHeight / 2 + 20))
    }
  }
  if (player.x > 1100 + player.sprite.displayWidth / 2) {
    scene.phase = 'transition'
    const editor = { WindLevel: 'BattleScene1', FireLevel: 'BattleScene2', WaterLevel: 'BattleScene3', Scene5Level: 'BattleScene5' }[scene.scene.key]
    if (editor) scene.scene.stop(editor)
    scene.scene.start(scene.nextSceneAtBorder, { autoStartLevel: true })
  }
  return true
}
