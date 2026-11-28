import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Run, thunder } from '../src/combat/run.ts'
import { FLOOR, groundReach, groundWave, STEP, timing } from '../src/config.ts'
import { withinStrike } from '../src/combat/geometry.ts'
import { spawnEnemy, tickEnemy } from '../src/entities/enemy.ts'
import { musicMix } from '../src/audio/music.ts'

function game(scenario = 0) {
  const effects = []
  const run = new Run(scenario, cue => effects.push(cue.kind))
  return { run, effects }
}
function advance(run, seconds) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) run.tick(STEP)
}
function quiet(run, kind, x) {
  const enemy = run.add(kind, x)
  enemy.state = 'stun'
  enemy.timer = 20
  return enemy
}
function wind(run, kind, x, timer = .06) {
  const enemy = run.add(kind, x)
  enemy.state = 'wind'
  enemy.timer = timer
  return enemy
}

test('mouse aim controls both strike directions, with active timings and visible bounds', () => {
  for (const facing of [-1, 1]) {
    const { run } = game()
    const hit = quiet(run, 'runner', 320 + facing * 32)
    const behind = quiet(run, 'runner', 320 - facing * 23)
    const far = quiet(run, 'runner', 320 + facing * 47)
    run.input('slash', facing)
    advance(run, .03)
    assert.equal(hit.hp, 1)
    advance(run, .10)
    assert.equal(hit.hp, 0)
    assert.equal(behind.hp, 1)
    assert.equal(far.hp, 1)
  }
  assert.equal(withinStrike(0, 0, 1, 35, 29, 44, 28), false)
})

test('stopping retains facing and a buffered reverse commits the next swing and its cue', () => {
  const cues = []
  const run = new Run(0, cue => cues.push(cue))
  run.move = -1
  advance(run, .08)
  run.move = 0
  advance(run, .08)
  assert.equal(run.player.facing, -1)
  run.input('slash')
  advance(run, .13)
  run.input('slash', 1)
  run.move = -1
  advance(run, .13)
  assert.equal(run.player.facing, 1)
  assert.equal(run.player.attack.facing, 1)
  assert.ok(run.player.vx >= 0)
  assert.deepEqual(cues.filter(cue => cue.kind === 'blade').map(cue => cue.face), [-1, 1])
})

test('jump, air attack, buffered landing jump, and input buffering during hitstop', () => {
  const { run, effects } = game()
  run.input('jump')
  advance(run, .11)
  assert.equal(run.player.pose, 'jump')
  assert.ok(run.player.y < FLOOR - 15)
  run.input('slash')
  advance(run, .10)
  assert.equal(run.player.pose, 'airSlash')
  advance(run, .41)
  run.input('jump')
  advance(run, .16)
  assert.equal(effects.filter(e => e === 'jump').length, 2)
  assert.ok(effects.includes('land'))
  run.hitstop = .09
  run.input('dash')
  assert.equal(run.player.dash <= 0, true)
  advance(run, .12)
  assert.equal(run.player.pose, 'dash')
})

test('dash grants brief invulnerability and has a cooldown', () => {
  const { run } = game()
  wind(run, 'runner', 350, .025)
  run.input('dash')
  advance(run, .092)
  assert.equal(run.dead, false)
  assert.ok(run.player.x > 355)
  run.input('dash')
  advance(run, .18)
  assert.ok(run.player.dash <= 0)
  assert.ok(run.player.dashCooldown > 0)
  const { run: exposed } = game()
  wind(exposed, 'runner', 341)
  advance(exposed, .12)
  assert.equal(exposed.dead, true)
})

test('parry stuns and doubles the tank counterattack; an early parry is punishable', () => {
  const { run } = game()
  const tank = wind(run, 'tank', 350)
  run.input('parry', 1)
  advance(run, .16)
  assert.equal(tank.state, 'stun')
  assert.equal(run.score.parries, 1)
  run.input('slash', 1)
  advance(run, .19)
  assert.equal(tank.hp, 1)
  const { run: early } = game()
  wind(early, 'runner', 342, .25)
  early.input('parry', 1)
  advance(early, .3)
  assert.equal(early.dead, true)
})

test('shooter fires a visible, reflectable projectile and reflection can kill', () => {
  const { run } = game()
  const shooter = wind(run, 'shooter', 379, .025)
  advance(run, .085)
  assert.ok(run.bullets.some(b => b.alive && !b.friendly))
  run.input('parry', 1)
  advance(run, .13)
  assert.ok(run.bullets.some(b => b.alive && b.friendly))
  advance(run, .26)
  assert.equal(shooter.hp, -1)
  assert.equal(run.score.parries, 1)
  assert.equal(run.score.kills, 1)
  assert.equal(run.dead, false)
})

test('BREAK accumulates repeated hits, slows enemies, resolves damage simultaneously, then restores speed', () => {
  const { run, effects } = game()
  const enemy = quiet(run, 'tank', 352)
  enemy.state = 'recover'
  const second = quiet(run, 'runner', 339)
  run.meter.gain(100)
  run.input('break')
  advance(run, .1)
  assert.equal(run.meter.active, true)
  assert.ok(enemy.timer > 19.96)
  for (let i = 0; i < 3; i++) {
    run.input('slash', 1)
    advance(run, .39)
  }
  assert.equal(enemy.hp, 3)
  assert.equal(enemy.marks, 3)
  assert.equal(second.hp, 1)
  assert.equal(run.score.points, 0)
  advance(run, 1.6)
  assert.equal(run.meter.active, false)
  assert.equal(enemy.hp, 0)
  assert.equal(second.hp, -2)
  assert.equal(run.score.breakKills, 2)
  assert.equal(run.message, 'timeBreaker')
  assert.equal(effects.filter(e => e === 'resolve').length, 1)
  const fresh = quiet(run, 'runner', 250)
  advance(run, .5)
  assert.ok(fresh.timer < 19.65)
  assert.equal(new Run(0, () => {}).meter.charge, 0)
})

test('death cancels BREAK and its outstanding marks', () => {
  const { run } = game()
  const marked = quiet(run, 'tank', 350)
  wind(run, 'runner', 291, .04)
  run.meter.gain(100)
  run.input('break')
  run.input('slash', 1)
  advance(run, .75)
  assert.equal(run.dead, true)
  assert.equal(run.meter.active, false)
  assert.equal(marked.marks, 0)
  assert.equal(marked.hp, 3)
})

test('RONIN guard blocks a frontal strike while closing distance', () => {
  const { run, effects } = game(2)
  const boss = run.enemies[0]
  run.input('slash', 1)
  advance(run, .05)
  boss.x = run.player.x + 38
  boss.state = 'chase'
  boss.facing = -1
  advance(run, .009)
  assert.equal(boss.hp, 9)
  assert.ok(effects.includes('block'))
})

test('the marked bounds cover ground-wave contact for RONIN and Enforcer on both sides', () => {
  for (const [kind, wave] of [['tank', groundWave.enforcer], ['ronin', groundWave.ronin]]) {
    for (const side of [-1, 1]) {
      for (const outside of [false, true]) {
        const { run } = game(2)
        run.enemies = []
        const attacker = wind(run, kind, 320, STEP)
        attacker.facing = side
        if (kind === 'ronin') {
          attacker.hp = 4
          attacker.pattern = 4
        }
        run.player.x = 320 + side * (groundReach(wave) + (outside ? 1 : -4))
        advance(run, .53)
        assert.equal(run.dead, !outside)
      }
    }
  }
})

test('a complete input-driven run reaches all enemies, beats RONIN through phase two and continues', () => {
  const { run, effects } = game()
  const seen = new Set()
  const patterns = new Set()
  const openingPatterns = new Set()
  let bossAt = 0
  let phaseTwo = false
  for (let i = 0; i < 180 / STEP && !run.dead; i++) {
    const p = run.player
    const enemies = run.enemies.filter(e => e.hp > 0)
    for (const e of enemies) {
      seen.add(e.kind)
      if (e.kind === 'ronin') {
        bossAt ||= run.score.time
        phaseTwo ||= e.hp <= 4
        if (e.state === 'wind' || e.state === 'feint') (e.hp <= 4 ? patterns : openingPatterns).add(e.pattern)
      }
    }
    const target = enemies.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
    if (run.waves.stage === 'endless' && target) break
    if (!target) {
      run.move = Math.abs(p.x - 320) > 5 ? Math.sign(320 - p.x) : 0
      run.tick(STEP)
      continue
    }
    const dx = target.x - p.x
    const waitFeint = target.kind === 'ronin' && (target.hp <= 4 ?
      target.hp <= 3 && ![2, 3, 4].every(pattern => patterns.has(pattern)) : target.hp === 5 && openingPatterns.size < 2)
    const face = Math.sign(dx) || p.facing
    const distance = Math.abs(dx)
    const bullet = run.bullets.find(b => b.alive && !b.friendly && (p.x - b.x) * b.vx > 0 &&
      Math.abs((p.x - b.x) / b.vx) < .20 && b.y > p.y - 36 && b.y < p.y - 4)
    const intercept = bullet && Math.abs((p.x - bullet.x) / bullet.vx) < .11
    const aim = enemies.find(e => e.state === 'wind' && (e.kind === 'shooter' || e.kind === 'ronin' && e.pattern === 2) &&
      e.timer < .16 && Math.abs(e.x - p.x) < 50)
    const wind = enemies.find(e => e.state === 'wind' && e.kind !== 'shooter' && e.timer < .082 &&
      Math.abs(e.x - p.x) < (e.pattern === 1 || e.pattern === 3 ? 59 : 48))
    run.move = distance > 29 ? face : 0
    if (!run.meter.active && bullet && (p.parryCooldown > .045 || p.attack || p.recovery > 0)) {
      run.move = Math.sign(bullet.vx)
      if (p.grounded) run.input('jump')
      if (intercept && p.dashCooldown <= 0 && Math.abs(p.x - bullet.x) < 23) run.input('dash')
    }
    if (aim && aim.timer > .075 && (p.parryCooldown > .035 || p.attack || waitFeint) && p.grounded) run.input('jump')
    if (!p.attack && p.recovery <= 0 && p.parry <= 0) {
      if (intercept && p.parryCooldown <= 0) run.input('parry', -Math.sign(bullet.vx))
      else if (wind && p.parryCooldown <= 0) run.input('parry', Math.sign(wind.x - p.x) || p.facing)
      else if (wind && !run.meter.active) run.input('dash')
      else if (!waitFeint && !bullet && !aim && distance < 41 && (target.state !== 'wind' || target.timer > .28 || run.meter.active) &&
        (target.kind !== 'ronin' || ['recover', 'stun'].includes(target.state) || run.meter.active)) run.input('slash', face)
    }
    if (run.meter.charge === 100 && (target.kind === 'ronin' && [2, 3, 4].every(pattern => patterns.has(pattern)) || enemies.length >= 3)) run.input('break')
    if (run.lightning && Math.abs(run.lightning.x - p.x) < thunder.radius + 12) {
      run.move = run.lightning.x < 320 ? 1 : -1
      run.player.buffers.delete('slash')
      if (run.lightning.remaining < .21 && p.dashCooldown <= 0) run.input('dash')
    }
    run.tick(STEP)
  }
  assert.equal(run.dead, false, JSON.stringify({ time: run.score.time, wave: run.waves.wave,
    x: run.player.x, enemies: run.enemies.map(({kind, x, state, pattern, timer}) => ({kind, x, state, pattern, timer})),
    bullets: run.bullets.filter(b => b.alive), last: effects.slice(-10) }))
  assert.deepEqual([...seen].sort(), ['ronin', 'runner', 'shooter', 'tank'])
  assert.ok(bossAt > 2.6 && bossAt < 100)
  assert.ok(phaseTwo)
  assert.deepEqual([...openingPatterns].sort(), [0, 1])
  assert.ok([2, 3, 4].every(pattern => patterns.has(pattern)))
  assert.ok(effects.includes('bossDown'))
  assert.equal(run.waves.wave, 4)
  assert.ok(run.enemies.some(e => e.kind !== 'ronin'))
})

test('all waves spawn fairly and combo expires', () => {
  const { run } = game()
  advance(run, .70)
  assert.equal(run.enemies[0].kind, 'runner')
  assert.equal(run.enemies[0].state, 'arrival')
  assert.ok(Math.abs(run.enemies[0].x - run.player.x) >= 112)
  run.score.kill(100, false)
  run.score.kill(100, false)
  assert.equal(run.score.multiplier, 1.25)
  run.score.tick(timing.combo + .01)
  assert.equal(run.score.combo, 0)
  assert.equal(run.score.multiplier, 1)
})

test('three player swings each emit one blade cue; only the finisher has critical impact', () => {
  const cues = []
  const run = new Run(0, cue => cues.push(cue))
  for (let visit = 0; visit < 3; visit++) {
    quiet(run, 'tank', 349)
    run.input('slash', 1)
    advance(run, .37)
  }
  assert.deepEqual(cues.filter(c => c.kind === 'blade').map(c => c.variant), [0, 1, 2])
  assert.ok(cues.filter(c => c.kind === 'critical').every(c => c.variant === 2))
  assert.ok(cues.some(c => c.kind === 'critical'))
})

test('a group gives at most one non-boss enemy permission to wind up a melee attack', () => {
  const { run } = game()
  run.add('runner', 344).timer = 0
  run.add('runner', 298).timer = 0
  advance(run, .022)
  assert.equal(run.enemies.filter(e => e.state === 'wind').length, 1)
})

test('Hunter hops across a lane, retreats from a miss, and telegraphs its lunge', () => {
  const e = spawnEnemy(1, 'runner', 277, 1)
  e.state = 'chase'
  e.cycle = 2
  tickEnemy(e, STEP, 320, true, 1, () => {})
  assert.equal(e.state, 'hop')
  for (let i = 0; i < 32; i++) tickEnemy(e, STEP, 320, true, 1, () => {})
  assert.ok(e.y < FLOOR - 24 && e.x > 320)
  e.state = 'wind'
  e.pattern = 0
  e.timer = 0
  tickEnemy(e, STEP, 320, true, 1, () => {})
  assert.equal(e.state, 'retreat')
  e.state = 'chase'
  e.cycle = 1
  tickEnemy(e, STEP, 320, true, 1, () => {})
  assert.equal(e.state, 'wind')
  assert.ok(e.timer >= .3)
})

test('Gunslinger bursts then repositions; Enforcer guard and shockwave have openings', () => {
  const gun = spawnEnemy(1, 'shooter', 445, -1)
  gun.state = 'wind'
  gun.timer = 0
  gun.cycle = 3
  let shots = 0
  for (let i = 0; i < 100; i++) tickEnemy(gun, STEP, 320, true, 1, () => shots++)
  assert.equal(shots, 3)
  assert.equal(gun.state, 'retreat')
  tickEnemy(gun, .1, 320, true, 1, () => {})
  assert.ok(gun.x < 445)

  const { run, effects } = game()
  const armor = wind(run, 'tank', 343, .33)
  armor.state = 'chase'
  run.input('slash', 1)
  // Put the guard back in front on the active frame.
  advance(run, .05)
  armor.state = 'chase'
  advance(run, .02)
  assert.equal(armor.hp, 3)
  assert.ok(effects.includes('block'))
  armor.x = 364
  armor.state = 'wind'
  armor.timer = .08
  run.input('jump')
  advance(run, .23)
  assert.ok(run.bullets.some(b => b.wave))
  assert.equal(run.dead, false)
})

test('music intensifies with waves and combos, crossfades the boss and ducks for BREAK and death', () => {
  const state = { playing: true, paused: false, dead: false, breaking: false, boss: false, wave: 1, combo: 0, danger: 1 }
  const early = musicMix(state, false)
  const late = musicMix({ ...state, wave: 4, combo: 5 }, false)
  const storm = musicMix({ ...state, storm: true }, false)
  const duel = musicMix({ ...state, boss: true }, false)
  const surge = musicMix({ ...state, boss: true, phaseTwo: true }, false)
  const relief = musicMix({ ...state, recovering: true }, false)
  assert.ok(late.level > early.level && late.cutoff > early.cutoff)
  assert.ok(storm.level < early.level && storm.cutoff < early.cutoff && storm.boss === 0)
  assert.equal(duel.boss, 1)
  assert.ok(surge.level > duel.level && surge.cutoff > duel.cutoff && surge.boss === 1)
  assert.ok(relief.level < early.level && relief.boss === 0)
  assert.ok(musicMix({ ...state, breaking: true, boss: true }, false).level < early.level / 3)
  assert.ok(musicMix(state, true).level < early.level)
  assert.equal(musicMix({ ...state, dead: true }, false).level, 0)
})
