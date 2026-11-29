import { useEffect, useRef } from 'react'
import Phaser from 'phaser'
import PreloadScene from './components/start/preload.jsx'
import StartScene from './components/start/start.jsx'
import CutsceneStart from './components/start/cutscene start/cutsceneStart.jsx'
import ChatScene from './components/start/chat.jsx'
import BattleScene1 from './components/battle/scene1.jsx'
import BattleScene2 from './components/battle/scene2.jsx'
import BattleScene3 from './components/battle/scene3.jsx'
import BattleScene4 from './components/battle/scene4.jsx'
import BattleScene5 from './components/battle/scene5.jsx'
import BattleScene6 from './components/battle/scene6.jsx'
import WindLevel from './components/battle/windLevel.js'
import FireLevel from './components/battle/fireLevel.js'
import WaterLevel from './components/battle/waterLevel.js'
import Scene4Level from './components/battle/scene4Level.js'
import Scene5Level from './components/battle/scene5Level.js'
import Scene6Level from './components/battle/scene6Level.js'
import './App.css'

function App() {
  const gameHost = useRef(null)

  useEffect(() => {
    if (!gameHost.current) return undefined

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: gameHost.current,
      backgroundColor: '#111014',
      audio: { disableWebAudio: false },
      scene: [PreloadScene, StartScene, CutsceneStart, ChatScene, BattleScene1, BattleScene2, BattleScene3, BattleScene4, BattleScene5, BattleScene6, WindLevel, FireLevel, WaterLevel, Scene4Level, Scene5Level, Scene6Level],
      scale: {
        mode: Phaser.Scale.RESIZE,
        width: window.innerWidth,
        height: window.innerHeight,
      },
      render: {
        antialias: true,
        pixelArt: false,
        roundPixels: true,
      },
    })

    return () => game.destroy(true)
  }, [])

  return (
    <main className="game-shell" aria-label="Artifearcia main menu">
      <div className="game-canvas" ref={gameHost} />
    </main>
  )
}

export default App
