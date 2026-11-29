import { createBattleScene } from './battleScene.js'

export default createBattleScene('BattleScene4', '/scenes/scene4/lightning%20bg.png', {
  create(scene) {
    const startLevel = () => {
      const snapshot = [scene.background, ...scene.children.list.filter(item => item.visible && item.getData?.('sceneImage'))]
        .map(item => {
          const match = item.texture.key.match(/^BattleScene4-asset-(\d+)$/)
          return {
            texture: item.texture.key, x: item.x, y: item.y, scaleX: item.scaleX, scaleY: item.scaleY,
            crop: item.getData('cropRect'),
            assetName: match ? scene.assetList[Number(match[1])]?.name : 'lightning bg',
            name: String(item.texture.source[0]?.image?.src || item.texture.key),
          }
        })
      scene.unbindImageDrop()
      scene.scene.launch('Scene4Level', {
        snapshot, width: scene.scale.width, height: scene.scale.height,
        groundAreas: scene.groundMarkers.map(mark => ({ ...mark })),
      })
      scene.scene.sleep()
      scene.events.once('wake', () => scene.bindImageDrop())
    }
    scene.startLevelButton = scene.add.text(210, 110, 'START LEVEL', {
      fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '16px', color: '#ffffff',
      backgroundColor: '#5b4a9d', padding: 10,
    }).setDepth(1100).setInteractive({ useHandCursor: true }).on('pointerdown', startLevel)
    if (scene.entryData?.autoStartLevel) scene.time.delayedCall(0, startLevel)
  },
})
