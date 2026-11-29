const FONT = 'Bricolage Grotesque, sans-serif'

export function createPPrompt(scene, onPress) {
  const circle = scene.add.circle(0, 0, 23, 0x080808, 0.95).setDepth(90).setVisible(false)
  const label = scene.add.text(0, 0, 'P', { fontFamily: FONT, fontSize: '23px', color: '#ffffff' })
    .setOrigin(0.5).setDepth(91).setVisible(false)
  for (const object of [circle, label]) object.setInteractive({ useHandCursor: true }).on('pointerdown', () => onPress())
  return {
    setPosition(x, y) { circle.setPosition(x, y); label.setPosition(x, y) },
    setVisible(visible) { circle.setVisible(visible); label.setVisible(visible) },
    destroy() { circle.destroy(); label.destroy() },
  }
}

export function showPortalChoice(scene, title, warning, onYes, onNo) {
  if (scene.portalChoiceOpen) return
  scene.portalChoiceOpen = true
  const previousPhase = scene.phase
  scene.phase = 'portal-choice'
  const blurred = []
  if (scene.renderer?.gl) {
    for (const object of scene.children.list) {
      if (!object.active || !object.visible || !object.enableFilters) continue
      try {
        object.enableFilters().filters.external.addBlur(0, 2.4, 2.4, 0.85, 0xffffff, 3)
        blurred.push(object)
      } catch { /* The dim layer remains visible when filters are unavailable. */ }
    }
  }
  const objects = []
  const add = object => { objects.push(object); return object }
  add(scene.add.rectangle(0, 0, 1100, 620, 0x05070a, 0.58).setOrigin(0).setDepth(200))
  add(scene.add.text(550, warning ? 250 : 285, title, {
    fontFamily: FONT, fontSize: '29px', color: '#ffffff', align: 'center', wordWrap: { width: 850 },
  }).setOrigin(0.5).setDepth(201))
  if (warning) add(scene.add.text(550, 340, warning, {
    fontFamily: FONT, fontSize: '20px', color: '#f0e4be', align: 'center', wordWrap: { width: 850 },
  }).setOrigin(0.5).setDepth(201))
  const finish = callback => {
    objects.forEach(object => object.destroy())
    blurred.forEach(object => { object.filters?.external?.clear(); object.filters?.internal?.clear() })
    scene.portalChoiceOpen = false
    scene.phase = previousPhase
    callback?.()
  }
  for (const [label, x, callback] of [['YES', 465, onYes], ['NO', 635, onNo]]) {
    add(scene.add.text(x, warning ? 450 : 390, label, {
      fontFamily: FONT, fontSize: '23px', color: '#ffffff', backgroundColor: '#252a32', padding: { left: 25, right: 25, top: 12, bottom: 12 },
    }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true }).on('pointerdown', () => finish(callback)))
  }
}
