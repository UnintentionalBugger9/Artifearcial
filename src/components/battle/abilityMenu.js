import { installPowerCanvas } from './powerCanvas.js'
import Phaser from 'phaser'
import { createElementEffectAnimations, preloadElementEffects, playElementEffect } from './sceneEffects.js'

const POWERS = [
  { id: 'wind', label: 'Wind Gem', color: 0xd6d9df, attack: 'Wind elemental attacks' },
  { id: 'fire', label: 'Fire Gem', color: 0xc85a10, attack: 'Fire elemental attacks' },
  { id: 'water', label: 'Water Gem', color: 0x147fca, attack: 'Water elemental attacks' },
  { id: 'earth', label: 'Earth Gem', color: 0x368315, attack: 'Earth elemental attacks' },
  { id: 'ice', label: 'Ice Gem', color: 0x6248c2, attack: 'Ice elemental attacks' },
  { id: 'lightning', label: 'Lightning Gem', color: 0x94731a, attack: 'Lightning elemental attacks' },
]

const PROGRESSION = {
  1: ['wind'],
  2: ['wind', 'fire'],
  3: ['wind', 'fire', 'water'],
  4: ['wind', 'fire', 'water', 'lightning'],
  5: ['wind', 'fire', 'water', 'lightning', 'ice'],
  6: ['wind', 'fire', 'water', 'lightning', 'ice', 'earth'],
}
const UNLOCK_SCENE = { wind: 1, fire: 2, water: 3, lightning: 4, ice: 5, earth: 6 }

const POSITIONS = [
  [390, 238], [710, 238], [390, 404], [710, 404], [550, 490], [550, 112],
]
const PATHS = Object.fromEntries(POWERS.map(power => [power.id, `/ui/abilities/${power.id}.png`]))

export function preloadAbilityMenu(scene) {
  for (const power of ['wind', 'fire', 'water', 'earth', 'ice', 'lightning']) preloadElementEffects(scene, power)
  for (const [power, path] of Object.entries(PATHS)) {
    const key = `ability-gem-${power}`
    if (!scene.textures.exists(key)) scene.load.image(key, path)
  }
}

export function initAbilityMenu(scene, sceneNumber, defaultPower) {
  for (const power of ['wind', 'fire', 'water', 'earth', 'ice', 'lightning']) createElementEffectAnimations(scene, power)
  installPowerCanvas(scene)
  scene.unlockedAbilities = scene.registry.get('replay-unlocked') ? POWERS.map(p => p.id) : scene.registry.get('lightning-sacrifice') && sceneNumber >= 3
    ? ['wind', 'lightning']
    : PROGRESSION[sceneNumber] || ['wind']
  const savedPower = scene.registry.get('active-ability')
  scene.activeAbility = scene.unlockedAbilities.includes(savedPower) ? savedPower : defaultPower
  scene.input.keyboard.on('keydown-N', event => {
    if (event?.repeat) return
    if (scene.abilityMenuOpen) closeAbilityMenu(scene)
    else if (scene.phase === 'battle' || scene.phase === 'exit-walk') openAbilityMenu(scene)
  })
  scene.events.once('shutdown', () => {
    closeAbilityMenu(scene)
    clearGameplayBlur(scene)
  })
}

function blurGameplay(scene) {
  scene.abilityBlurred = []
  if (!scene.renderer?.gl) return
  for (const object of scene.children.list) {
    if (!object.active || !object.visible || object.enableFilters === undefined) continue
    try {
      object.enableFilters()
      object.filters?.external?.addBlur(0, 2.5, 2.5, 0.85, 0xffffff, 3)
      scene.abilityBlurred.push(object)
    } catch {
      // The dim layer still gives the menu a readable focus if a renderer cannot filter an object.
    }
  }
}

function clearGameplayBlur(scene) {
  for (const object of scene.abilityBlurred || []) {
    object.filters?.external?.clear()
    object.filters?.internal?.clear()
  }
  scene.abilityBlurred = []
}

function openAbilityMenu(scene) {
  if (scene.abilityMenuOpen || (scene.phase !== 'battle' && scene.phase !== 'exit-walk')) return
  scene.abilityMenuOpen = true
  scene.phaseBeforeAbilityMenu = scene.phase
  scene.phase = 'ability-menu'
  scene.time.timeScale = 0; scene.tweens.timeScale = 0
  blurGameplay(scene)
  scene.abilityMenuObjects = []
  const add = object => { scene.abilityMenuObjects.push(object); return object }

  const dim = add(scene.add.rectangle(0, 0, 1100, 620, 0x07090d, 0.48).setOrigin(0).setDepth(200))
  dim.setInteractive().on('pointerdown', (_pointer, _x, _y, event) => { event.stopPropagation(); closeAbilityMenu(scene) })
  add(scene.add.text(550, 22, 'POWER SELECT  ·  N TO CLOSE', {
    fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '18px', color: '#f1f1f1',
  }).setOrigin(0.5).setDepth(210))
  const wheel = add(scene.add.graphics().setDepth(205))
  wheel.lineStyle(2, 0xffffff, 0.25).strokeCircle(550, 315, 180)
  const center = add(scene.add.graphics().setDepth(206))
  center.fillStyle(0x17191d, 0.9).lineStyle(2, 0xffffff, 0.28).fillCircle(550, 315, 91).strokeCircle(550, 315, 91)
  const selected = POWERS.find(power => power.id === scene.activeAbility)
  add(scene.add.text(550, 284, selected?.label || 'Choose a gem', {
    fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '23px', color: '#ffffff', align: 'center',
  }).setOrigin(0.5).setDepth(212))
  add(scene.add.text(550, 326, selected?.attack || 'Select an unlocked power', {
    fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '15px', color: '#d8d8d8', align: 'center',
    wordWrap: { width: 175 },
  }).setOrigin(0.5).setDepth(212))

  POWERS.forEach((power, index) => {
    const [x, y] = POSITIONS[index]
    const unlocked = scene.unlockedAbilities.includes(power.id)
    const isSelected = scene.activeAbility === power.id
    const circle = add(scene.add.circle(x, y, 43, unlocked ? power.color : 0x4b4b4b, 0.96)
      .setStrokeStyle(isSelected ? 4 : 2, isSelected ? 0xffffff : 0x111111, 1).setDepth(210))
    if (unlocked) {
      const icon = add(scene.add.image(x, y, `ability-gem-${power.id}`).setDisplaySize(58, 58).setDepth(211))
      const caption = add(scene.add.text(x, y + 53, power.label.replace(' Gem', ''), {
        fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '14px', color: '#ffffff',
      }).setOrigin(0.5).setDepth(212))
      circle.setInteractive({ useHandCursor: true }).on('pointerdown', (_pointer, _x, _y, event) => {
        event.stopPropagation(); selectAbility(scene, power.id)
      })
      icon.setInteractive({ useHandCursor: true }).on('pointerdown', (_pointer, _x, _y, event) => {
        event.stopPropagation(); selectAbility(scene, power.id)
      })
      caption.setInteractive({ useHandCursor: true }).on('pointerdown', (_pointer, _x, _y, event) => {
        event.stopPropagation(); selectAbility(scene, power.id)
      })
    } else {
      const question = add(scene.add.text(x, y - 2, '?', {
        fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '49px', color: '#d0d0d0',
      }).setOrigin(0.5).setDepth(211))
      circle.setInteractive({ useHandCursor: true }).on('pointerdown', (_pointer, _x, _y, event) => {
        event.stopPropagation()
        scene.abilityHint?.setText(`${power.label} unlocks in Scene ${UNLOCK_SCENE[power.id]}.`)
      })
      question.setInteractive({ useHandCursor: true }).on('pointerdown', (_pointer, _x, _y, event) => {
        event.stopPropagation()
        scene.abilityHint?.setText(`${power.label} unlocks in a later scene.`)
      })
    }
  })
  scene.abilityHint = add(scene.add.text(550, 585, 'Click an unlocked gem to equip it.', {
    fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '14px', color: '#e7e7e7', align: 'center',
  }).setOrigin(0.5).setDepth(212))
}

function selectAbility(scene, power) {
  if (!scene.unlockedAbilities.includes(power)) return
  scene.activeAbility = power
  scene.registry.set('active-ability', power)
  closeAbilityMenu(scene)
  scene.showActiveAbility?.()
}

function closeAbilityMenu(scene) {
  if (!scene.abilityMenuOpen) return
  scene.abilityMenuOpen = false
  scene.time.timeScale = 1; scene.tweens.timeScale = 1
  for (const object of scene.abilityMenuObjects || []) object.destroy()
  scene.abilityMenuObjects = []
  clearGameplayBlur(scene)
  scene.phase = scene.phaseBeforeAbilityMenu || 'battle'
  scene.phaseBeforeAbilityMenu = null
}

export function performPowerAttack(scene, power, charged = false) {
  const player = scene.player, ai = scene.ai
  if (!player || !ai || scene.phase !== 'battle') return
  const styles = {
    wind: { color: 0x94e5ff, stroke: 0xe7fbff, label: 'WIND' },
    fire: { color: 0xff761f, stroke: 0xffcd70, label: 'FIRE' },
    water: { color: 0x32bde8, stroke: 0xc0f8ff, label: 'WATER' },
    lightning: { color: 0xffdc58, stroke: 0xfff5bd, label: 'LIGHTNING' },
    ice: { color: 0x8bdcff, stroke: 0xe1faff, label: 'ICE' },
    earth: { color: 0x86603e, stroke: 0xc9a477, label: 'EARTH' },
  }
  const style = styles[power]
  if (!style) return
  scene.attackReady = scene.time.now + (charged ? 1250 : 500)
  if ('fireReady' in scene) scene.fireReady = scene.time.now + (charged ? 1250 : 500)
  if (charged && power === 'ice' && typeof scene.createSnowfallUltimate === 'function') {
    scene.createSnowfallUltimate()
    return
  }
  const isScene5 = scene.scene.key === 'Scene5Level'
  const attackKey = isScene5 ? 's5-mc-attack' : scene.scene.key === 'Scene6Level' ? 's6-mc-attack' : 'mc-attack'
  if (scene.anims.exists(attackKey)) scene.animate?.(player, attackKey, charged ? 600 : 350)

  const reach = charged ? 330 : 440
  const effect = charged ? (scene.elementEffects?.[power]?.ult ? 'ult' : 'draw') : 'attack'
  const projectile = playElementEffect(scene, power, effect, player.x + player.face * 38, player.y - 75, {
      width: charged ? 120 : undefined, height: charged ? 85 : undefined, depth: 35, flipX: player.face < 0, lifespan: 1500,
    }) || (charged
      ? scene.add.rectangle(player.x + player.face * 80, player.y - 65, 92, 104, style.color, 0.94).setStrokeStyle(5, style.stroke)
      : scene.add.circle(player.x + player.face * 30, player.y - 80, 17, style.color).setStrokeStyle(3, style.stroke))
  projectile?.setDepth(35)
  const duration = charged ? 620 : 520
  scene.tweens.add({
      targets: projectile, x: Phaser.Math.Clamp(ai.x, 30, 1070), y: ai.y - 70,
    scaleX: charged ? 1.5 : 1, alpha: 0.35, duration, ease: 'Sine.easeIn',
    onComplete: () => {
      projectile.destroy()
      if (scene.phase !== 'battle' || Math.abs(projectile.x - ai.x) > 130 || Math.abs(projectile.y - ai.y + 70) > 150) return
      if (scene.scene.key === 'Scene6Level' && scene.parryAI) {
        const reflected = { owner: 'player', kind: charged ? 'wall' : 'mudball', vx: player.face * reach, vy: 0, sprite: scene.add.circle(ai.x, ai.y - 60, 10, style.color).setDepth(35) }
        if (scene.parryAI(reflected)) { reflected.sprite.destroy(); return }
        reflected.sprite.destroy()
      }
      if (typeof scene.damageAI === 'function') scene.damageAI(1, undefined, power)
      else if (scene.damageActor && scene.ai) scene.damageActor(scene.ai, 1, undefined, power)
      else if (typeof scene.onPowerHit === 'function') scene.onPowerHit(1, power)
    },
  })
  scene.floatText?.(player.x + player.face * 75, player.y - 125, charged ? `${style.label} BURST` : style.label, '#ffffff')
}
