import { clamp, FLOOR, LEFT, RIGHT, slashes, timing, type Direction } from '../config.ts'

export type Action = 'jump' | 'slash' | 'dash' | 'parry' | 'break'
export type Pose = 'idle' | 'run' | 'jump' | 'fall' | 'land' | 'slash' | 'airSlash' | 'dash' | 'parry' | 'break' | 'death' |
  'ready' | 'breath' | 'flick' | 'victory' | 'wind' | 'hurt' | 'aim'
export type Player = ReturnType<typeof createPlayer>

export function createPlayer() {
  return {
    x: 320, y: FLOOR, vx: 0, vy: 0, facing: 1 as Direction, pose: 'idle' as Pose,
    dash: 0, dashCooldown: 0, parry: 0, parryCooldown: 0, recovery: 0, landing: 0,
    grounded: true, coyote: timing.coyote, comboGrace: 0, chain: -1,
    attack: null as null | { elapsed: number, index: number, facing: Direction, hits: Set<number>, visual: boolean },
    buffers: new Map<Action, { time: number, aim?: Direction }>(), stride: 0
  }
}

export function tickPlayer(p: Player, dt: number, move: number, onAction: (action: Action | 'land') => void) {
  for (const [action, input] of p.buffers) {
    input.time -= dt
    if (input.time < 0) p.buffers.delete(action)
  }
  p.dashCooldown -= dt
  p.parryCooldown -= dt
  p.recovery -= dt
  p.parry -= dt
  p.dash -= dt
  p.landing -= dt
  p.comboGrace -= dt
  if (p.attack) {
    p.attack.elapsed += dt
    if (p.attack.elapsed >= slashes[p.attack.index].length) p.attack = null
  }

  if (p.buffers.has('dash') && p.dashCooldown <= 0 && p.dash <= 0) {
    p.buffers.delete('dash')
    p.dash = timing.dash
    p.dashCooldown = timing.dashCooldown
    p.facing = move ? (move as Direction) : p.facing
    p.attack = null
    p.parry = 0
    p.recovery = 0
    onAction('dash')
  }
  if (p.dash > 0) {
    p.vx = p.facing * (p.dash > .04 ? 545 : 390)
    p.x = clamp(p.x + p.vx * dt, LEFT, RIGHT)
    p.pose = 'dash'
    return
  }

  const accept = p.recovery <= 0 && !p.attack && p.parry <= 0
  if (accept && p.parryCooldown <= 0 && p.buffers.has('parry')) {
    p.facing = p.buffers.get('parry')?.aim ?? (move ? move as Direction : p.facing)
    p.buffers.delete('parry')
    p.parry = timing.parry
    p.parryCooldown = timing.parryCooldown
    p.recovery = .32
    onAction('parry')
  } else if (p.buffers.has('slash') && (accept || (p.attack && p.attack.elapsed >= slashes[p.attack.index].length - .05))) {
    p.facing = p.buffers.get('slash')?.aim ?? (move ? move as Direction : p.facing)
    p.buffers.delete('slash')
    p.chain = p.comboGrace > 0 ? (p.chain + 1) % slashes.length : 0
    p.attack = { elapsed: 0, index: p.chain, facing: p.facing, hits: new Set(), visual: false }
    p.comboGrace = .58
    onAction('slash')
  }
  if (p.grounded) p.coyote = timing.coyote
  else p.coyote -= dt
  if (p.buffers.has('jump') && p.coyote > 0) {
    p.buffers.delete('jump')
    p.vy = -260
    p.coyote = 0
    p.grounded = false
    onAction('jump')
  }
  if (move && !p.attack && p.parry <= 0) p.facing = move as Direction
  // Facing is committed from windup through recovery. Brake if movement
  // opposes the cut, then accept a fresh facing for the next action.
  const advancing = p.attack ? Math.max(0, move * p.attack.facing) * p.attack.facing : move
  if (p.attack && p.vx * p.attack.facing < 0) p.vx = 0
  const target = advancing * (p.attack ? 99 : p.recovery > 0 ? 72 : 166)
  p.vx += clamp(target - p.vx, -dt * 2100, dt * 2100)
  p.x = clamp(p.x + p.vx * dt, LEFT, RIGHT)
  p.vy += 740 * dt
  p.y = Math.min(FLOOR, p.y + p.vy * dt)
  if (p.y === FLOOR) {
    if (!p.grounded) {
      p.landing = .12
      onAction('land')
    }
    p.grounded = true
    p.vy = 0
    p.stride += Math.abs(p.vx * dt) * .19
  }
  p.pose = p.attack ? (p.grounded ? 'slash' : 'airSlash') : p.recovery > 0 ? 'parry' :
    !p.grounded ? p.vy < 0 ? 'jump' : 'fall' : p.landing > 0 ? 'land' : Math.abs(p.vx) > 8 ? 'run' : 'idle'
}
