const CONTROLS = 'A / D or arrow keys: move\nSpace: jump\nShift: dash\nJ: attack; hold J with a full power bar for a combo\nK: parry\nN: choose an unlocked gem\nC: pause in grayscale; draw and release the mouse to cast. Esc: cancel\nE near the tub: absorb water\nP: interact\nEnter: advance dialogue\nAfter victory, walk past the right edge.'
const SLIDES = [
  ['Controls', CONTROLS],
  ['The creative battle', 'Draw the reference in Scene 1, then fight AI-PT. Dodge or parry to fill the power bar. Three normal hits remove one health segment; an elemental advantage takes two hits. In Scene 5, each object hit removes a full segment. Win the battle, finish the dialogue, and walk right to continue. Retry restarts combat.'],
  ['Wind gem', 'J: wind ball. Full-power hold J: cyclone.\nCanvas: draw a line through AI-PT to push it in the direction of your stroke and stagger it.\nDraw over the left leaf in Scene 3 to drop the portal box. Choose Yes to visit Scene 4.\nAdvantage against Fire.'],
  ['Fire gem', 'J: fireball. Full-power hold J: eruption.\nCanvas: draw near AI-PT to create a damaging fire plume.\nAdvantage against Ice.'],
  ['Water gem', 'J: water arrow. Full-power hold J: tsunami.\nCanvas: draw around AI-PT to hold it in a water bubble for two seconds.\nIn Scene 3, slow AI-PT and press E near the tub to absorb more water.\nAdvantage against Earth.'],
  ['Lightning gem', 'J: lightning bolt. Full-power hold J: lightning burst.\nCanvas: draw over AI-PT to strike it with lightning.\nAdvantage against Water and Earth.'],
  ['Ice gem', 'J: ice attack. Full-power hold J: snowfall / ice burst.\nCanvas: draw over AI-PT to freeze it for two seconds. In Scene 5, draw over incoming objects to repel them.'],
  ['Earth gem', 'J: mudball. Full-power hold J: sliding earth wall.\nCanvas in Scene 6: draw across a tile to remove that tile and its collision surface. Elsewhere, draw over AI-PT to trap it for two seconds.'],
  ['Switching and replay', 'Press N to equip a gem. Its attacks and canvas effects become active together. Gems unlock as you progress. Finish the game to unlock Replay from the main menu, with every gem available from Scene 1.'],
]
const CONTROLS_PAGES = [
  ['Movement', 'A / D or arrow keys: move\nSpace: jump\nShift: dash\nAfter winning, finish the dialogue and walk past the right edge.'],
  ['Combat and canvas', 'J: attack\nHold J with a full power bar: combo\nK: parry\nN: choose a gem\nC: pause in grayscale. Draw, then release the mouse to cast. Esc cancels.'],
  ['Interactions', 'E near the tub: absorb water\nP: interact\nEnter: advance dialogue\nIn Scene 3, use Wind canvas on the left leaf to drop the portal box.'],
]
const CHROME = ['title', 'promptPill', 'prompt', 'cursor', 'plusIcon', 'micIcon', 'component']

export function openOptions(scene) {
  scene.optionsState = { mode: 'home', index: 0 }
  renderOptions(scene)
}
export function closeOptions(scene) {
  for (const object of scene.optionsObjects || []) object.destroy()
  scene.optionsObjects = []; scene.optionsState = null
  for (const button of scene.menuButtons) { button.text.setVisible(true); button.hitArea.setVisible(true).setInteractive({ useHandCursor: true }) }
  for (const name of CHROME) scene[name]?.setVisible(name !== 'component')
  scene.layout()
}
function renderOptions(scene) {
  for (const object of scene.optionsObjects || []) object.destroy()
  scene.optionsObjects = []; scene.optionsButtons = []
  const add = object => { scene.optionsObjects.push(object); return object }
  const button = (label, action) => {
    const hover = add(scene.add.graphics().setDepth(110).setVisible(false))
    const text = add(scene.add.text(0, 0, label, { fontFamily: 'Bricolage Grotesque, sans-serif', color: '#faf9f8' }).setOrigin(0.5).setDepth(111))
    const hit = add(scene.add.zone(0, 0, 1, 1).setDepth(112).setInteractive({ useHandCursor: true }))
    hit.on('pointerover', () => hover.setVisible(true)).on('pointerout', () => hover.setVisible(false))
      .on('pointerdown', (_p, _x, _y, event) => { event.stopPropagation(); action() })
    scene.optionsButtons.push({ hover, text, hit })
  }
  const detail = (pages, index = 0) => { scene.optionsState = { mode: 'detail', pages, index }; renderOptions(scene) }
  if (scene.optionsState.mode === 'home') {
    button('Controls', () => detail(CONTROLS_PAGES))
    button('How to play', () => detail([...CONTROLS_PAGES, ...SLIDES.slice(1)]))
    button('Back', () => closeOptions(scene))
  } else {
    const { pages, index } = scene.optionsState
    scene.optionsHeading = add(scene.add.text(0, 0, pages[index][0], { fontFamily: 'Bricolage Grotesque, sans-serif', color: '#ffffff', align: 'center' }).setOrigin(0.5).setDepth(111))
    scene.optionsBody = add(scene.add.text(0, 0, pages[index][1], { fontFamily: 'Bricolage Grotesque, sans-serif', color: '#f8f5f3', align: 'left' }).setDepth(111))
    button('Back', () => index ? detail(pages, index - 1) : openOptions(scene))
    button('Options', () => openOptions(scene))
    if (index < pages.length - 1) button('Next \u2192', () => detail(pages, index + 1))
  }
  scene.layout()
}
export function layoutOptions(scene) {
  if (!scene.optionsState) return
  const screen = scene.screenBounds, unit = screen.width / 568
  const detail = scene.optionsState.mode === 'detail'
  for (const button of scene.menuButtons) { button.text.setVisible(false); button.hover.setVisible(false); button.hitArea.setVisible(false).disableInteractive() }
  for (const name of CHROME) scene[name]?.setVisible(!detail && name !== 'component' && name !== 'cursor')
  if (detail) {
    scene.optionsHeading.setPosition(screen.x + screen.width / 2, screen.y + screen.height * 0.12).setFontSize(Math.max(13, 25 * unit))
    const body = scene.optionsBody.setPosition(screen.x + screen.width * 0.07, screen.y + screen.height * 0.23)
      .setWordWrapWidth(screen.width * 0.86).setFontSize(Math.max(10, 17 * unit)).setLineSpacing(3 * unit)
    let size = Math.max(10, 17 * unit)
    while (body.height > screen.height * 0.56 && size > 8) body.setFontSize(--size)
  }
  scene.optionsButtons.forEach(({ text, hover, hit }, index) => {
    const x = screen.x + screen.width * (detail ? (index + 1) / (scene.optionsButtons.length + 1) : 0.5)
    const y = screen.y + screen.height * (detail ? 0.90 : 0.52 + index * 0.15)
    text.setPosition(x, y).setFontSize(Math.max(11, (detail ? 17 : 22) * unit))
    const w = text.width + 30 * unit, h = text.height + 10 * unit
    hover.clear().fillStyle(0x9800e3, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2)
    hit.setPosition(x, y).setSize(w, h + 3 * unit)
  })
}
