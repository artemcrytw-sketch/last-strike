import Phaser from 'phaser'
import { rooftop } from '../assets/roof.ts'
import { fighter } from '../assets/fighters.ts'
import { AudioManager } from '../audio/audio.ts'
import { Run, thunder } from '../combat/run.ts'
import { clamp, direction, enemyData, FLOOR, groundReach, groundWave, HEIGHT, slashes, STEP, WIDTH } from '../config.ts'
import { Effects } from '../effects/effects.ts'
import { PixelEffects } from '../effects/pixel-effects.ts'
import type { Enemy } from '../entities/enemy.ts'
import type { Action, Pose } from '../entities/player.ts'
import { UI } from '../ui/ui.ts'

const inputs: Record<string, Action> = {
  Space: 'jump', KeyJ: 'slash', KeyK: 'parry', ShiftLeft: 'dash', ShiftRight: 'dash', KeyQ: 'break'
}
const moveKeys = ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight']
const muted = 0xc3bbc5

export class RoofScene extends Phaser.Scene {
  private run!: Run
  private art!: ReturnType<typeof rooftop>
  private actors!: Phaser.GameObjects.Graphics
  private weather!: Phaser.GameObjects.Graphics
  private effects = new Effects()
  private pixels = new PixelEffects(this)
  private audio = new AudioManager()
  private ui!: UI
  private keys = new Set<string>()
  private showcase = new URLSearchParams(location.search).get('showcase') === '1'
  private scenario = 1
  private debt = 0
  private hudClock = 0
  private deathClock = 0
  private dashClock = 0
  private breakPose = 0
  private victoryPose = 0
  private idleFor = 0
  private tint = -1
  private stormLight = 0
  private calmWeather = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor() { super('rooftop') }

  preload() { this.pixels.preload() }

  create() {
    this.art = rooftop(this)
    this.weather = this.add.graphics().setDepth(1)
    this.actors = this.add.graphics().setDepth(2)
    this.pixels.create(this.calmWeather)
    this.ui = new UI(this.showcase, cmd => {
      this.audio.start()
      if (cmd === 'start') this.begin()
      else if (cmd === 'resume') this.ui.show('playing')
      else if (cmd === 'menu') this.toMenu()
      else if (cmd === 'back') this.ui.show(this.ui.returnTo)
      else {
        this.ui.returnTo = this.ui.screen === 'paused' ? 'paused' : 'menu'
        this.ui.show(cmd)
      }
    })
    this.run = new Run(0, () => undefined)
    this.ui.show('menu')
    const canvas = this.game.canvas
    canvas.tabIndex = -1
    canvas.setAttribute('aria-label', 'LAST STRIKE')
    canvas.addEventListener('contextmenu', this.context)
    canvas.addEventListener('pointerdown', this.pointer)
    window.addEventListener('keydown', this.keyDown)
    window.addEventListener('keyup', this.keyUp)
    window.addEventListener('blur', this.pauseOnBlur)
    document.addEventListener('visibilitychange', this.visibility)
    this.events.once('shutdown', () => {
      canvas.removeEventListener('contextmenu', this.context)
      canvas.removeEventListener('pointerdown', this.pointer)
      window.removeEventListener('keydown', this.keyDown)
      window.removeEventListener('keyup', this.keyUp)
      window.removeEventListener('blur', this.pauseOnBlur)
      document.removeEventListener('visibilitychange', this.visibility)
    })
    if (import.meta.env.DEV && this.showcase && new URLSearchParams(location.search).get('test') === '1') {
      Object.assign(window, { lastStrikeTest: {
        state: () => this.run,
        frameRate: () => this.game.loop.actualFps,
        tracks: () => this.audio.tracks,
        sprites: () => this.children.list.flatMap(obj =>
          obj instanceof Phaser.GameObjects.Sprite && obj.visible ? [obj.texture.key] : [])
      } })
    }
  }

  private context = (event: Event) => event.preventDefault()
  private keyUp = (e: KeyboardEvent) => this.keys.delete(e.code)
  private visibility = () => { if (document.hidden) this.pauseOnBlur() }
  private pauseOnBlur = () => {
    this.keys.clear()
    if (this.ui.screen === 'playing' && !this.run.dead) this.pause()
  }

  private pause() {
    this.keys.clear()
    this.run.player.buffers.clear()
    this.ui.show('paused')
  }

  private keyDown = (event: KeyboardEvent) => {
    const { code } = event
    const screen = this.ui.screen
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (screen === 'playing' && (moveKeys.includes(code) || inputs[code])) event.preventDefault()
    if (event.repeat) return
    if (code === 'Escape') {
      if (screen === 'playing' && !this.run.dead) this.pause()
      else if (screen === 'paused') this.ui.show('playing')
      else if (screen === 'controls' || screen === 'settings') this.ui.show(this.ui.returnTo)
      return
    }
    if (code === 'Enter' && screen === 'menu' && !(event.target instanceof HTMLButtonElement)) {
      this.audio.start()
      this.begin()
      return
    }
    if (code === 'KeyR' && (screen === 'dead' || screen === 'playing' || screen === 'paused')) {
      this.audio.start()
      this.begin()
      return
    }
    if (screen !== 'playing') return
    if (this.showcase && /^Digit[1-6]$/.test(code)) {
      this.scenario = Number(code.slice(-1))
      this.begin()
      return
    }
    if (this.showcase && code === 'KeyH') this.ui.hideHud = !this.ui.hideHud
    if (moveKeys.includes(code)) {
      this.cancelIdlePose()
      this.keys.add(code)
    }
    if (inputs[code]) {
      this.cancelIdlePose()
      this.run.input(inputs[code])
    }
  }

  private pointer = (event: PointerEvent) => {
    if (this.ui.screen !== 'playing' || (event.button !== 0 && event.button !== 2)) return
    event.preventDefault()
    const bounds = this.game.canvas.getBoundingClientRect()
    const { x } = this.cameras.main.getWorldPoint(
      (event.clientX - bounds.left) * WIDTH / bounds.width,
      (event.clientY - bounds.top) * HEIGHT / bounds.height)
    this.cancelIdlePose()
    const offset = x - this.run.player.x
    this.run.input(event.button === 0 ? 'slash' : 'parry', Math.abs(offset) < .5 ? undefined : direction(offset))
  }

  private cancelIdlePose() {
    this.idleFor = 0
    this.victoryPose = 0
  }

  private begin() {
    this.keys.clear()
    this.effects = new Effects()
    this.pixels.reset()
    this.audio.begin()
    this.cancelIdlePose()
    this.deathClock = this.debt = this.hudClock = this.dashClock = this.breakPose = 0
    this.stormLight = 0
    let next: Run | undefined
    next = new Run(this.showcase ? this.scenario : 0, cue => {
      this.effects.emit(cue)
      this.pixels.cue(cue, this.ui.save.settings.flashes)
      this.audio.cue(cue, next?.player.x ?? WIDTH / 2)
      if (cue.kind === 'break') this.breakPose = .29
      if (cue.kind === 'bossDown') this.victoryPose = 1.3
    })
    this.run = next
    this.ui.show('playing')
  }

  private toMenu() {
    this.keys.clear()
    this.effects = new Effects()
    this.pixels.reset()
    this.cancelIdlePose()
    this.run = new Run(0, () => undefined)
    this.breakPose = 0
    this.ui.show('menu')
  }

  update(_time: number, ms: number) {
    const dt = Math.min(.05, ms / 1000)
    const { run, ui, effects } = this
    const playing = ui.screen === 'playing'
    const paused = ui.screen === 'paused' || ((ui.screen === 'settings' || ui.screen === 'controls') && ui.returnTo === 'paused')
    if (!paused) effects.tick(dt, run.meter.active, run.hitstop > 0 && !run.dead)
    if (playing && !run.dead) {
      run.move = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'))
      this.debt += dt
      while (this.debt >= STEP) {
        this.debt -= STEP
        run.tick(STEP)
      }
    }
    if (run.dead && !paused) {
      this.deathClock += dt
      if (playing && this.deathClock >= .53) ui.result(run)
    }
    const boss = run.enemies.find(e => e.hp > 0 && e.kind === 'ronin')
    const phaseTwo = !!boss && boss.hp <= 4
    const storm = run.waves.stage === 'warning'
    const recovering = run.waves.stage === 'recovery'
    if (!paused) {
      const exposure = phaseTwo ? 1 : boss ? .8 : storm ? .94 :
        recovering ? 0 : run.waves.stage === 'endless' ? run.lightning ? .67 : .28 : run.waves.wave === 2 ? .36 : 0
      this.stormLight += (exposure - this.stormLight) * (1 - Math.exp(-dt * (storm ? 2.5 : 1.6)))
      this.breakPose = Math.max(0, this.breakPose - dt)
      this.victoryPose = Math.max(0, this.victoryPose - dt)
      this.dashClock -= dt
      this.idleFor = run.player.pose === 'idle' && !run.dead ? this.idleFor + dt : 0
    }
    if (run.player.dash > 0 && this.dashClock <= 0 && playing && !run.dead) {
      effects.ghost(run.player.x, run.player.y, run.player.facing)
      this.dashClock = .038
    }
    this.hudClock -= dt
    if (this.hudClock <= 0) {
      ui.update(run)
      this.hudClock = .05
    }
    this.pixels.update(run.meter.active, run.hitstop > 0, paused, ui.save.settings.flashes)
    this.audio.update(ui.save.settings, {
      playing, paused, dead: run.dead, breaking: run.meter.active,
      boss: !!boss, phaseTwo, storm, recovering,
      wave: run.waves.wave, combo: run.score.combo, danger: run.enemies.length
    })
    this.paint()
  }

  private paint() {
    const { run, art, effects } = this
    const g = this.actors
    const p = run.player
    const active = run.meter.active
    const menu = this.ui.screen === 'menu' || (this.ui.returnTo === 'menu' && ['settings', 'controls'].includes(this.ui.screen))
    const { shake, flashes } = this.ui.save.settings
    const clock = effects.clock
    const exposure = Math.round(this.stormLight * 24)
    const tint = active ? muted : 0xff0000 | (255 - exposure * 5) << 8 | (255 - exposure * 3)
    if (this.tint !== tint) {
      this.tint = tint
      for (const layer of [art.sky, ...art.city]) layer.setTint(tint)
      art.deck.setTint(active ? muted : 0xff0000 | (255 - exposure * 2) << 8 | (255 - exposure))
      this.game.canvas.classList.toggle('break-world', active)
    }
    const pan = menu ? Math.sin(clock * .2) * 9 : clamp((WIDTH / 2 - p.x) * .028, -8, 8)
    const distortion = shake && !this.calmWeather ? effects.distortion ** 2 : 0
    art.city.forEach((layer, i) => {
      const wave = Math.sin(clock * 24 + i) * distortion
      layer.setPosition(Math.round(-16 + pan * (i + 1) / 3 + wave * (i + 1) * 2), wave * 2)
      layer.setScale(1 + .026 * distortion, 1 - .018 * distortion).setRotation(wave * .012)
    })
    const camera = this.cameras.main
    const cameraMotion = shake && !this.calmWeather
    camera.setZoom(1 + (cameraMotion ? effects.zoom : 0))
    camera.setPosition(cameraMotion ? effects.impactFace * Math.cos(clock * 80) * effects.impact : 0,
      cameraMotion ? Math.sin(clock * 73) * effects.impact * .36 : 0)
    effects.weather(this.weather, active, flashes, this.calmWeather, this.stormLight)
    g.clear()
    if (active) g.fillStyle(0x171622, .23).fillRect(0, 0, WIDTH, HEIGHT)

    if (run.lightning) {
      const { x, remaining } = run.lightning
      const focus = 1 - remaining / thunder.warning
      const radius = thunder.radius
      g.fillStyle(0x65bbf2, .09 + .16 * focus).fillRect(x - radius, FLOOR - 11, radius * 2, 16)
      g.lineStyle(1, 0xc6ecff, .75).lineBetween(x - radius, FLOOR + 5, x + radius, FLOOR + 5)
      for (const edge of [x - radius, x + radius]) {
        g.fillStyle(0xb5e5fd, .9).fillRect(edge - 1, FLOOR - 12, 2, 17)
      }
      g.fillStyle(0xe3f6ff, .9).fillRect(x - radius, FLOOR + 7, radius * 2 * focus, 2)
      g.lineStyle(1, 0xa6d9ff, .65).lineBetween(x - 3, FLOOR - 23, x + 3, FLOOR - 23)
      g.lineBetween(x + 3, FLOOR - 23, x - 2, FLOOR - 16)
    }

    for (const [index, prop] of run.props.entries()) {
      if (!prop.hp) {
        g.fillStyle(0x15141d).fillRect(prop.x - 6, FLOOR - 2, 12, 3)
        continue
      }
      const y = FLOOR - (index % 2 ? 12 : 9)
      g.fillStyle(0x15141f).fillRect(prop.x - 6, y, 13, FLOOR - y)
      g.fillStyle(0x645162).fillRect(prop.x - 6, y, 13, 1)
      g.fillStyle(prop.cache ? 0x75d4d7 : index % 2 ? 0x684050 : 0xbf7a88, .85).fillRect(prop.x - 4, y + 3, 9, 2)
      if (prop.cache) g.fillStyle(0xc2f9ef).fillRect(prop.x, y + 2, 2, 5)
    }
    for (const x of run.charges) {
      const y = FLOOR - 10 + (this.calmWeather ? 0 : 2 * Math.sin(clock * 5 + x))
      g.fillStyle(0x66cbd8, .23).fillEllipse(x, FLOOR + 2, 20, 4)
      g.fillStyle(0x66cbd8).fillTriangle(x, y - 6, x - 5, y, x + 5, y)
      g.fillTriangle(x, y + 6, x - 5, y, x + 5, y)
      g.fillStyle(0xe5ffe7).fillRect(x - 1, y - 2, 2, 4)
    }

    for (const e of run.enemies) if (e.hp > 0) this.paintEnemy(e, active ? effects.weatherClock : clock)
    for (const b of run.bullets) {
      if (!b.alive) continue
      const color = b.friendly ? 0x64c9d9 : b.wave ? 0xffa46f : 0xf23850
      if (b.wave) g.fillStyle(color, .6).fillTriangle(b.x - direction(b.vx) * 25, b.y + 3,
        b.x, b.y - 7, b.x + direction(b.vx) * 6, b.y + 3)
      g.lineStyle(2, color, .83).lineBetween(b.x - direction(b.vx) * 13, b.y, b.x, b.y)
      g.fillStyle(0xf2edf0).fillRect(b.x - 1, b.y - 1, 3, 2)
    }

    const playerX = menu ? 467 : p.x
    this.shadow(playerX, FLOOR, 24 - (FLOOR - p.y) * .27)
    const idleCycle = this.idleFor % 6.3
    const resting = this.idleFor > .24 && !menu
    const pose = p.pose !== 'idle' ? p.pose : this.breakPose > 0 ? 'break' : this.victoryPose > 0 ? 'victory' :
      resting && idleCycle > 4.1 && idleCycle < 4.52 ? 'flick' :
      resting && idleCycle > 1 && idleCycle < 2.7 && run.score.combo > 0 ? 'breath' :
      run.enemies.some(e => e.hp > 0) ? 'ready' : 'idle'
    const phase = run.dead ? this.deathClock : p.attack ? p.attack.elapsed / slashes[p.attack.index].length :
      pose === 'flick' ? (idleCycle - 4.1) / .42 : pose === 'break' ? 1 - this.breakPose / .29 :
      pose === 'victory' ? 1 - this.victoryPose / 1.3 : 0
    const facing = p.attack?.facing ?? p.facing
    fighter(g, playerX, p.y, menu ? -1 : facing, 'player', pose, p.stride, clock, phase, 1, false, p.attack?.index)
    if (pose === 'flick' && phase < .55 && !this.calmWeather) {
      for (let i = 0; i < 4; i++) g.fillStyle(0xa1cddc, .65 - phase)
        .fillRect(p.x + p.facing * (18 + i * 2 + phase * 15), p.y - 29 + i * 3 + phase * 15, 2, 1)
    }
    if (p.parry > 0) {
      g.lineStyle(1, 0x64c9d9, .7).lineBetween(p.x + p.facing * 9, p.y - 8, p.x + p.facing * 22, p.y - 41)
    }
    effects.draw(g, active, flashes, this.calmWeather)
  }

  private paintEnemy(e: Enemy, clock: number) {
    const g = this.actors
    const phaseTwo = e.kind === 'ronin' && e.hp <= 4
    const slam = e.kind === 'ronin' && e.pattern === 4
    const ranged = e.kind === 'shooter' || e.kind === 'ronin' && e.pattern === 2
    const fake = e.state === 'feint'
    const preparing = fake || e.state === 'wind' || e.state === 'burst' || e.state === 'surge'
    const swingPhase = clamp(1 - e.swing / .19, 0, 1)
    const pose: Pose = e.state === 'stun' || e.flash > .06 ? 'hurt' : preparing ? ranged ? 'aim' : 'wind' :
      e.state === 'lunge' ? 'dash' : e.state === 'hop' ? 'jump' : e.swing > 0 ? 'slash' :
      e.state === 'chase' || e.state === 'retreat' ? 'run' : 'idle'
    if (preparing) {
      const color = slam ? 0xffa765 : fake ? 0xc79bb1 : ranged ? 0xffbc8a : 0xff536c
      const ground = slam ? groundWave.ronin : e.kind === 'tank' ? groundWave.enforcer : undefined
      const reach = ground ? groundReach(ground) : ranged ? 204 : e.kind === 'ronin' ? [54, 123, 205, 114][e.pattern] :
        e.kind === 'runner' && e.pattern === 1 ? 82 : enemyData[e.kind].range + 8
      const alpha = clamp(.86 - e.timer, .20, .85) * (fake ? .42 : 1)
      const tellY = ranged ? FLOOR - 23 : ground ? FLOOR - 5 : FLOOR - 17
      if (e.state !== 'surge') {
        for (const side of slam ? [-1, 1] : [e.facing]) {
          for (let step = 12; step < reach; step += ranged ? 13 : 9) {
            const x = e.x + side * step
            g.lineStyle(1, color, alpha).lineBetween(x, tellY, x + side * (ranged ? 7 : 4), tellY)
            if (slam) g.lineBetween(x, tellY, x - 3 * side, tellY - 3)
          }
          if (ground) g.fillStyle(color, alpha).fillRect(e.x + side * reach - 1, tellY - 4, 2, 7)
        }
      }
      g.fillStyle(color, alpha + .1).fillTriangle(e.x - 5, e.y - 53, e.x + 5, e.y - 53, e.x, e.y - 46)
    }
    this.shadow(e.x, FLOOR, e.kind === 'ronin' ? 32 : e.kind === 'tank' ? 29 : 19)
    fighter(g, e.x, e.y, e.facing, e.kind, pose, e.stride, clock,
      preparing ? clamp(1 - e.timer / .7, 0, 1) : swingPhase,
      e.state === 'arrival' ? clamp(1 - e.timer / (e.kind === 'ronin' ? 1.22 : .7), .13, 1) : 1,
      this.ui.save.settings.flashes && e.flash > .12, e.kind === 'tank' || slam ? 2 : e.pattern === 1 ? 1 : 0, phaseTwo)
    if (e.swing > 0 && e.state !== 'stun' && !ranged) {
      const reach = enemyData[e.kind].range + 8
      const alpha = (1 - swingPhase) * .72
      g.fillStyle(0xf45c70, alpha).fillTriangle(e.x + e.facing * 13, e.y - 27,
        e.x + e.facing * reach, e.y - 21 + swingPhase * 6, e.x + e.facing * 28, e.y - 18)
    }
    if (e.marks) {
      const x = e.x
      const y = e.y
      g.lineStyle(2, 0xff4961, .85).lineBetween(x - 12, y - 9, x + 13, y - 32)
      if (e.marks > 1) g.lineStyle(1, 0xffdfeb, .88).lineBetween(x - 8, y - 34, x + 11, y - 12)
      const dots = Math.min(e.marks, 9)
      for (let i = 0; i < dots; i++) g.fillStyle(0xffe6e9).fillRect(x - dots * 2 + i * 4, y - 49, 2, 2)
    }
  }

  private shadow(x: number, y: number, w: number) {
    this.actors.fillStyle(0x080a11, .7).fillEllipse(x, y + 1, Math.max(7, w), 4)
    this.actors.fillStyle(0xa15c70, .29).fillRect(x - 6, y + 4, 12, 1)
  }
}
