import { clamp, direction, enemyData, FLOOR, LEFT, RIGHT, type Direction, type Kind } from '../config.ts'

export type Enemy = ReturnType<typeof spawnEnemy>
type State = 'arrival' | 'chase' | 'wind' | 'lunge' | 'recover' | 'stun' | 'retreat' | 'hop' | 'burst' | 'feint' | 'surge'

export function spawnEnemy(id: number, kind: Kind, x: number, facing: Direction) {
  return {
    id, kind, x, y: FLOOR, facing, hp: enemyData[kind].hp, marks: 0,
    state: 'arrival' as State, timer: kind === 'ronin' ? 1.22 : .7,
    pattern: 0, cycle: 0, hit: false, stride: 0, flash: 0, swing: 0,
    knock: 0, shots: 0, relocate: facing, markedBy: facing
  }
}

export function meleeTurn(enemies: Enemy[], x: number) {
  let next: Enemy | undefined
  for (const e of enemies) {
    if (e.hp <= 0 || e.kind === 'shooter' || e.kind === 'ronin') continue
    if (e.state === 'wind' || e.state === 'lunge' || e.state === 'hop') return e
    if (e.state !== 'chase' && !(e.state === 'arrival' && e.timer <= .01)) continue
    if (!next || Math.abs(e.x - x) < Math.abs(next.x - x)) next = e
  }
  return next
}

export function tickEnemy(e: Enemy, dt: number, x: number, permit: boolean, spacing: number, execute: (e: Enemy) => void) {
  e.timer -= dt
  e.flash -= dt
  e.swing -= dt
  if (Math.abs(e.knock) > 1) {
    e.x = clamp(e.x + e.knock * dt, LEFT, RIGHT)
    e.knock *= Math.exp(-13 * dt)
  }
  const data = enemyData[e.kind]
  const distance = Math.abs(x - e.x)
  const toward = direction(x - e.x)
  const phaseTwo = e.kind === 'ronin' && e.hp <= 4
  if (e.state !== 'hop' && e.y < FLOOR) e.y = Math.min(FLOOR, e.y + 174 * dt)
  const slide = (speed: number) => {
    const before = e.x
    e.x = clamp(e.x + speed * dt, LEFT, RIGHT)
    e.stride += Math.abs(e.x - before) * .19
  }

  if (e.state === 'feint') {
    slide(-e.facing * 52)
    if (e.timer <= 0) {
      e.state = 'wind'
      e.facing = toward
      e.timer = .29
    }
    return
  }

  if (e.state === 'surge') {
    if (e.timer <= 0) {
      e.state = 'wind'
      e.pattern = 4
      e.timer = .65
    }
    return
  }

  if (e.state === 'wind') {
    if (e.timer > 0) return
    if (e.kind === 'ronin' && (e.pattern === 1 || e.pattern === 3) || e.kind === 'runner' && e.pattern === 1) {
      e.state = 'lunge'
      e.timer = e.kind === 'runner' ? .19 : .25
      e.hit = false
    } else if (e.kind === 'shooter') {
      e.state = 'burst'
      e.shots = e.cycle % 3 === 0 ? 3 : 2
      e.timer = 0
    } else {
      e.state = 'recover'
      e.timer = e.kind === 'ronin' && e.pattern === 4 ? 1.02 : data.recovery
      e.swing = .19
      e.hit = false
      execute(e)
      if (e.kind === 'runner' && !e.hit) {
        e.state = 'retreat'
        e.timer = .35
        e.relocate = direction(-e.facing)
      }
    }
    return
  }
  if (e.state === 'lunge') {
    slide(e.facing * (e.kind === 'runner' ? 256 : 404))
    if (!e.hit) execute(e)
    if (e.state === 'lunge' && e.timer <= 0) {
      const follow = phaseTwo && e.pattern === 3 && !e.hit && Math.abs(x - e.x) < 57
      e.state = follow ? 'wind' : e.kind === 'runner' ? 'retreat' : 'recover'
      if (follow) {
        e.pattern = 0
        e.facing = direction(x - e.x)
      }
      e.relocate = direction(-e.facing)
      e.timer = follow ? .37 : e.kind === 'runner' ? .33 : .69
    }
    return
  }
  if (e.state === 'hop') {
    const t = clamp(1 - e.timer / .47, 0, 1)
    e.y = FLOOR - Math.sin(t * Math.PI) * 47
    slide(e.facing * 176)
    if (e.timer <= 0) {
      e.y = FLOOR
      e.state = 'recover'
      e.timer = .24
    }
    return
  }
  if (e.state === 'burst') {
    if (e.timer > 0) return
    if (e.shots > 0) {
      e.swing = .16
      execute(e)
      e.shots--
      e.timer = e.shots ? .27 : .19
    } else {
      e.state = 'retreat'
      e.relocate = distance < 108 ? direction(-toward) : toward
      if (e.x < LEFT + 28 || e.x > RIGHT - 28) e.relocate = direction(320 - e.x)
      e.timer = .54
    }
    return
  }
  if (e.state === 'retreat' && e.timer > 0) {
    slide(e.relocate * (e.kind === 'shooter' ? 98 : 100))
    return
  }
  if (e.state !== 'chase') {
    if (e.timer > 0) return
    e.state = 'chase'
  }

  e.facing = toward
  if (e.kind === 'ronin') e.pattern = phaseTwo ? [2, 3, 1, 0, 4][e.cycle % 5] : e.cycle % 2
  if (e.kind === 'runner') e.pattern = e.cycle % 3 === 1 ? 1 : 0
  const range = e.kind === 'ronin' ? [46, 124, 205, 99, 151][e.pattern] :
    e.kind === 'runner' && e.pattern === 1 ? 68 : data.range
  const retreat = e.kind === 'shooter' && distance < 95 &&
    (toward > 0 ? e.x > LEFT + 20 : e.x < RIGHT - 20)
  if (permit && e.kind === 'runner' && e.cycle % 3 === 2 && distance < 57 && distance > 29 &&
      x > LEFT + 32 && x < RIGHT - 32) {
    e.state = 'hop'
    e.timer = .47
    e.cycle++
    return
  }
  if (permit && distance <= range && !retreat) {
    e.state = e.kind === 'ronin' && e.pattern === 3 ? 'feint' : 'wind'
    e.timer = e.state === 'feint' ? .42 : e.pattern === 1 ? .34 : e.pattern === 4 ? .65 : (phaseTwo ? .83 : 1) * data.wind
    e.cycle++
    return
  }
  if (!permit && distance < range + 18 && e.kind !== 'shooter') return
  slide(toward * data.speed * (phaseTwo ? 1.2 : 1) * (retreat ? -1 : spacing))
}
