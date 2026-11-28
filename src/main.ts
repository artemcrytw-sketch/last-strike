/// <reference types="vite/client" />

import Phaser from 'phaser'
import { HEIGHT, WIDTH } from './config.ts'
import { RoofScene } from './scenes/roof.ts'
import './ui/style.css'

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: WIDTH,
  height: HEIGHT,
  pixelArt: true,
  backgroundColor: '#090a10',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  audio: { noAudio: true },
  scene: [RoofScene]
})
