const SHEETS = {
  lightning: {
    attack: { path: 'lightning/attack.png', width: 96, height: 48, frames: 20, rate: 1000 / 60 },
    draw: { path: 'lightning/draw.png', width: 112, height: 112, frames: 13, rate: 1000 / 60 },
    ult: { path: 'lightning/ult.png', width: 96, height: 128, frames: 18, rate: 12.5 },
  },
  wind: {
    attack: { path: 'wind/attack_manifest.png', width: 72, height: 32, frames: 9, rate: 16 },
    draw: { path: 'wind/draw.png', width: 96, height: 48, frames: 8, rate: 14 },
    ult: { path: 'wind/ult.png', width: 48, height: 72, frames: 14, rate: 14, repeat: -1 },
  },
  fire: {
    attack: { path: 'fire/attack.png', width: 96, height: 64, frames: 14, rate: 14 },
    draw: { path: 'fire/draw.png', width: 64, height: 80, frames: 22, rate: 14 },
    ult: { path: 'fire/ult.png', width: 64, height: 112, frames: 23, rate: 14 },
  },
  water: {
    attack: { frames: 8, rate: 14, separate: true },
    draw: { path: 'water/draw.png', width: 48, height: 48, frames: 11, rate: 14 },
    ult: { path: 'water/ult.png', width: 96, height: 56, frames: 19, rate: 14 },
  },
  ice: {
    attack: { path: 'ice/attack.png', width: 80, height: 48, frames: 19, rate: 14 },
    draw: { path: 'ice/draw.png', width: 96, height: 80, frames: 25, rate: 14 },
    freeze: { path: 'ice/freeze_manifest.png', width: 56, height: 64, frames: 19, rate: 14 },
  },
  earth: {
    attack: { path: 'earth/attack.png', width: 80, height: 56, frames: 21, rate: 14 },
    draw: { path: 'earth/draw.png', width: 112, height: 40, frames: 20, rate: 14 },
  },
}

const SIZE = {
  lightning: { attack: [120, 60], draw: [150, 150], ult: [130, 174] },
  wind: { attack: [80, 37], draw: [90, 46], ult: [75, 115] },
  fire: { attack: [85, 57], draw: [80, 100], ult: [90, 150] },
  water: { attack: [85, 64], draw: [65, 65], ult: [175, 100] },
  ice: { attack: [85, 51], draw: [90, 75], freeze: [85, 97] },
  earth: { attack: [90, 63], draw: [105, 39] },
}

const textureKey = (element, kind, frame) => frame === undefined
  ? `scene-fx-${element}-${kind}`
  : `scene-fx-${element}-${kind}-${frame}`
const animationKey = (element, kind) => `scene-fx-${element}-${kind}-anim`

export function preloadElementEffects(scene, element) {
  const specs = SHEETS[element]
  if (!specs) return
  for (const [kind, spec] of Object.entries(specs)) {
    if (spec.separate) {
      for (let frame = 0; frame < spec.frames; frame++) {
        const key = textureKey(element, kind, frame)
        const filename = `Water Arrow_Frame_${String(frame + 1).padStart(2, '0')}.png`
        if (!scene.textures.exists(key)) scene.load.image(key, `/scenes/water/attack/${encodeURIComponent(filename)}`)
      }
    } else {
      const key = textureKey(element, kind)
      if (!scene.textures.exists(key)) scene.load.spritesheet(key, `/scenes/${spec.path}`, { frameWidth: spec.width, frameHeight: spec.height })
    }
  }
}

export function createElementEffectAnimations(scene, element) {
  const specs = SHEETS[element]
  if (!specs) return
  scene.elementEffects ||= {}
  scene.elementEffects[element] ||= {}
  for (const [kind, spec] of Object.entries(specs)) {
    const key = animationKey(element, kind)
    if (!scene.anims.exists(key)) {
      const frames = spec.separate
        ? Array.from({ length: spec.frames }, (_, i) => ({ key: textureKey(element, kind, i), frame: 0 }))
        : scene.anims.generateFrameNumbers(textureKey(element, kind), { start: 0, end: spec.frames - 1 })
      scene.anims.create({ key, frames, frameRate: spec.rate, repeat: spec.repeat || 0 })
    }
    scene.elementEffects[element][kind] = key
  }
}

export function playElementEffect(scene, element, kind, x, y, options = {}) {
  const key = scene.elementEffects?.[element]?.[kind]
  if (!key) return null
  const baseTexture = textureKey(element, kind, kind === 'attack' && element === 'water' ? 0 : undefined)
  const [defaultWidth, defaultHeight] = SIZE[element]?.[kind] || [120, 120]
  const sprite = scene.add.sprite(x, y, baseTexture).setDisplaySize(options.width || defaultWidth, options.height || defaultHeight)
    .setDepth(options.depth ?? 18).setFlipX(Boolean(options.flipX)).play(key)
  if (options.rotation !== undefined) sprite.setRotation(options.rotation)
  if (options.alpha !== undefined) sprite.setAlpha(options.alpha)
  if (options.tint !== undefined) sprite.setTint(options.tint)
  if (options.lifespan) scene.time.delayedCall(options.lifespan, () => { if (sprite.active) sprite.destroy() })
  else if (!options.keepAlive && !SHEETS[element][kind].repeat) sprite.once('animationcomplete', () => sprite.destroy())
  return sprite
}
