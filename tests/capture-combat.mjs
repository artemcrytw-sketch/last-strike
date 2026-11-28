// Requires installed Edge or Playwright Chromium, and ffmpeg on PATH.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'

const host = { host: '127.0.0.1', port: 0 }
const before = process.env.LAST_STRIKE_BUILD ?? 'test-results/overhaul-baseline/dist'
const output = process.env.LAST_STRIKE_RESULTS ?? 'test-results/overhaul/clips'
const temp = await mkdtemp(join(tmpdir(), 'last-strike-capture-'))
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
await mkdir(output, { recursive: true })
const server = await createServer({ server: host }).then(s => s.listen())
const previous = existsSync(before + '/index.html') ? await preview({ build: { outDir: before }, preview: host }) : null
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.LAST_STRIKE_BROWSER ?? (existsSync(edge) ? edge : undefined) })
  if (previous) {
    const page = await open(previous.resolvedUrls.local[0], false)
    await capture(page, '01-before-break', breakSequence)
    await page.close()
  }
  const page = await open(server.resolvedUrls.local[0], true)
  await capture(page, '02-after-break', breakSequence)
  await capture(page, '03-parry', async () => {
    await select(page, 3)
    await page.waitForFunction(() => {
      const e = window.lastStrikeTest.state().enemies[0]
      return e?.state === 'wind' && e.timer < .115
    }, null, { timeout: 3000 })
    await page.keyboard.press('k')
    await page.waitForFunction(() => window.lastStrikeTest.state().score.parries === 1)
    await page.waitForFunction(() => window.lastStrikeTest.sprites().includes('px-parry'))
    await page.screenshot({ path: output + '/parry.png' })
    await page.keyboard.press('j')
    await page.waitForTimeout(590)
  })
  await capture(page, '04-combo', async () => {
    await select(page, 4)
    await page.keyboard.press('j')
    await page.keyboard.down('d')
    await page.waitForTimeout(400)
    await page.keyboard.press('j')
    await page.waitForTimeout(250)
    await page.keyboard.up('d')
    await page.keyboard.press('j')
    await page.waitForFunction(() => window.lastStrikeTest.state().score.combo >= 3)
    await page.screenshot({ path: output + '/combo.png' })
    await page.waitForTimeout(440)
  })
  await capture(page, '05-ronin', async () => {
    await select(page, 2)
    await page.waitForTimeout(1100)
    await page.keyboard.press('5')
    await page.waitForTimeout(430)
    await page.keyboard.press('j')
    await page.waitForFunction(() => window.lastStrikeTest.state().message === 'bossDown')
    await page.waitForTimeout(96)
    await page.screenshot({ path: output + '/finisher.png' })
    await page.waitForTimeout(780)
  })
  await capture(page, '06-storm-arrival', async () => {
    await select(page, 6)
    await page.waitForTimeout(840)
    await page.screenshot({ path: output + '/storm.png' })
    await page.waitForFunction(() => window.lastStrikeTest.state().enemies[0]?.kind === 'ronin')
    await page.waitForTimeout(610)
    await page.screenshot({ path: output + '/arrival.png' })
    await page.waitForTimeout(1150)
  })
  await writeFile(output + '/CREDITS.txt', 'Music in the updated clips: “Club Diver” and “Harmful or Fatal” by Kevin MacLeod (incompetech.com), CC BY 4.0. Edited and mixed for LAST STRIKE.\nhttps://remote.incompetech.com/music/royalty-free/index.html?isrc=USUAN1200020\nhttps://remote.incompetech.com/music/royalty-free/index.html?isrc=USUAN1100210\nhttps://creativecommons.org/licenses/by/4.0/\n')
} finally {
  await browser?.close()
  await previous?.close()
  await server.close()
  const resolved = await realpath(temp)
  if (dirname(resolved) === await realpath(tmpdir()) && basename(resolved).startsWith('last-strike-capture-')) {
    await rm(resolved, { recursive: true, force: true })
  }
}

async function select(page, number) {
  await page.keyboard.press('r')
  await page.waitForSelector('#stage[data-screen=playing]')
  await page.keyboard.press(String(number))
  await page.waitForFunction(value => window.lastStrikeTest.state().scenario === value, number)
}

async function open(base, current) {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } })
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (...args) {
      const destination = args[0]
      const result = connect.apply(this, args)
      if (destination instanceof AudioDestinationNode && !window.lastStrikeCaptureStream) {
        const tap = this.context.createMediaStreamDestination()
        connect.call(this, tap)
        window.lastStrikeCaptureStream = tap.stream
      }
      return result
    }
  })
  await page.goto(base + '?showcase=1' + (current ? '&test=1' : ''))
  await page.getByRole('button', { name: 'Play' }).click()
  await page.waitForSelector('#stage[data-screen=playing]')
  if (current) await page.waitForFunction(() => window.lastStrikeTest.tracks().length === 2)
  await page.keyboard.press('1')
  return page
}

async function breakSequence(page, clip) {
  await page.keyboard.press('q')
  await page.waitForTimeout(410)
  await page.keyboard.down('d')
  await page.waitForTimeout(123)
  await page.keyboard.up('d')
  for (const gap of [236, 268, 244]) {
    await page.keyboard.press('j')
    await page.waitForTimeout(gap)
  }
  await page.screenshot({ path: output + '/' + clip + '-marks.png' })
  await page.waitForFunction(() => !document.querySelector('canvas').classList.contains('break-world'))
  await page.waitForTimeout(95)
  await page.screenshot({ path: output + '/' + clip + '-resolve.png' })
  await page.waitForTimeout(680)
}

async function capture(page, clip, act) {
  const folder = join(temp, clip)
  await mkdir(folder)
  const frames = []
  const session = await page.context().newCDPSession(page)
  session.on('Page.screencastFrame', ({ sessionId, metadata, data }) => {
    void session.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
    frames.push({ time: metadata.timestamp, bytes: Buffer.from(data, 'base64') })
  })
  await page.evaluate(() => {
    const recorder = new MediaRecorder(window.lastStrikeCaptureStream)
    const chunks = []
    recorder.ondataavailable = e => chunks.push(e.data)
    window.lastStrikeStopCapture = () => new Promise(resolve => {
      recorder.onstop = () => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.readAsDataURL(new Blob(chunks, { type: recorder.mimeType }))
      }
      recorder.stop()
    })
    recorder.start()
  })
  await session.send('Page.startScreencast', { format: 'jpeg', quality: 91, maxWidth: 1152, maxHeight: 648, everyNthFrame: 1 })
  await act(page, clip)
  await session.send('Page.stopScreencast')
  const audio = await page.evaluate(() => window.lastStrikeStopCapture())
  await session.detach()
  assert.ok(frames.length > 12, clip + ' has too few recorded frames')
  const first = frames[0].time
  const length = Math.floor((frames.at(-1).time - first) * 30)
  let source = 0
  for (let i = 0; i <= length; i++) {
    while (source + 1 < frames.length && frames[source + 1].time <= first + i / 30) source++
    await writeFile(join(folder, 'frame-' + String(i).padStart(4, '0') + '.jpg'), frames[source].bytes)
  }
  await writeFile(join(folder, 'audio.webm'), Buffer.from(audio, 'base64'))
  await new Promise((resolve, reject) => {
    const credits = clip.includes('before') ? [] : ['-metadata',
      'comment=Music by Kevin MacLeod (incompetech.com), CC BY 4.0: https://creativecommons.org/licenses/by/4.0/']
    const encoder = spawn('ffmpeg', ['-nostdin', '-y', '-loglevel', 'error', '-framerate', '30', '-i',
      join(folder, 'frame-%04d.jpg'), '-i', join(folder, 'audio.webm'), '-c:v', 'libx264', '-crf', '20',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', ...credits,
      join(output, clip + '.mp4')], { stdio: 'inherit' })
    encoder.once('error', reject)
    encoder.once('exit', code => code === 0 ? resolve() : reject(new Error('ffmpeg exit ' + code)))
  })
  console.log(clip + ': ' + frames.length + ' CDP frames and game audio')
}
