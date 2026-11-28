import type Phaser from 'phaser'
import type { Cue } from '../combat/run.ts'
import { FLOOR, WIDTH, HEIGHT } from '../config.ts'
import sheets from './pixel-sheets.json'

type Sheet = keyof typeof sheets
type Sprite = Phaser.GameObjects.Sprite
type Burst = { sprite: Sprite, alpha: number, flash: boolean }
const slashSheets = ['cut', 'cross', 'cleave'] as const
const heldFrames = new Set(slashSheets.map(name => 'px-' + name))

export class PixelEffects {
  private sprites: Burst[] = []
  private puddles: Sprite[] = []
  private cursor = 0

  constructor(private scene: Phaser.Scene) {}

  preload() {
    const { load } = this.scene
    for (const name of Object.keys(sheets) as Sheet[]) {
      const { width, height, count } = sheets[name]
      load.spritesheet('px-' + name, import.meta.env.BASE_URL + 'fx/' + name + '.png',
        { frameWidth: width, frameHeight: height, endFrame: count - 1 })
    }
  }

  create(calm: boolean) {
    for (const name of Object.keys(sheets) as Sheet[]) {
      const { count, seconds, loop } = sheets[name]
      const key = 'px-' + name
      this.scene.anims.create({ key, frames: this.scene.anims.generateFrameNumbers(key, { end: count - 1 }),
        duration: seconds * 1000, repeat: loop ? -1 : 0 })
    }
    this.sprites = Array.from({ length: 28 }, () => {
      const sprite = this.scene.add.sprite(0, 0, 'px-spark').setVisible(false).setDepth(3)
      sprite.on('animationcomplete', () => sprite.setVisible(false))
      return { sprite, alpha: 1, flash: false }
    })
    if (calm) return
    this.puddles = [144, 375, 516].map((x, i) => {
      const puddle = this.scene.add.sprite(x, FLOOR + 6 + i, 'px-puddle').setDepth(1).setScale(.46, .26)
      const { pivotX, pivotY } = sheets.puddle
      return puddle.setOrigin(pivotX, pivotY).setAlpha(.30).play({ key: 'px-puddle', startFrame: i * 7 })
    })
  }

  reset() {
    for (const { sprite } of this.sprites) sprite.stop().setVisible(false)
  }

  cue(c: Cue, flashes: boolean) {
    const { x, y, face, kind, inBreak, variant } = c
    if (kind === 'blade') this.play(slashSheets[variant ?? 0], x, y, face, [1, .84, .88][variant ?? 0],
      .97, 3, false, inBreak ? 0xf4d4dc : 0xffffff)
    else if (kind === 'hit' || kind === 'kill' && variant !== 2 && !inBreak) this.play('spark', x, y, face, .64, .86)
    else if (kind === 'critical') this.play('critical', x, y, face, .73, .95)
    else if (kind === 'block') this.play('block', x, y, face, .5, .88)
    else if (kind === 'perfect') this.play('parry', x + face * 13, y, face, .78, .97)
    else if (kind === 'break') this.play('gather', x, y, face, .82, .82)
    else if (kind === 'resolve') {
      this.play('burst', x, y, face, .72, .68, 1.5)
      if (flashes) this.play('contrast', WIDTH / 2, HEIGHT / 2, 1, 2, .24, 5, true)
    } else if (kind === 'rupture') this.play('critical', x, y, face, .72, .82)
    else if (kind === 'land' || kind === 'stomp') this.play('landing', x, y, face, kind === 'land' ? .37 : .74, .77, 1.5)
    else if (kind === 'bossDown') this.play('burst', x, y, face, .87, .88, 1.5)
    else if (kind === 'shoot') this.play('spark', x, y, face, .36, .8)
  }

  update(active: boolean, held: boolean, paused: boolean, flashes: boolean) {
    for (const puddle of this.puddles) puddle.anims.timeScale = paused ? 0 : active ? .17 : 1
    for (const burst of this.sprites) {
      const { sprite } = burst
      if (!sprite.visible) continue
      if (burst.flash && !flashes) {
        sprite.stop().setVisible(false)
        continue
      }
      const progress = sprite.anims.getProgress()
      sprite.anims.timeScale = paused || held && heldFrames.has(sprite.anims.getName()) && progress > .14 ? 0 : 1
      sprite.setAlpha(burst.alpha * Math.min(1, (1 - progress) * 4 + .14))
    }
  }

  private play(name: Sheet, x: number, y: number, face: number, scale: number, alpha: number,
    depth = 3, flash = false, tint = 0xffffff) {
    const burst = this.sprites.find(item => !item.sprite.visible) ?? this.sprites[this.cursor++ % this.sprites.length]
    const { sprite } = burst
    const { pivotX, pivotY } = sheets[name]
    burst.alpha = alpha
    burst.flash = flash
    sprite.stop().setTexture('px-' + name)
    sprite.setPosition(Math.round(x), Math.round(y)).setOrigin(face < 0 ? 1 - pivotX : pivotX, pivotY)
      .setFlipX(face < 0).setScale(scale).setDepth(depth).setAlpha(alpha).setTint(tint).setVisible(true)
    sprite.anims.timeScale = 1
    sprite.play('px-' + name)
  }
}
