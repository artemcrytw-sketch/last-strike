import type Phaser from 'phaser'
import { FLOOR, HEIGHT, WIDTH } from '../config.ts'

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function layer(scene: Phaser.Scene, key: string, draw: (ctx: CanvasRenderingContext2D) => void) {
  const texture = scene.textures.createCanvas(key, WIDTH + 32, HEIGHT)
  if (!texture) throw new Error('Cannot create ' + key)
  draw(texture.context)
  texture.refresh()
  return scene.add.image(-16, 0, key).setOrigin(0)
}

export function rooftop(scene: Phaser.Scene) {
  const sky = layer(scene, 'storm', ctx => {
    const random = seeded(91)
    const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT)
    gradient.addColorStop(0, '#131222')
    gradient.addColorStop(.51, '#3a283c')
    gradient.addColorStop(.75, '#60505a')
    gradient.addColorStop(1, '#211d30')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, WIDTH + 32, HEIGHT)
    for (let i = 0; i < 1800; i++) {
      const x = random() * 672 | 0
      const y = random() * 292 | 0
      const band = Math.sin(y * .13 + Math.cos(x * .012) * 2)
      ctx.fillStyle = band > 0 ? '#b495ad' : '#090a10'
      ctx.globalAlpha = (.015 + Math.abs(band) * .06) * random()
      ctx.fillRect(x, y, 4 + random() * 40 | 0, 1 + random() * 4 | 0)
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = '#b28b94'
    for (let y = -29; y <= 29; y++) {
      const w = Math.sqrt(30 * 30 - y * y) | 0
      ctx.globalAlpha = (y % 6 === 0 ? .43 : .91) * (1 - Math.abs(y / 110))
      ctx.fillRect(493 - w, 94 + y, w * 2, 1)
    }
    ctx.globalAlpha = 1
  })

  const city = [
    { dark: '#433547', light: '#514051', lamp: '#88606f', horizon: 287, base: 36, height: 83, seed: 47 },
    { dark: '#2b263a', light: '#3a3042', lamp: '#a66f7f', horizon: 290, base: 22, height: 135, seed: 726 },
    { dark: '#171a2a', light: '#28273a', lamp: '#4d8d96', horizon: 300, base: 15, height: 138, seed: 813 }
  ].map((style, depth) => layer(scene, 'city-' + depth, ctx => {
    const random = seeded(style.seed)
    let x = -6
    while (x < 676) {
      const w = (10 + random() * (depth === 2 ? 52 : 32)) | 0
      const h = (style.base + random() ** 2 * style.height) | 0
      const y = style.horizon - h
      ctx.fillStyle = style.dark
      ctx.fillRect(x, y, w, h)
      ctx.fillRect(x + 3, y - 4, w - 8, 4)
      if (random() > .5) {
        ctx.fillRect(x + w - 9, y - 19, 1, 15)
        ctx.fillStyle = '#a75667'
        ctx.fillRect(x + w - 9, y - 20, 2, 1)
      }
      ctx.fillStyle = style.light
      ctx.fillRect(x, y, w, 1)
      ctx.fillRect(x + w - 4, y + 1, 3, h)
      for (let wy = y + 5; wy < style.horizon - 4; wy += 5 + depth * 2) {
        for (let wx = x + 3; wx < x + w - 4; wx += 5 + depth) {
          const lit = random()
          ctx.fillStyle = lit > .84 ? style.lamp : lit > .48 ? style.light : '#141423'
          ctx.fillRect(wx, wy, depth ? 2 : 1, lit > .91 ? 2 : 1)
        }
      }
      if (depth && w > 26 && random() > .55) {
        const color = x % 3 ? '#eb6379' : '#64c9d9'
        ctx.fillStyle = '#161322'
        ctx.fillRect(x + 5, y + 8, 11, 24)
        ctx.fillStyle = color
        ctx.fillRect(x + 6, y + 8, 1, 23)
        ctx.font = '7px sans-serif'
        for (let i = 0; i < 3; i++) ctx.fillText('夜街雨' [i], x + 8, y + 15 + i * 7)
      }
      x += w + 2 + (random() * 8 | 0)
    }
  }))

  const deck = layer(scene, 'deck', ctx => {
    ctx.translate(16, 0)
    const random = seeded(494)
    const box = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color
      ctx.fillRect(x, y, w, h)
    }
    box(-16, 269, 672, 8, '#161724')
    box(-16, 268, 672, 2, '#4e4350')
    for (let x = 4; x < WIDTH; x += 16) box(x, 270, 2, 6, '#2b2637')
    for (const [x, w, h] of [[5, 59, 26], [159, 28, 17], [478, 32, 18], [572, 61, 31]]) {
      const y = FLOOR - h - 4
      box(x, y, w, h, '#242432')
      box(x, y, w, 2, '#575060')
      box(x + 3, y + 5, w - 6, h - 8, '#101520')
      for (let j = 0; j < h - 10; j += 3) box(x + 5, y + 6 + j, w - 10, 1, '#3e3d4c')
      box(x + 8, y - 5, 8, 5, '#141522')
      box(x + w - 8, y + 4, 3, 2, '#a35164')
    }
    for (const x of [112, 556, 605]) {
      box(x, 217, 1, 51, '#5a4557')
      box(x - 15, 222, 31, 1, '#5a4557')
      box(x - 9, 226, 19, 1, '#2f293b')
      box(x, 216, 2, 1, '#dc536d')
    }
    box(-16, FLOOR - 3, 672, 20, '#332d3a')
    box(-16, FLOOR - 3, 672, 1, '#9a6879')
    box(-16, FLOOR + 14, 672, 2, '#5c495b')
    for (let i = 0; i < 660; i++) {
      const x = random() * 640 | 0
      const y = FLOOR + random() * 13 | 0
      ctx.globalAlpha = .22 + random() * .55
      box(x, y, 1 + (random() ** 3 * 21 | 0), 1, random() > .44 ? '#796075' : '#110f1b')
    }
    ctx.globalAlpha = 1
    box(-16, FLOOR + 16, 672, 63, '#10111c')
    for (let x = 0; x < WIDTH; x += 28) {
      box(x, 302, 26, 58, '#171725')
      box(x + 4, 304, 20, 2, '#352f3f')
      box(x + 4, 310, 20, 29, '#10101a')
      if (x % 112 === 0) box(x + 4, 318, 20, 2, '#5b303a')
    }
    for (const x of [28, 306, 582]) {
      box(x, 285, 24, 4, '#a04254')
      for (let i = 0; i < 4; i++) box(x + i * 6, 285, 3, 4, '#2c212e')
    }
  })

  return { sky, city, deck }
}
