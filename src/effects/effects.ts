import type Phaser from 'phaser'
import { thunder, type Cue, type Effect } from '../combat/run.ts'
import { FLOOR, HEIGHT, WIDTH, type Direction } from '../config.ts'
import { seeded } from '../assets/roof.ts'
import { fighter } from '../assets/fighters.ts'

type Particle = { x: number, y: number, vx: number, vy: number, life: number, color: number }
type Trace = Cue & { age: number, life: number }
const red = 0xff465d
const cyan = 0x78e5ee
const white = 0xfff3ef
const electric = 0x8cbcff
const electricCore = 0xd8eaff
const roninLight = 0xf78cb2

function bolt(g: Phaser.GameObjects.Graphics, x: number, y: number, side: Direction, height: number,
  alpha: number, bright: boolean) {
  const spine = () => g.beginPath().moveTo(x + 12 * side, y - height)
    .lineTo(x + 29 * side, y - height * .76).lineTo(x + 9 * side, y - height * .62)
    .lineTo(x + 17 * side, y - height * .43).lineTo(x - 6 * side, y - height * .22)
    .lineTo(x + 4 * side, y - height * .14).lineTo(x, y).strokePath()
  if (bright) {
    g.lineStyle(5, electric, .19 * alpha)
    spine()
    g.lineStyle(1, electric, .75 * alpha)
    g.beginPath().moveTo(x + 9 * side, y - height * .62).lineTo(x - 16 * side, y - height * .52)
      .lineTo(x - 9 * side, y - height * .43).lineTo(x - 27 * side, y - height * .36).strokePath()
    g.beginPath().moveTo(x + 17 * side, y - height * .43).lineTo(x + 34 * side, y - height * .39)
      .lineTo(x + 31 * side, y - height * .28).strokePath()
  }
  g.lineStyle(bright ? 2 : 1, bright ? electricCore : electric, alpha)
  spine()
}

export class Effects {
  clock = 0
  weatherClock = 0
  impact = 0
  impactFace: Direction = 1
  zoom = 0
  distortion = 0
  random = seeded(180)
  traces: Trace[] = []
  particles: Particle[] = Array.from({ length: 192 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, color: 0 }))
  rain = Array.from({ length: 95 }, () => [this.random() * WIDTH, this.random() * HEIGHT, 115 + this.random() * 155])
  cursor = 0

  emit(c: Cue) {
    const { kind } = c
    const config: Record<Effect, [number, number, number]> = {
      jump: [0, 0, 0], slash: [0, 0, 0], blade: [0, 0, c.inBreak ? 3 : 0], dash: [0, 0, 0], land: [0, 0, 0],
      parry: [0, 0, 0], break: [0, 0, 0], hit: [0, 1.4, 0], critical: [0, 4.6, 0],
      kill: [0, 2.5, c.enemy === 'ronin' ? .91 : .39],
      death: [17, 4, .62], block: [0, 1.2, 0], perfect: [0, 4.1, 0], shoot: [0, 0, 0],
      stomp: [0, 2.3, .23], mark: [0, .65, 0], resolve: [0, 5.1, .51], rupture: [0, 0, .42],
      entry: [0, 0, c.enemy === 'ronin' ? 1.15 : .52], bossDown: [8, 5.6, .8], debris: [13, .8, 0],
      wave: [0, 0, .48], storm: [0, 1.2, .65], surge: [0, 2.2, .72], wind: [0, 0, .22],
      thunderTell: [0, 0, .24], thunderHit: [9, 2.8, .5], chargeDrop: [4, 0, .36], chargePickup: [5, 0, .42]
    }
    const [count, impact, life] = config[kind]
    const color = kind === 'debris' ? 0x9c8996 : kind === 'thunderHit' ? electric :
      kind === 'chargeDrop' || kind === 'chargePickup' ? cyan : red
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor++ % this.particles.length]
      Object.assign(p, { x: c.x, y: c.y, vx: c.face * (this.random() * 155 - 32), vy: -this.random() * 105,
        life: .12 + this.random() * .28, color: i % 4 === 0 ? white : color })
    }
    if (life) this.traces.push({ ...c, life, age: 0 })
    if (impact >= this.impact) {
      this.impact = impact
      this.impactFace = c.face
    }
    if (kind === 'break') this.distortion = 1
    if (kind === 'resolve' || kind === 'bossDown' || kind === 'perfect') this.zoom = Math.max(this.zoom, kind === 'perfect' ? .017 : .04)
  }

  ghost(x: number, y: number, face: Direction) {
    this.traces.push({ kind: 'dash', x, y, face, age: 0, life: .19 })
  }

  tick(dt: number, active: boolean, frozen: boolean) {
    this.clock += dt
    this.weatherClock += dt * (active ? .17 : 1)
    this.impact *= Math.exp(-dt * 17)
    this.zoom *= Math.exp(-dt * 8)
    this.distortion = Math.max(0, this.distortion - dt * 3.1)
    if (frozen) return
    for (const p of this.particles) {
      if (p.life <= 0) continue
      p.life -= dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy += 255 * dt
      if (p.y > FLOOR) p.life = 0
    }
    for (const trace of this.traces) trace.age += dt * (!active && trace.kind === 'blade' ? 11 : 1)
    this.traces = this.traces.filter(t => t.age < t.life)
  }

  weather(g: Phaser.GameObjects.Graphics, muted: boolean, flashes: boolean, calm: boolean, stormLight = 0) {
    const time = this.weatherClock
    g.clear()
    const storm = time % 31
    const stormCue = this.traces.find(t => t.kind === 'storm')
    const thunderImpact = this.traces.some(t => t.kind === 'thunderHit')
    const bright = flashes && !muted && !calm
    if (stormCue) {
      const decay = 1 - stormCue.age / stormCue.life
      const side = stormCue.x < WIDTH / 2 ? 1 : -1
      if (bright) g.fillStyle(0xa1b3df, decay ** 5 * .105).fillRect(0, 0, WIDTH, HEIGHT)
      bolt(g, stormCue.x, FLOOR - 57, side, FLOOR - 43, decay ** 2 * (bright ? .85 : .36), bright)
    } else if (bright && stormLight < .1 && !thunderImpact && storm > 19 && storm < 19.16) {
      bolt(g, 490, 81, -1, 97, .55 * (19.16 - storm) / .16, false)
    }
    const traffic = (time * 35) % 810 - 90
    const other = WIDTH + 30 - (time * 53 + 200) % 780
    g.fillStyle(0x342632, .85).fillRect(traffic, 181, 21, 3).fillRect(other, 139, 16, 2)
    g.lineStyle(1, muted ? 0xaaaab1 : 0xe35469, .6).lineBetween(traffic - 12, 182, traffic + 8, 182)
    g.lineStyle(1, muted ? 0xaaaab1 : 0x64c9d9, .8).lineBetween(other, 140, other + 10, 140)
    if (calm) return
    for (const origin of [48, 504, 590]) {
      for (let i = 0; i < 7; i++) {
        const rise = (time * 14 + i * 5) % 35
        const glow = (1 - rise / 35) * .075
        g.fillStyle(0xb7abbf, glow).fillRect(origin + rise * (.28 - stormLight * .74), 265 - rise, 6 + rise * .43, 2 + rise * .18)
      }
    }
    const slant = .24 + stormLight * .47
    // Keep each drop on a continuous trajectory as the wind changes.
    for (const [seedX, seedY, speed] of this.rain) {
      const y = (seedY + time * speed) % HEIGHT
      const x = ((seedX - time * speed * .24 - y * stormLight * .47) % WIDTH + WIDTH) % WIDTH
      const length = speed * (.038 + stormLight * .022)
      g.lineStyle(1, muted ? 0xbfc4cc : 0x8c9db8, speed / 1500 * (1 + stormLight * .55))
      g.lineBetween(x, y, x - length * slant, y + length)
    }
  }

  draw(g: Phaser.GameObjects.Graphics, active: boolean, flashes = true, calm = false) {
    for (const t of this.traces) {
      const progress = t.age / t.life
      if (t.kind === 'dash') {
        fighter(g, t.x, t.y, t.face, 'player', 'dash', 0, this.clock, 0, (1 - progress) * .34, flashes)
      } else if (t.kind === 'kill' && t.enemy) {
        fighter(g, t.x + t.face * (1 - Math.exp(-progress * 4)) * (t.variant === 2 ? 24 : 14),
          t.y + 20 + (FLOOR - t.y - 20) * progress, t.face, t.enemy, 'death', 0,
          this.clock, t.age * 1.65, (1 - progress) * .88)
      } else if (t.kind === 'blade' || t.kind === 'rupture') {
        const length = t.kind === 'rupture' ? 37 + progress * 38 : 35 + (t.variant ?? 0) * 7
        const slope = t.variant === 1 ? .51 : t.variant === 2 ? .76 : -.58
        const alpha = (1 - progress) * (t.kind === 'rupture' ? .94 : active ? .53 : .3)
        g.lineStyle(3, red, alpha * .48).lineBetween(t.x, t.y, t.x + length * t.face, t.y + length * slope)
        g.lineStyle(1, white, alpha).lineBetween(t.x + 2 * t.face, t.y, t.x + (length - 2) * t.face, t.y + length * slope)
      } else if (t.kind === 'resolve' || t.kind === 'stomp' || t.kind === 'death') {
        const spread = t.kind === 'resolve' ? 195 : t.kind === 'death' ? 73 : 101
        const edge = spread * (1 - (1 - progress) ** 2)
        const alpha = (1 - progress) ** 2
        for (const side of t.kind === 'stomp' ? [t.face] : [-1, 1]) {
          g.fillStyle(red, alpha * .76).fillTriangle(t.x + side * edge, t.y - 3,
            t.x + side * (edge + 26), t.y, t.x + side * (edge - 43), t.y + 5)
          g.lineStyle(1, white, alpha).lineBetween(t.x + side * edge, t.y - 2, t.x + side * (edge + 52), t.y)
        }
      } else if (t.kind === 'entry' && t.enemy === 'ronin') {
        const fade = Math.sin(progress * Math.PI)
        const width = calm ? 25 : 23 + progress * 49
        g.fillStyle(roninLight, fade * .16).fillTriangle(t.x - width, t.y, t.x + width, t.y, t.x + 11, t.y - 96)
        g.lineStyle(1, roninLight, fade * .75).lineBetween(t.x - width, t.y - 1, t.x - 12, t.y - 1)
          .lineBetween(t.x + 12, t.y - 1, t.x + width, t.y - 1)
        if (!calm) g.lineStyle(1, white, fade * (flashes ? .57 : .24))
          .lineBetween(t.x + 27, t.y - 69 - progress * 14, t.x + 12, t.y - 47 - progress * 14)
      } else if (t.kind === 'entry') {
        const fade = Math.sin(progress * Math.PI)
        const rise = t.y - 36 * fade
        g.fillStyle(0xad8f9f, fade * .21).fillTriangle(t.x - 17, t.y, t.x + 15, t.y, t.x + 12, rise)
        g.lineStyle(1, 0xad8f9f, fade * .78).lineBetween(t.x + 13, t.y, t.x + 12, rise)
        g.fillStyle(cyan, fade * .63).fillRect(t.x - 11, t.y - 1, 23, 1)
      } else if (t.kind === 'bossDown') {
        const fade = 1 - progress
        const span = calm ? 48 : 48 + 72 * (1 - fade ** 3)
        const a = t.x - span * t.face
        const b = t.x + span * t.face
        g.fillStyle(roninLight, fade ** 2 * .68).fillTriangle(a, t.y + 14, b, t.y - 24, t.x + 11 * t.face, t.y + 4)
        g.lineStyle(1, flashes ? white : roninLight, fade * .84).lineBetween(a, t.y + 14, b, t.y - 24)
      } else if (t.kind === 'surge') {
        const fade = Math.sin(progress * Math.PI)
        const width = calm ? 24 : 47 * (1 - progress) + 14
        for (const side of [-1, 1]) {
          const edge = t.x + width * side
          g.lineStyle(1, roninLight, fade * .61).lineBetween(edge, t.y - 2, edge - side * 18, t.y - 2)
          if (!calm) g.beginPath().moveTo(edge, t.y - 3).lineTo(edge - side * 7, t.y - 14 - progress * 24)
            .lineTo(edge - side * 2, t.y - 23 - progress * 27).strokePath()
        }
      } else if (t.kind === 'thunderTell') {
        g.lineStyle(1, electric, (1 - progress) * .65)
        g.beginPath().moveTo(t.x - 5, t.y - 21).lineTo(t.x, t.y - 16).lineTo(t.x + 5, t.y - 21).strokePath()
      } else if (t.kind === 'thunderHit') {
        const alpha = 1 - progress
        const bright = flashes && !active && !calm
        const side = t.x < WIDTH / 2 ? 1 : -1
        bolt(g, t.x, t.y, side, t.y + 2, alpha ** 3 * (bright ? .94 : .48), bright)
        const width = thunder.radius * (calm ? 1 : 1 - alpha ** 4)
        g.fillStyle(electric, alpha * .28).fillRect(t.x - thunder.radius, t.y - 2, thunder.radius * 2, 2)
        g.lineStyle(1, electricCore, alpha * .68).lineBetween(t.x - width, t.y + 2, t.x + width, t.y + 2)
      } else if (t.kind === 'chargeDrop' || t.kind === 'chargePickup') {
        const width = calm ? 7 : 5 + progress * 14
        const y = t.y - (calm ? 0 : progress * (t.kind === 'chargePickup' ? 12 : 5))
        g.lineStyle(1, cyan, (1 - progress) * .71).lineBetween(t.x - width, y, t.x - width + 4, y - 3)
          .lineBetween(t.x + width, y, t.x + width - 4, y - 3)
      } else if (!calm && t.kind === 'wind') {
        const color = t.enemy === 'shooter' || t.enemy === 'ronin' && t.variant === 2 ? 0xffbc8a : roninLight
        const x = t.x + t.face * (12 + progress * 10)
        g.lineStyle(1, color, (1 - progress) * .62).lineBetween(x, t.y - 6, x + t.face * 5, t.y)
          .lineBetween(x + t.face * 5, t.y, x, t.y + 6)
      } else if (!calm && t.kind === 'wave') {
        const width = 44 + progress * 142
        g.lineStyle(1, 0xb994a8, (1 - progress) * .36).lineBetween(t.x - width, FLOOR + 3, t.x - width + 38, FLOOR + 3)
          .lineBetween(t.x + width - 38, FLOOR + 3, t.x + width, FLOOR + 3)
      }
    }
    for (const p of calm ? [] : this.particles) {
      if (p.life > 0) g.fillStyle(p.color, Math.min(1, p.life * 4)).fillRect(p.x | 0, p.y | 0, Math.abs(p.vx) > 85 ? 4 : 2, 1)
    }
    if (active) {
      g.fillStyle(0x100f19, .68).fillRect(0, 0, WIDTH, 5).fillRect(0, HEIGHT - 5, WIDTH, 5)
    }
  }
}
