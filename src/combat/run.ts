import { clamp, direction, enemyData, FLOOR, groundWave, LEFT, RIGHT, slashes, timing, type Direction, type Kind } from '../config.ts'
import { meleeTurn, spawnEnemy, tickEnemy, type Enemy } from '../entities/enemy.ts'
import { createPlayer, tickPlayer, type Action } from '../entities/player.ts'
import { Score } from '../systems/score.ts'
import { Waves } from '../systems/waves.ts'
import { Break } from './break.ts'
import { crossesSegment, withinStrike } from './geometry.ts'

export type Effect = Action | 'land' | 'blade' | 'hit' | 'critical' | 'kill' | 'death' | 'block' | 'perfect' | 'shoot' | 'stomp' |
  'mark' | 'resolve' | 'rupture' | 'entry' | 'bossDown' | 'debris' | 'wave' | 'storm' | 'surge' | 'wind' |
  'thunderTell' | 'thunderHit' | 'chargeDrop' | 'chargePickup'
export type Cue = { kind: Effect, x: number, y: number, face: Direction, variant?: number, enemy?: Kind, inBreak?: boolean }
type Bullet = { alive: boolean, x: number, y: number, vx: number, friendly: boolean, wave: boolean, remaining: number }
export const thunder = { radius: 36, warning: 1.05 }

export class Run {
  player = createPlayer()
  enemies: Enemy[] = []
  bullets: Bullet[] = []
  props = [{ x: 89, hp: 1, cache: false }, { x: 234, hp: 1, cache: true },
    { x: 444, hp: 1, cache: true }, { x: 548, hp: 1, cache: false }]
  charges: number[] = []
  lightning: { x: number, remaining: number } | null = null
  score = new Score()
  waves = new Waves()
  meter = new Break()
  hitstop = 0
  dead = false
  message = ''
  messageTime = 0
  move = 0
  readonly scenario: number
  readonly effect: (cue: Cue) => void
  private nextId = 1
  private stormCooldown = 4.8

  constructor(scenario: number, effect: (cue: Cue) => void) {
    this.scenario = scenario
    this.effect = effect
    if (scenario === 1 || scenario === 2 || scenario === 5) this.meter.charge = 100
    if (scenario === 1) {
      this.add('runner', 356)
      this.add('tank', 371)
      this.add('shooter', 233)
    } else if (scenario === 2) {
      this.waves.wave = 3
      this.waves.stage = 'duel'
      this.add('ronin', 485)
    } else if (scenario === 3) {
      const hunter = this.add('runner', 346)
      hunter.state = 'wind'
      hunter.timer = .9
    } else if (scenario === 4) {
      for (const x of [348, 377, 403, 435]) {
        const hunter = this.add('runner', x)
        hunter.state = 'recover'
        hunter.timer = 1.1 + (x - 348) / 160
      }
    } else if (scenario === 5) {
      this.waves.wave = 3
      this.waves.stage = 'duel'
      const ronin = this.add('ronin', 355)
      ronin.hp = 1
      ronin.state = 'recover'
      ronin.timer = .95
    } else if (scenario === 6) {
      this.waves.wave = 3
      this.waves.stage = 'warning'
      this.waves.next = 2.6
      this.announceStorm()
    }
  }

  add(kind: Kind, x: number) {
    const e = spawnEnemy(this.nextId++, kind, x, direction(this.player.x - x))
    this.enemies.push(e)
    this.effect({ kind: 'entry', x, y: FLOOR, face: e.facing, enemy: kind })
    if (kind === 'ronin') this.say('ronin', 2.4)
    return e
  }

  input(action: Action, aim?: Direction) {
    if (!this.dead) this.player.buffers.set(action, { time: timing.buffer, aim })
  }

  tick(dt: number) {
    if (this.dead) return
    this.hitstop -= dt
    if (this.hitstop > 0) return
    const p = this.player
    this.score.tick(dt)
    this.messageTime -= dt
    if (p.buffers.delete('break') && this.meter.activate()) {
      this.emit('break', p.x, p.y - 20)
      this.say('breakActive', 1)
    }
    tickPlayer(p, dt, this.move, action => this.emit(action, p.x, p.y, p.attack?.index))
    this.slash()
    if (!this.meter.active && this.meter.charge < 100 && Math.abs(p.y - FLOOR) < 22) {
      const charge = this.charges.findIndex(x => Math.abs(x - p.x) < 13)
      if (charge >= 0) {
        const [x] = this.charges.splice(charge, 1)
        this.meter.gain(25)
        this.emit('chargePickup', x, FLOOR - 10)
      }
    }
    if (this.meter.tick(dt)) {
      this.resolveBreak()
      return
    }
    const world = dt * (this.meter.active ? timing.worldScale : 1)
    const melee = meleeTurn(this.enemies, p.x)
    for (const e of this.enemies) {
      if (e.hp <= 0 || this.dead) continue
      const toward = direction(p.x - e.x)
      const blocked = this.enemies.some(other => other !== e && other.hp > 0 && other.state !== 'hop' &&
        (other.x - e.x) * toward > 0 && Math.abs(other.x - e.x) < 23)
      const before = e.state
      tickEnemy(e, world, p.x, e === melee || e.kind === 'shooter' || e.kind === 'ronin', blocked ? 0 : 1,
        attacker => this.enemyStrike(attacker))
      if (before !== e.state && (e.state === 'wind' || e.state === 'feint') &&
          (e.kind !== 'runner' || e.pattern === 1)) {
        this.effect({ kind: 'wind', x: e.x, y: e.y - 24, face: e.facing, enemy: e.kind, variant: e.pattern })
      }
    }
    if (!this.dead) {
      this.projectiles(world)
      if (!this.dead) this.tickLightning(world)
      this.enemies = this.enemies.filter(e => e.hp > 0)
      if (!this.dead && (!this.scenario || this.scenario === 6)) {
        const event = this.waves.tick(this.score.time, this.enemies.length, (kind, x) => this.add(kind, x), p.x)
        if (event === 'storm') this.announceStorm()
        if (event === 'wave') {
          this.bullets.length = 0
          this.lightning = null
          this.stormCooldown = 4.8
          this.say(this.waves.wave === 2 ? 'reinforcements' : 'endlessWave', 1.5)
          this.emit('wave', p.x, FLOOR, this.waves.wave)
        }
      }
    }
  }

  private announceStorm() {
    this.bullets.length = 0
    this.lightning = null
    this.stormCooldown = 4.8
    this.say('stormWarning', 2.6)
    this.emit('storm', this.waves.gateX, FLOOR)
  }

  private tickLightning(dt: number) {
    const p = this.player
    if (this.lightning) {
      this.lightning.remaining -= dt
      if (this.lightning.remaining > 0) return
      const { x } = this.lightning
      this.lightning = null
      this.stormCooldown = 6.8
      this.emit('thunderHit', x, FLOOR)
      if (Math.abs(p.x - x) <= thunder.radius && p.dash <= 0) {
        this.die()
        return
      }
      for (const e of this.enemies) {
        if (e.hp <= 0 || Math.abs(e.x - x) > thunder.radius || e.state === 'arrival' || e.state === 'surge') continue
        const face = direction(e.x - x)
        if (this.meter.active) {
          e.marks += 2
          e.markedBy = face
          this.emit('mark', e.x, e.y - 22, 2)
        } else this.damage(e, 2, false, face, 2)
      }
      return
    }
    const enemy = this.enemies.some(e => e.hp > 0 && (e.kind !== 'ronin' || e.hp <= 4))
    if (!enemy || (this.waves.wave < 2 || this.waves.stage === 'recovery')) return
    this.stormCooldown -= dt
    if (this.stormCooldown > 0) return
    const x = clamp(p.x, LEFT + 18, RIGHT - 18)
    this.lightning = { x, remaining: thunder.warning }
    this.emit('thunderTell', x, FLOOR)
  }

  private slash() {
    const p = this.player
    const a = p.attack
    if (!a) return
    const data = slashes[a.index]
    if (a.elapsed < data.start || a.elapsed > data.end) return
    const center = p.y - (p.grounded ? 19 : 14)
    if (!a.visual) {
      a.visual = true
      this.effect({ kind: 'blade', x: p.x, y: center, face: a.facing, variant: a.index, inBreak: this.meter.active })
    }
    for (const e of this.enemies) {
      if (e.hp <= 0 || a.hits.has(e.id) || !withinStrike(p.x, center, a.facing, e.x, e.y - 20, data.reach, 28)) continue
      a.hits.add(e.id)
      if (e.kind === 'ronin' && (e.state === 'arrival' || e.state === 'surge')) continue
      if ((e.kind === 'ronin' || e.kind === 'tank' && a.index !== 2) && !this.meter.active &&
          e.state === 'chase' && e.facing !== a.facing) {
        e.flash = .075
        this.freeze(.028)
        this.effect({ kind: 'block', x: e.x - a.facing * 8, y: e.y - 23, face: a.facing, enemy: e.kind })
        continue
      }
      const damage = e.kind === 'tank' && e.state === 'stun' ? 2 : 1
      if (this.meter.active) {
        e.marks += damage
        e.markedBy = a.facing
        this.emit('mark', e.x, e.y - 22, a.index)
        this.freeze(.019)
      } else {
        this.damage(e, damage, false, a.facing, a.index)
      }
    }
    for (const prop of this.props) {
      if (prop.hp && withinStrike(p.x, center, a.facing, prop.x, FLOOR - 7, data.reach, 27)) {
        prop.hp = 0
        this.emit('debris', prop.x, FLOOR - 7)
        if (prop.cache) {
          this.charges.push(prop.x)
          this.emit('chargeDrop', prop.x, FLOOR - 10)
        }
      }
    }
  }

  private enemyStrike(e: Enemy) {
    if (e.kind === 'ronin' && e.pattern === 4) {
      const { offset, speed } = groundWave.ronin
      this.shoot(e.x - offset, FLOOR - 5, -speed, true)
      this.shoot(e.x + offset, FLOOR - 5, speed, true)
      this.effect({ kind: 'stomp', x: e.x, y: FLOOR - 3, face: e.facing, enemy: e.kind, variant: 4 })
      return
    }
    if (e.kind === 'shooter' || e.kind === 'ronin' && e.pattern === 2) {
      this.shoot(e.x + 14 * e.facing, FLOOR - 23, e.facing * (e.kind === 'ronin' ? 325 : 265))
      this.effect({ kind: 'shoot', x: e.x + 16 * e.facing, y: FLOOR - 23, face: e.facing, enemy: e.kind })
      return
    }
    const p = this.player
    const reach = e.state === 'lunge' ? 34 : enemyData[e.kind].range + 8
    if (!withinStrike(e.x, e.y - 20, e.facing, p.x, p.y - 19, reach, 24)) {
      if (e.kind === 'tank' && e.state !== 'lunge') this.stomp(e)
      return
    }
    e.hit = true
    if (this.canParry(e.x)) {
      e.state = 'stun'
      e.timer = e.kind === 'ronin' ? 1.15 : 1.05
      e.knock = p.facing * 75
      this.perfect(false)
    } else if (p.dash <= 0) this.die()
    else if (e.kind === 'tank') this.stomp(e)
  }

  private stomp(e: Enemy) {
    const { offset, speed } = groundWave.enforcer
    this.shoot(e.x + e.facing * offset, FLOOR - 5, e.facing * speed, true)
    this.effect({ kind: 'stomp', x: e.x + e.facing * 17, y: FLOOR - 3, face: e.facing })
  }

  private shoot(x: number, y: number, vx: number, wave = false) {
    const shell = { alive: true, x, y, vx, friendly: false, wave, remaining: wave ? groundWave.lifetime : 4 }
    const slot = this.bullets.find(b => !b.alive)
    if (slot) Object.assign(slot, shell)
    else this.bullets.push(shell)
  }

  private projectiles(dt: number) {
    const p = this.player
    for (const b of this.bullets) {
      if (!b.alive) continue
      const old = b.x
      b.x += b.vx * dt
      b.remaining -= dt
      if (b.remaining <= 0) { b.alive = false; continue }
      if (b.x < LEFT - 25 || b.x > RIGHT + 25) b.alive = false
      if (b.friendly) {
        const targets = this.enemies.filter(e => e.hp > 0 && b.y >= e.y - 43 && b.y <= e.y &&
          crossesSegment(old, b.x, e.x, 10))
        targets.sort((a, c) => (a.x - c.x) * direction(b.vx))
        const target = targets[0]
        if (target) {
          b.alive = false
          if (this.meter.active) {
            target.marks += 2
            target.markedBy = direction(b.vx)
            this.emit('mark', target.x, FLOOR - 22)
          } else this.damage(target, 2, false, direction(b.vx), 1)
        }
      } else if (crossesSegment(old, b.x, p.x, b.wave ? groundWave.contact : 11) && b.y >= p.y - 37 && b.y <= p.y - 4) {
        if (p.parry > 0 && p.facing === -direction(b.vx)) {
          b.friendly = true
          b.vx = p.facing * 440
          b.x = p.x + p.facing * 12
          b.remaining = b.wave ? .36 : 3
          this.perfect(true)
        } else if (p.dash <= 0) {
          b.alive = false
          this.die()
          return
        }
      }
    }
  }

  private canParry(x: number) {
    return this.player.parry > 0 && (x - this.player.x) * this.player.facing >= -4
  }

  private perfect(reflected: boolean) {
    this.score.parry(reflected)
    this.meter.gain(25)
    this.player.parry = 0
    this.player.recovery = .06
    this.freeze(.087)
    this.say('perfect')
    this.emit('perfect', this.player.x, this.player.y - 19)
  }

  private freeze(seconds: number) {
    this.hitstop = Math.max(this.hitstop, seconds)
  }

  private damage(e: Enemy, damage: number, duringBreak: boolean, face: Direction, variant = 0) {
    const previousHp = e.hp
    if (e.kind === 'ronin' && (e.state === 'arrival' || e.state === 'surge')) return
    e.hp -= damage
    if (e.kind === 'ronin' && previousHp > 4) e.hp = Math.max(e.hp, 4)
    e.flash = .16
    const attack = slashes[variant]
    e.knock = face * attack.push * (e.kind === 'tank' ? .57 : e.kind === 'ronin' ? .27 : 1)
    this.freeze(attack.stop)
    if (duringBreak || variant === 2 || e.hp > 0) {
      this.effect({ kind: duringBreak ? 'rupture' : variant === 2 ? 'critical' : 'hit',
        x: e.x, y: e.y - 21, face, enemy: e.kind, variant, inBreak: duringBreak })
    }
    if (e.hp > 0) {
      if (e.kind === 'ronin' && previousHp > 4 && e.hp <= 4) {
        e.state = 'surge'
        e.knock = 0
        e.cycle = 0
        e.timer = .72
        this.bullets.length = 0
        this.lightning = null
        this.stormCooldown = 6.8
        this.say('roninPhase', 1.45)
        this.effect({ kind: 'surge', x: e.x, y: FLOOR, face: e.facing, enemy: 'ronin' })
      }
      if (e.kind !== 'ronin' && e.state !== 'stun') {
        e.state = 'recover'
        e.timer = .27
      }
      return
    }
    const tag = this.score.kill(enemyData[e.kind].points, duringBreak)
    if (tag) this.say(tag)
    if (!duringBreak) this.meter.gain(17 + (this.score.combo > 1 ? 7 : 0))
    this.freeze(.052)
    this.effect({ kind: 'kill', x: e.x, y: e.y - 20, face, enemy: e.kind, variant, inBreak: duringBreak })
    if (e.kind === 'ronin') {
      this.waves.resolve(this.score.time)
      this.bullets.length = 0
      this.lightning = null
      this.freeze(.115)
      this.say('bossDown', 2)
      this.effect({ kind: 'bossDown', x: e.x, y: FLOOR - 20, face: e.facing, enemy: 'ronin' })
    }
  }

  private resolveBreak() {
    this.emit('resolve', this.player.x, this.player.y - 20)
    const previous = this.score.breakKills
    for (const e of this.enemies) {
      if (e.marks) this.damage(e, e.marks, true, e.markedBy, 2)
      e.marks = 0
    }
    if (this.score.breakKills - previous >= 2) this.say('timeBreaker', 1.7)
    this.freeze(.115)
  }

  private die() {
    this.dead = true
    this.player.pose = 'death'
    this.meter.remaining = 0
    this.lightning = null
    for (const e of this.enemies) e.marks = 0
    this.emit('death', this.player.x, this.player.y - 20)
  }

  private say(message: string, duration = 1.25) {
    this.message = message
    this.messageTime = duration
  }

  private emit(kind: Effect, x: number, y: number, variant?: number) {
    this.effect({ kind, x, y, face: this.player.facing, variant })
  }
}
