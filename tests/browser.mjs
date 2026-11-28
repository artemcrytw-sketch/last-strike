import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'

const release = process.env.LAST_STRIKE_RELEASE === '1'
const local = { host: '127.0.0.1', port: 0 }
const server = process.env.LAST_STRIKE_TEST_URL ? undefined : release
  ? await preview({ preview: local, build: { outDir: process.env.LAST_STRIKE_BUILD ?? 'dist' } })
  : await createServer({ server: local }).then(server => server.listen())
const base = new URL(process.env.LAST_STRIKE_TEST_URL ?? server?.resolvedUrls?.local[0])
if (!base.pathname.endsWith('/')) base.pathname += '/'
const showcase = new URL('?showcase=1' + (release ? '' : '&test=1'), base).href
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const output = process.env.LAST_STRIKE_RESULTS ?? 'test-results/overhaul'
await mkdir(output, { recursive: true })
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.LAST_STRIKE_BROWSER ?? (existsSync(edge) ? edge : undefined) })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  const delivered = new Set()
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()) })
  page.on('response', r => { if (r.ok()) delivered.add(new URL(r.url()).pathname) })
  const screen = name => page.waitForSelector(`#stage[data-screen=${name}]`)
  await page.goto(base.href)
  await screen('menu')
  await page.screenshot({ path: output + '/01-menu.png' })
  await page.getByRole('button', { name: 'Controls' }).click()
  assert.equal(await page.locator('.panel dt').count(), 8)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('combobox').selectOption('ru')
  await page.getByRole('checkbox', { name: 'Тряска камеры' }).uncheck()
  await page.getByRole('checkbox', { name: 'Яркие вспышки' }).uncheck()
  await page.locator('[name=music]').focus()
  await page.keyboard.press('Home')
  await page.locator('[name=sfx]').focus()
  await page.keyboard.press('Home')
  await page.reload()
  await screen('menu')
  assert.equal(await page.locator('html').getAttribute('lang'), 'ru')
  await page.getByRole('button', { name: 'Настройки' }).click()
  assert.equal(await page.locator('[name=music]').inputValue(), '0')
  assert.equal(await page.locator('[name=sfx]').inputValue(), '0')
  assert.equal(await page.locator('[name=flashes]').isChecked(), false)
  assert.equal(await page.locator('[name=shake]').isChecked(), false)
  const credits = await page.getByRole('link', { name: 'Авторы музыки' }).getAttribute('href')
  assert.match(await (await page.request.get(new URL(credits, base).href)).text(), /Kevin MacLeod/)
  await page.getByRole('combobox').selectOption('en')
  await page.keyboard.press('Escape')

  await page.keyboard.press('Enter')
  await screen('playing')
  const box = await page.locator('canvas').boundingBox()
  assert.ok(Math.abs(box.width / box.height - 16 / 9) < .02)
  await page.keyboard.press('Escape')
  await screen('paused')
  await page.getByRole('button', { name: 'Resume' }).click()
  await screen('playing')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await screen('paused')
  await page.keyboard.press('r')
  await screen('playing')
  for (let attempt = 0; attempt < 48; attempt++) {
    if (Number(await page.locator('#score').textContent()) >= 100) break
    await page.keyboard.press('j')
    await page.waitForTimeout(210)
  }
  assert.equal(Number(await page.locator('#score').textContent()), 100)
  await screen('dead')
  assert.match(await page.locator('.final').innerText(), /000100/)
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('arybsi.last-strike.v1')))
  assert.equal(save.best, 100)
  await page.keyboard.press('r')
  await screen('playing')
  await page.keyboard.press('r')
  await screen('playing')
  await page.setViewportSize({ width: 820, height: 620 })
  await page.waitForFunction(() => document.querySelector('canvas').getBoundingClientRect().width <= 820)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(showcase)
  await screen('menu')
  await page.getByRole('button', { name: 'Play' }).click()
  await screen('playing')
  await page.waitForFunction(() => performance.getEntriesByType('resource')
    .some(entry => entry.name.endsWith('/audio/harmful-or-fatal.ogg')))
  const state = expression => page.evaluate(code => Function('run', 'return (' + code + ')')(window.lastStrikeTest.state()), expression)
  if (!release) {
    await page.waitForFunction(() => window.lastStrikeTest.tracks().length === 2)
    await page.waitForFunction(() => window.lastStrikeTest.sprites().includes('px-puddle'))
    await page.keyboard.down('ArrowLeft')
    await page.waitForFunction(() => window.lastStrikeTest.state().player.x < 313)
    await page.keyboard.up('ArrowLeft')
    await page.keyboard.press('Space')
    await page.waitForFunction(() => window.lastStrikeTest.state().player.y < 268)
    await page.keyboard.press('Shift')
    await page.waitForFunction(() => window.lastStrikeTest.state().player.dash > 0)
    await page.keyboard.press('1')
    await page.keyboard.press('k')
    await page.waitForFunction(() => window.lastStrikeTest.state().player.parry > 0)
    await page.keyboard.press('1')
  }
  await page.keyboard.press('q')
  await page.waitForFunction(() => document.querySelector('canvas').classList.contains('break-world'))
  const arena = await page.locator('canvas').boundingBox()
  await page.mouse.click(arena.x + arena.width * .73, arena.y + arena.height * .61)
  if (!release) {
    await page.waitForFunction(() => window.lastStrikeTest.state().enemies.some(e => e.marks > 0))
    assert.ok(await state('run.enemies.find(e => e.kind === "runner").marks > 0'))
    assert.ok((await page.evaluate(() => window.lastStrikeTest.sprites())).includes('px-cut'))
  } else {
    await page.waitForTimeout(80)
  }
  await page.screenshot({ path: output + '/02-break.png' })
  await page.waitForFunction(() => !document.querySelector('canvas').classList.contains('break-world'), null, { timeout: 4500 })
  assert.ok(await page.locator('#hint').isVisible())
  for (const asset of ['fx/gather.png', 'fx/cleave.png', 'audio/club-diver.ogg']) {
    assert.ok(delivered.has(new URL(asset, base).pathname), `Expected the game to load ${asset}`)
  }
  if (!release) {
    assert.ok(!(await page.evaluate(() => window.lastStrikeTest.sprites())).includes('px-contrast'))
    await page.keyboard.press('1')
    await page.keyboard.press('q')
    await page.waitForFunction(() => window.lastStrikeTest.state().meter.active)
    await page.keyboard.press('r')
    await page.waitForFunction(() => {
      const { meter, enemies } = window.lastStrikeTest.state()
      return !meter.active && meter.charge === 100 && enemies.every(e => e.marks === 0)
    })
    await page.keyboard.press('3')
    await page.waitForFunction(() => {
      const e = window.lastStrikeTest.state().enemies[0]
      return e?.state === 'wind' && e.timer < .115
    })
    await page.keyboard.press('k')
    await page.waitForFunction(() => window.lastStrikeTest.state().score.parries === 1)
    assert.ok((await page.evaluate(() => window.lastStrikeTest.sprites())).includes('px-parry'))
    await page.screenshot({ path: output + '/05-parry.png' })
    await page.keyboard.press('4')
    await page.keyboard.press('j')
    await page.keyboard.down('d')
    await page.waitForTimeout(430)
    await page.keyboard.press('j')
    await page.waitForTimeout(220)
    await page.keyboard.up('d')
    await page.keyboard.press('j')
    await page.waitForFunction(() => window.lastStrikeTest.state().score.combo >= 3)
    await page.screenshot({ path: output + '/06-combo.png' })
  }
  await page.keyboard.press('5')
  await page.keyboard.press('j')
  await page.waitForFunction(() => document.querySelector('#message').textContent === 'Ronin defeated')
  await page.screenshot({ path: output + '/07-finisher.png' })
  if (!process.env.LAST_STRIKE_BUILD) {
    await page.keyboard.press('6')
    await page.waitForFunction(() => document.querySelector('#message').textContent === 'The storm brings Ronin')
    assert.equal(await page.locator('#boss').isVisible(), false)
    await page.waitForTimeout(830)
    await page.screenshot({ path: output + '/08-storm.png' })
    await page.waitForSelector('#boss:not([hidden])')
    await page.waitForTimeout(650)
    await page.screenshot({ path: output + '/09-arrival.png' })
  }
  await page.keyboard.press('2')
  await page.waitForSelector('#boss:not([hidden])')
  await page.waitForTimeout(1800)
  await page.screenshot({ path: output + '/03-ronin.png' })
  if (!release) {
    const fps = await page.evaluate(() => window.lastStrikeTest.frameRate())
    console.log(`Sampled Phaser frame rate on the Ronin scene: ${fps.toFixed(1)} fps in headless Edge.`)
  }
  if (!release) {
    await page.keyboard.press('4')
    await page.keyboard.down('d')
    await page.mouse.click(arena.x + arena.width * .25, arena.y + arena.height * .61)
    await page.waitForFunction(() => {
      const p = window.lastStrikeTest.state().player
      return p.attack?.facing === -1 && p.facing === -1
    })
    await page.keyboard.up('d')
    await page.keyboard.press('r')
    await page.keyboard.press('2')
    await page.evaluate(() => {
      const run = window.lastStrikeTest.state()
      run.enemies[0].hp = 4
      run.lightning = { x: run.player.x, remaining: 1.05 }
    })
    await page.waitForFunction(() => window.lastStrikeTest.state().lightning?.remaining < .85)
    assert.equal(await page.locator('#boss').getAttribute('data-phase'), '2')
    await page.screenshot({ path: output + '/10-lightning.png' })
    await page.keyboard.down('a')
    await page.waitForFunction(() => window.lastStrikeTest.state().player.x < 266)
    await page.keyboard.up('a')
    await page.waitForFunction(() => !window.lastStrikeTest.state().lightning)
    assert.ok(await state('!run.dead'))
    await page.keyboard.press('r')
    await page.mouse.click(arena.x + arena.width * .73, arena.y + arena.height * .61, { button: 'right' })
    await page.waitForFunction(() => window.lastStrikeTest.state().player.parry > 0)
  }
  await page.keyboard.press('h')
  await page.waitForFunction(() => document.querySelector('#hud').hidden)
  assert.equal(await page.locator('#hud').isVisible(), false)
  await screen('dead')
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('arybsi.last-strike.v1')))
  assert.equal(after.best, 100)
  assert.equal(after.runs, save.runs)
  await page.screenshot({ path: output + '/04-result.png' })
  await page.getByRole('button', { name: 'Main menu' }).click()
  await screen('menu')
  if (!release) {
    const stress = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    try {
      await stress.goto(showcase)
      await stress.getByRole('button', { name: 'Play' }).click()
      await stress.waitForFunction(() => window.lastStrikeTest.tracks().length === 2)
      const sample = await stress.evaluate(() => new Promise(resolve => {
        const run = window.lastStrikeTest.state()
        for (const x of [284, 305, 342, 370]) run.add('tank', x)
        for (const enemy of run.enemies) {
          enemy.state = 'recover'
          enemy.timer = 10
        }
        run.waves.wave = 4
        run.lightning = { x: 420, remaining: 1.05 }
        run.input('break')
        const start = performance.now()
        let previous = start
        const times = []
        function frame(now) {
          times.push(now - previous)
          previous = now
          run.input('slash', 1)
          if (now - start < 4000) requestAnimationFrame(frame)
          else {
            times.sort((a, b) => a - b)
            resolve({ frames: times.length, p95: times[Math.floor(times.length * .95)], kills: run.score.kills, dead: run.dead })
          }
        }
        requestAnimationFrame(frame)
      }))
      assert.ok(sample.frames > 0 && sample.kills > 0 && !sample.dead)
      console.log(`Dense test scene, 7 enemies with lightning and BREAK: ${sample.frames} frames / 4 s, p95 ${sample.p95.toFixed(1)} ms.`)
    } finally {
      await stress.close()
    }
  }
  await page.setViewportSize({ width: 360, height: 640 })
  await page.getByRole('button', { name: 'Controls' }).click()
  await page.getByRole('button', { name: 'Back' }).click()
  await screen('menu')
  assert.deepEqual(errors, [])
  console.log(`Edge/Chromium ${browser.version()}, ${release ? 'production' : 'development'}. Browser smoke passed.`)
} finally {
  await browser?.close()
  await server?.close()
}
