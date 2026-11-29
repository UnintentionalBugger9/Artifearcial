import Phaser from 'phaser'
import { createCombatHud, preloadCombatHud } from './combatHud.js'
import { getMarkedGroundAreas, mapEditorImage, setActorFeetOrigin } from './groundAreas.js'
import { fitSceneCamera } from './sceneViewport.js'
import { createPPrompt, showPortalChoice } from './portalChoice.js'

const W = 1100, H = 620
const FONT = 'Bricolage Grotesque, sans-serif'
const SHEETS = [
  ['s4-mc-idle', 'mc/mc idle.png', 256, 5],
  ['s4-mc-run', 'mc/mc run.png', 256, 3],
  ['s4-mc-jump', 'mc/mc jump.png', 256, 5],
]

export default class Scene4Level extends Phaser.Scene {
  constructor() { super('Scene4Level') }
  init(data) { this.levelData = data }
  preload() {
    preloadCombatHud(this)
    for (const [key, path, , rows] of SHEETS) {
      if (!this.textures.exists(key)) this.load.spritesheet(key, `/animations/${encodeURI(path)}`, { frameWidth: 256, frameHeight: 256, endFrame: rows * 5 - 1 })
    }
  }
  create() {
    this.phase = 'battle'
    fitSceneCamera(this, W, H, '#151323')
    this.scale.on('resize', this.fitCamera, this)
    this.events.once('shutdown', () => this.scale.off('resize', this.fitCamera, this))
    this.keys = this.input.keyboard.addKeys('A,D,LEFT,RIGHT,SPACE,P,ESC')
    this.input.keyboard.on('keydown-P', () => this.useOrb())
    this.input.keyboard.on('keydown-ESC', () => this.exitLevel())
    for (const [key, , , rows] of SHEETS) {
      if (this.anims.exists(key)) continue
      const source = this.textures.get(key).getSourceImage()
      const canvas = document.createElement('canvas')
      canvas.width = source.width; canvas.height = source.height
      const context = canvas.getContext('2d', { willReadFrequently: true })
      context.drawImage(source, 0, 0)
      const frames = []
      for (let frame = 0; frame < rows * 5; frame++) {
        const pixels = context.getImageData(frame % 5 * 256, Math.floor(frame / 5) * 256, 256, 256).data
        let occupied = false
        for (let i = 3; i < pixels.length; i += 64) if (pixels[i] > 30) { occupied = true; break }
        if (occupied) frames.push({ key, frame })
      }
      this.anims.create({ key, frames: frames.length ? frames : [{ key, frame: 0 }], frameRate: 15, repeat: key.includes('jump') ? 0 : -1 })
    }
    this.platforms = getMarkedGroundAreas(this.levelData, W, H, true).sort((a, b) => a.left - b.left)
    if (!this.platforms.length) this.platforms = [{ left: 20, right: W - 20, y: H - 75, active: true }]
    this.orb = null
    this.levelData.snapshot.forEach((item, index) => {
      if (!this.textures.exists(item.texture)) return
      const transform = mapEditorImage(item, this.levelData, W, H)
      const image = this.add.image(transform.x, transform.y, item.texture)
        .setScale(transform.scaleX, transform.scaleY).setDepth(index === 0 ? 0 : 3)
      if (item.crop) image.setCrop(item.crop.x, item.crop.y, item.crop.width, item.crop.height)
      if (/lightning orb/i.test(String(item.assetName))) this.orb = image
    })
    const floor = this.platforms[0]
    this.player = { x: floor.left + 35, y: floor.y, vx: 0, vy: 0, face: 1, grounded: true, locked: 0 }
    this.player.sprite = setActorFeetOrigin(this.add.sprite(this.player.x, this.player.y, 's4-mc-idle'), 's4-mc-idle')
      .setDisplaySize(145, 145).setDepth(12).play('s4-mc-idle')
    this.hp = 100
    createCombatHud(this, { showAi: false })
    this.prompt = createPPrompt(this, () => this.useOrb())
    this.hint = this.add.text(22, 90, 'Walk to the lightning orb and press P. Move right to continue.', {
      fontFamily: FONT, fontSize: '16px', color: '#ffffff', backgroundColor: '#1d1933', padding: 8,
    }).setDepth(30)
    if (!this.orb) this.hint.setText('Place the lightning orb in the Scene 4 editor, then start the level.')
  }
  fitCamera() { fitSceneCamera(this, W, H, '#151323') }
  useOrb() {
    if (this.phase !== 'battle' || !this.orb || !this.nearOrb) return
    showPortalChoice(this, 'Equip the lightning gem?',
      'Choosing this power may collapse this world with no escape to the real world unless you sacrifice the Fire, Ice, and Water gems.',
      () => {
        this.registry.set('lightning-sacrifice', true)
        this.registry.set('active-ability', 'lightning')
        this.hint.setText('Wind and Lightning equipped. Walk right through the water area to Scene 6.')
      },
      () => {
        this.registry.set('lightning-sacrifice', false)
        this.hint.setText('Keep your gems. Walk right through the water area to Scene 5.')
      })
  }
  update(_time, delta) {
    if (this.phase !== 'battle') return
    const p = this.player, dt = Math.min(delta / 1000, 0.033)
    const move = Number(this.keys.D.isDown || this.keys.RIGHT.isDown) - Number(this.keys.A.isDown || this.keys.LEFT.isDown)
    if (move) p.face = move
    p.vx = move * 245
    if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE) && p.grounded) { p.vy = -570; p.grounded = false }
    const previousY = p.y
    p.vy += 1300 * dt
    p.x = Phaser.Math.Clamp(p.x + p.vx * dt, 15, W - 15)
    p.y += p.vy * dt
    p.grounded = false
    const landing = this.platforms.find(floor => p.vy >= 0 && p.x >= floor.left - 8 && p.x <= floor.right + 8 && previousY <= floor.y + 2 && p.y >= floor.y)
    if (landing) { p.y = landing.y; p.vy = 0; p.grounded = true }
    if (p.y > H + 100) { p.x = this.platforms[0].left + 35; p.y = this.platforms[0].y; p.vy = 0; p.grounded = true }
    const animation = p.grounded ? (move ? 's4-mc-run' : 's4-mc-idle') : 's4-mc-jump'
    if (p.sprite.anims.currentAnim?.key !== animation) p.sprite.play(animation)
    p.sprite.setPosition(p.x, p.y).setFlipX(p.face < 0)
    this.nearOrb = Boolean(this.orb && Phaser.Math.Distance.Between(p.x, p.y - 70, this.orb.x, this.orb.y) < 125)
    this.prompt.setVisible(this.nearOrb)
    if (this.nearOrb) this.prompt.setPosition(this.orb.x, this.orb.y - this.orb.displayHeight / 2 - 28)
    if (move > 0 && p.x >= W - 35) this.enterWater()
  }
  enterWater() {
    if (this.phase !== 'battle') return
    this.phase = 'transition'
    this.scene.stop('BattleScene4')
    const data = this.registry.get('scene3-return-data')
    if (data) this.scene.start('WaterLevel', { ...data, fromScene4: true })
    else this.scene.start('BattleScene3', { autoStartLevel: true })
  }
  exitLevel() { this.scene.wake('BattleScene4'); this.scene.stop() }
}
