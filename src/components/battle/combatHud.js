export function preloadCombatHud(scene) {
  if (!scene.textures.exists('combat-health')) scene.load.spritesheet('combat-health', '/ui/health/healthbar.png', { frameWidth: 48, frameHeight: 16 })
  if (!scene.textures.exists('combat-power')) scene.load.spritesheet('combat-power', '/ui/power/powerup.png', { frameWidth: 64, frameHeight: 16 })
}

export function createCombatHud(scene, { showAi = true } = {}) {
  scene.combatPower = 0
  scene.combatHealthPlayer = scene.add.image(30, 24, 'combat-health', 0).setOrigin(0).setDisplaySize(120, 40).setDepth(80)
  scene.combatPowerBar = scene.add.image(66, 54, 'combat-power', 5).setOrigin(0).setDisplaySize(88, 22).setDepth(80)
  scene.combatHealthAi = showAi
    ? scene.add.image(950, 24, 'combat-health', 0).setOrigin(0).setDisplaySize(120, 40).setDepth(80)
    : null
  updateCombatHud(scene)
}

export function updateCombatHud(scene) {
  const playerHealth = Math.max(0, Math.min(100, scene.playerHp ?? scene.hp ?? 100))
  const aiHealth = Math.max(0, Math.min(100, scene.aiHp ?? 100))
  scene.combatHealthPlayer?.setFrame(Math.min(4, Math.floor((100 - playerHealth + 1e-6) / 20)))
  scene.combatHealthAi?.setFrame(Math.min(4, Math.floor((100 - aiHealth + 1e-6) / 20)))
  scene.combatPowerBar?.setFrame(Math.min(5, Math.ceil((100 - (scene.combatPower || 0)) / 20)))
}

export function gainCombatPower(scene) {
  if (scene.phase !== 'battle') return
  scene.combatPower = Math.min(100, (scene.combatPower || 0) + 20)
  updateCombatHud(scene)
}

export function useCombatCombo(scene, held, armed) {
  if (!held || !armed || scene.combatPower !== 100) return false
  scene.combatPower = 0
  updateCombatHud(scene)
  return true
}
