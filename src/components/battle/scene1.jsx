import { openEngravings } from './engravings.js'
import { createBattleScene } from './battleScene.js'

export default createBattleScene('BattleScene1', '/scenes/scene1/wind%20bg.png', {
  create(scene) {
    scene.add.text(365, 110, 'ENGRAVE AI OUTPUT', { fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '16px', color: '#fff', backgroundColor: '#5434bb', padding: 10 })
      .setDepth(1100).setInteractive({ useHandCursor: true }).on('pointerdown', () => openEngravings(scene))
    scene.startLevelButton = scene.add.text(210, 110, 'START LEVEL', {
      fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '16px', color: '#ffffff',
      backgroundColor: '#5434bb', padding: 10,
    }).setDepth(1100).setInteractive({ useHandCursor: true })
    scene.startLevelButton.on('pointerdown', () => {
      const snapshot = [scene.background, ...scene.children.list.filter(item => item.visible && item.getData?.('sceneImage'))]
        .map(item => ({ texture: item.texture.key, x: item.x, y: item.y,
          scaleX: item.scaleX, scaleY: item.scaleY, crop: item.getData('cropRect'),
          name: String(item.texture.source[0]?.image?.src || item.texture.key) }))
      scene.unbindImageDrop()
      scene.scene.launch('WindLevel', { snapshot, width: scene.scale.width, height: scene.scale.height, groundAreas: scene.groundMarkers.map(mark => ({ ...mark })) })
      scene.scene.sleep()
      scene.events.once('wake', () => scene.bindImageDrop())
    })
    if (scene.entryData?.autoStartLevel) scene.time.delayedCall(0, () => scene.startLevelButton.emit('pointerdown'))
  },
})
