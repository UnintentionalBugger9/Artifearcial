export const LEVEL_ELEMENT = { WindLevel: 'wind', FireLevel: 'fire', WaterLevel: 'water', Scene5Level: 'ice', Scene6Level: 'earth' }
export const ADVANTAGES = { wind: ['fire'], fire: ['ice'], water: ['earth'], lightning: ['water', 'earth'] }
export function hitDamage(scene, target, amount = 1, sourcePower) {
  if (amount <= 0) return 0
  const enemy = LEVEL_ELEMENT[scene.scene.key]
  const attacker = sourcePower || (target === 'player' ? enemy : scene.activeAbility || enemy)
  const defender = target === 'player' ? scene.activeAbility || enemy : enemy
  return ADVANTAGES[attacker]?.includes(defender) ? 10 : 20 / 3
}
export function remainingHealth(health, damage) {
  const result = health - damage
  return result < 0.000001 ? 0 : result
}
