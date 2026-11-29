import { createBattleScene } from './battleScene.js'

export default createBattleScene('BattleScene3', '/scenes/scene3/water%20bg.png', {
  create(scene) {
    scene.startLevelButton = scene.add.text(210, 110, 'START LEVEL', {
      fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '16px', color: '#ffffff',
      backgroundColor: '#247caa', padding: 10,
    }).setDepth(1100).setInteractive({ useHandCursor: true })
    const startLevel = () => {
      const snapshot = [scene.background, ...scene.children.list.filter(item => item.visible && item.getData?.('sceneImage'))]
        .map(item => {
          const match = item.texture.key.match(/^BattleScene3-asset-(\d+)$/)
          return {
            texture: item.texture.key, x: item.x, y: item.y, scaleX: item.scaleX, scaleY: item.scaleY,
            crop: item.getData('cropRect'),
            assetName: match ? scene.assetList[Number(match[1])]?.name : (item.getData('assetName') || 'water bg'),
            name: String(item.texture.source[0]?.image?.src || item.texture.key),
          }
        })
      scene.unbindImageDrop()
      scene.scene.launch('WaterLevel', { snapshot, width: scene.scale.width, height: scene.scale.height, groundAreas: scene.groundMarkers.map(mark => ({ ...mark })) })
      scene.scene.sleep()
      scene.events.once('wake', () => scene.bindImageDrop())
    }
    scene.startLevelButton.on('pointerdown', startLevel)
    if (scene.entryData?.autoStartLevel) scene.time.delayedCall(0, startLevel)
  },
})
