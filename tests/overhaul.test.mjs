import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Run, thunder } from '../src/combat/run.ts'
import { FLOOR, LEFT, RIGHT, STEP } from '../src/config.ts'

function game(scenario = 0) {
  const cues = []
  return { run: new Run(scenario, cue => cues.push(cue)), cues }
}

function advance(run, seconds) {
  for (let tick = 0; tick < Math.round(seconds / STEP); tick++) run.tick(STEP)
}

function advanceUntil(run, seconds, reached) {
  for (let tick = 0; tick < Math.round(seconds / STEP) && !reached(); tick++) run.tick(STEP)
  assert.ok(reached(), 'Expected state was not reached within the allotted time')
}

function holdEnemy(enemy) {
  enemy.state = 'recover'
  enemy.timer = 20
  return enemy
}

test('clearing wave two immediately marks a fixed gate and RONIN enters once after the warning', () => {
  const { run, cues } = game()
  // All six enemies have spawned, and the spawn cooldown still has time left.
  Object.assign(run.waves, { wave: 2, index: 6, next: 100 })
  run.player.x = LEFT + 20
  const lastEnemy = holdEnemy(run.add('tank', 320))

  advance(run, STEP)
  assert.equal(run.waves.wave, 2)
  assert.equal(cues.filter(cue => cue.kind === 'storm').length, 0)

  lastEnemy.hp = 0
  advance(run, STEP)
  assert.equal(run.waves.wave, 3)
  assert.equal(run.waves.stage, 'warning')
  assert.equal(run.waves.next, run.score.time + 2.6)
  const [storm] = cues.filter(cue => cue.kind === 'storm')
  assert.ok(storm.x > 320)

  run.player.x = 350
  advance(run, 2.6 - STEP)
  assert.equal(run.enemies.length, 0)
  advanceUntil(run, .05, () => run.waves.stage === 'duel')
  assert.equal(run.enemies.length, 1)
  assert.equal(run.enemies[0].kind, 'ronin')
  assert.equal(run.enemies[0].x, storm.x)
  assert.equal(run.enemies[0].state, 'arrival')
  advance(run, .4)
  assert.equal(cues.filter(cue => cue.kind === 'entry' && cue.enemy === 'ronin').length, 1)
})

test('a slashed cache stays available at full charge and through active BREAK', () => {
  const { run, cues } = game()
  run.waves.stage = 'duel'
  const cache = run.props.find(prop => prop.cache)
  run.player.x = cache.x - 27
  run.meter.charge = 100

  run.input('slash', 1)
  advance(run, .28)
  assert.deepEqual(run.charges, [cache.x])
  assert.equal(cues.filter(cue => cue.kind === 'chargeDrop').length, 1)

  run.player.x = cache.x
  advance(run, .1)
  assert.deepEqual(run.charges, [cache.x])
  assert.equal(run.meter.charge, 100)

  run.input('break')
  advance(run, .1)
  assert.ok(run.meter.active)
  assert.deepEqual(run.charges, [cache.x])
  assert.equal(run.meter.charge, 0)
  assert.equal(cues.filter(cue => cue.kind === 'chargePickup').length, 0)

  advanceUntil(run, 3, () => !run.meter.active)
  advance(run, .25)
  assert.deepEqual(run.charges, [])
  assert.equal(run.meter.charge, 25)
  assert.equal(cues.filter(cue => cue.kind === 'chargePickup').length, 1)
})

test('a jump stays inside the lightning column while walking away or dashing can save the player', () => {
  const center = 320
  const airborne = game().run
  airborne.lightning = { x: center, remaining: .20 }
  airborne.input('jump')
  advance(airborne, .25)
  assert.ok(airborne.player.y < FLOOR)
  assert.ok(airborne.dead)

  const walking = game().run
  walking.player.x = LEFT
  walking.lightning = { x: LEFT + 18, remaining: thunder.warning }
  advance(walking, .3)
  walking.move = 1
  advance(walking, .85)
  assert.equal(walking.lightning, null)
  assert.equal(walking.dead, false)

  const { run, cues } = game()
  run.waves.stage = 'duel'
  const struck = holdEnemy(run.add('runner', center + 6))
  const outside = holdEnemy(run.add('runner', center + thunder.radius + 8))
  run.lightning = { x: center, remaining: .02 }
  run.input('dash')
  advance(run, .025)
  assert.ok(Math.abs(run.player.x - center) < thunder.radius)
  assert.ok(run.player.dash > 0)
  assert.equal(run.dead, false)
  assert.ok(!run.enemies.includes(struck))
  assert.equal(outside.hp, 1)
  advance(run, .4)
  assert.equal(run.score.kills, 1)
  assert.equal(run.meter.charge, 17)
  assert.equal(cues.filter(cue => cue.kind === 'thunderHit').length, 1)
})

test('enough BREAK damage to defeat RONIN still opens phase two and its two ground waves', () => {
  const { run, cues } = game(2)
  const boss = holdEnemy(run.enemies[0])
  boss.x = 349
  const initialHp = boss.hp
  run.input('break')
  run.input('slash', 1)
  run.tick(STEP)

  let peakMarks = 0
  for (let tick = 0; tick < Math.round(3 / STEP) && run.meter.active; tick++) {
    run.input('slash', 1)
    run.tick(STEP)
    peakMarks = Math.max(peakMarks, boss.marks)
  }
  assert.ok(peakMarks >= initialHp)
  assert.equal(boss.hp, 4)
  assert.equal(boss.state, 'surge')
  assert.equal(cues.filter(cue => cue.kind === 'surge').length, 1)
  assert.equal(cues.filter(cue => cue.kind === 'bossDown').length, 0)

  run.player.x = boss.x - 70
  const stomp = () => cues.some(cue => cue.kind === 'stomp' && cue.enemy === 'ronin' && cue.variant === 4)
  advanceUntil(run, 2, stomp)
  const waves = run.bullets.filter(bullet => bullet.alive && bullet.wave)
  assert.equal(waves.length, 2)
  assert.ok(waves[0].vx * waves[1].vx < 0)
  assert.ok(waves.every(bullet => bullet.y === FLOOR - 5 && !bullet.friendly))

  run.input('jump')
  advance(run, .42)
  assert.ok(waves.find(bullet => bullet.vx < 0).x < run.player.x)
  assert.equal(run.dead, false)
})

test('RONIN victory clears active threats and leaves a breather before endless reinforcements', () => {
  const { run, cues } = game()
  run.waves.wave = 3
  run.waves.stage = 'duel'
  const boss = holdEnemy(run.add('ronin', 355))
  boss.hp = 1
  run.lightning = { x: run.player.x, remaining: .2 }
  run.bullets.push({ alive: true, x: RIGHT, y: FLOOR - 23, vx: -325, friendly: false, wave: false, remaining: 2 })

  run.input('slash', 1)
  advanceUntil(run, .25, () => run.waves.stage === 'recovery')
  assert.equal(run.dead, false)
  assert.equal(run.enemies.length, 0)
  assert.equal(run.bullets.length, 0)
  assert.equal(run.lightning, null)
  assert.equal(cues.filter(cue => cue.kind === 'bossDown').length, 1)

  advance(run, 3)
  assert.equal(run.waves.stage, 'recovery')
  assert.equal(run.enemies.length, 0)
  advanceUntil(run, .6, () => run.waves.stage === 'endless')
  assert.equal(run.waves.wave, 4)
  assert.equal(run.enemies.length, 0)
  advanceUntil(run, 1, () => run.enemies.length > 0)
  assert.ok(run.enemies.every(enemy => enemy.kind !== 'ronin'))
})
