export const WIDTH = 640
export const HEIGHT = 360
export const FLOOR = 280
export const LEFT = 19
export const RIGHT = WIDTH - LEFT
export const STEP = 1 / 120

export const timing = {
  buffer: .13, coyote: .09,
  dash: .15, dashCooldown: .65,
  parry: .175, parryCooldown: .61,
  break: 2.5, worldScale: .15, combo: 3.8
}
export const slashes = [
  { start: .045, end: .121, length: .218, reach: 44, stop: .037, push: 78 },
  { start: .05, end: .133, length: .24, reach: 48, stop: .045, push: 106 },
  { start: .067, end: .162, length: .317, reach: 55, stop: .083, push: 222 }
]
export const groundWave = {
  lifetime: .49, contact: 11,
  enforcer: { offset: 32, speed: 243 },
  ronin: { offset: 8, speed: 286 }
}
export const groundReach = ({ offset, speed }: typeof groundWave.ronin) =>
  Math.ceil(offset + speed * groundWave.lifetime + groundWave.contact)

export const enemyData = {
  runner:  { hp: 1, speed: 73, range: 27, wind: .39, recovery: .47, points: 100 },
  shooter: { hp: 1, speed: 54, range: 154, wind: .68, recovery: .83, points: 175 },
  tank:    { hp: 3, speed: 36, range: 40, wind: .65, recovery: .63, points: 325 },
  ronin:   { hp: 9, speed: 86, range: 46, wind: .55, recovery: .58, points: 1500 }
}
export type Kind = keyof typeof enemyData
export type Direction = -1 | 1
export const direction = (n: number): Direction => n < 0 ? -1 : 1
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
