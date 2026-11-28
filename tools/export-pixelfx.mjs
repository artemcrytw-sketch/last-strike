// Usage: node tools/export-pixelfx.mjs <path to the reviewed PixelFX checkout>
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const checkout = process.argv[2]
if (!checkout) throw new Error('Pass the path to the PixelFX checkout')
const fromCheckout = path => import(pathToFileURL(resolve(checkout, path)).href)
const { createFrame, clearFrame, createFx, composite } = await fromCheckout('src/core/fx.js')
const { encodePNG } = await fromCheckout('tools/lib/png.mjs')

const ruby = ['#251225', '#61243e', '#a42a4b', '#f23850', '#ff798d', '#ffdacf', '#fff5ed']
const pearl = ['#272139', '#60506e', '#9b688e', '#cf91b2', '#eec2da', '#f5e1e9', '#fff6f2']
const cold = ['#141b33', '#253c55', '#305b74', '#459bae', '#64c9d9', '#acebf0', '#edfbfe']
const amber = ['#261827', '#553343', '#885145', '#be7858', '#e6a46c', '#ffdfac', '#fff4e0']
const dust = ['#171825', '#252637', '#40374d', '#59506a', '#81768d', '#a79db2', '#d5c9d8']
const specs = {
  cut: { id: 'melee/sword-slash', rect: [-24, -57, 81, 64], seconds: .145, from: .025, to: .33,
    opts: { palette: ruby, sparks: ruby.slice(2), radius: 37, light: .47 }, pivotY: -19 },
  cross: { id: 'melee/double-slash', rect: [-11, -55, 78, 66], seconds: .165, from: .06, to: .36,
    opts: { palette: pearl, sparks: pearl.slice(2), light: .38 }, pivotY: -19 },
  cleave: { id: 'melee/heavy-cleave', rect: [-32, -74, 103, 80], seconds: .15, from: .272, to: .334,
    opts: { palette: ruby, light: .47 }, pivotY: -19 },
  spark: { id: 'impacts/hit-spark', rect: [-24, -45, 83, 50], seconds: .23, from: .006, to: .41,
    opts: { palette: ruby, light: .56, height: 20 }, pivotY: -20 },
  critical: { id: 'impacts/crit-hit', rect: [-45, -69, 128, 77], seconds: .325, from: .008, to: .53,
    opts: { palette: amber, light: .63, height: 26 }, pivotY: -26 },
  block: { id: 'impacts/parry', rect: [-40, -64, 81, 71], seconds: .24, from: .013, to: .52,
    opts: { palette: amber, light: .4, height: 30 }, pivotY: -30 },
  parry: { id: 'impacts/parry', rect: [-53, -74, 107, 86], seconds: .39, from: .011, to: .76,
    opts: { palette: cold, light: .69, height: 30 }, pivotY: -30 },
  gather: { id: 'explosions/implosion', rect: [-88, -78, 176, 156], seconds: .38, from: .11, to: 1.38,
    opts: { palette: pearl, light: .45 } },
  burst: { id: 'explosions/plasma-explosion', rect: [-96, -83, 192, 166], seconds: .48, from: .022, to: 1.2,
    opts: { palette: ruby, accent: pearl, light: .48 } },
  contrast: { id: 'impacts/impact-frame', rect: [-160, -90, 320, 180], seconds: .115, from: .008, to: .25,
    opts: { lines: 43, palette: ['#141019', '#e4cbd6'] }, count: 6 },
  landing: { id: 'impacts/heavy-landing', rect: [-74, -34, 148, 54], seconds: .35, from: .015, to: .85,
    opts: { palette: dust, stone: '#352c3b', light: .24 } },
  puddle: { id: 'water/rain-splash', rect: [-79, -28, 158, 53], seconds: 2.4, from: 0, to: 2.4,
    opts: { palette: cold, light: .18 }, count: 24, repeat: true }
}

await mkdir('public/fx', { recursive: true })
const manifest = {}
for (const [key, spec] of Object.entries(specs)) {
  const effect = await fromCheckout('src/fx/' + spec.id + '.js')
  const fx = createFx(effect, spec.opts)
  const [x, y, width, height] = spec.rect
  const frame = createFrame(width, height, x, y)
  const frameRGB = new Uint8ClampedArray(width * height * 4)
  const count = spec.count ?? 12
  const columns = Math.min(6, count)
  const rowWidth = width * columns
  const rowHeight = height * Math.ceil(count / columns)
  const sheet = new Uint8ClampedArray(rowWidth * rowHeight * 4)
  for (let i = 0; i < count; i++) {
    const t = spec.from + (spec.to - spec.from) * i / (spec.repeat ? count : count - 1)
    fx.update(t - fx.t)
    clearFrame(frame)
    // Render the stand-alone effect, keeping the game's fighter animation independent.
    fx.draw(frame)
    composite(frame, frameRGB)
    const destX = (i % columns) * width
    const destY = Math.floor(i / columns) * height
    for (let line = 0; line < height; line++) {
      sheet.set(frameRGB.subarray(line * width * 4, (line + 1) * width * 4), ((destY + line) * rowWidth + destX) * 4)
    }
  }
  await writeFile('public/fx/' + key + '.png', encodePNG(rowWidth, rowHeight, sheet))
  manifest[key] = {
    id: spec.id, width, height, count, seconds: spec.seconds,
    pivotX: -x / width, pivotY: ((spec.pivotY ?? 0) - y) / height, loop: !!spec.repeat
  }
}
await writeFile('src/effects/pixel-sheets.json', JSON.stringify(manifest, null, 2) + '\n')
