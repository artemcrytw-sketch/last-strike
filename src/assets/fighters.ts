import type Phaser from 'phaser'
import type { Direction, Kind } from '../config.ts'
import type { Pose } from '../entities/player.ts'

type Skin = Kind | 'player'
const palettes: Record<Skin, number[]> = {
  player: [0x111321, 0x2d3247, 0x545e76, 0x99a9b5, 0xf23850],
  runner: [0x1b111c, 0x573043, 0x9b4956, 0xc98a80, 0xff694e],
  shooter: [0x101821, 0x243849, 0x456473, 0x8db0b4, 0xffb36e],
  tank: [0x18131a, 0x453440, 0x79606a, 0xab8b8b, 0xff8566],
  ronin: [0x121019, 0x40303d, 0x7b4a60, 0xb38a9f, 0xfa6581]
}
const stormRonin = [0x191124, 0x432a4b, 0x884b78, 0xd2acd0, 0xff8cba]
type Point = [number, number]

export function fighter(g: Phaser.GameObjects.Graphics, x: number, y: number, face: Direction, skin: Skin,
  pose: Pose, stride: number, clock: number, phase = 0, alpha = 1, flash = false, variant = 0, enraged = false) {
  const ronin = skin === 'ronin'
  const [ink, cloth, edge, steel, accent] = ronin && enraged ? stormRonin : palettes[skin]
  const heavy = skin === 'tank'
  const scale = heavy ? 1.18 : ronin ? 1.13 : 1
  const attacking = pose === 'slash' || pose === 'airSlash'
  const braced = pose === 'wind' || pose === 'parry' || pose === 'ready'
  const breath = pose === 'breath' ? 2.2 * Math.sin(clock * 8) : pose === 'idle' || pose === 'ready' ? Math.sin(clock * 5) : 0
  const crouch = pose === 'dash' ? 8 : pose === 'land' ? 5 : braced ? (heavy ? 6 : 3) :
    pose === 'break' ? 3 + Math.sin(phase * Math.PI) * 5 : attacking && variant === 2 ? 5 * phase : 0
  const swing = pose === 'run' ? Math.sin(stride) : 0
  const bodyY = -26 + crouch + breath + Math.abs(swing) * 2
  const lean = pose === 'run' ? 3 : pose === 'dash' ? 9 : pose === 'death' || pose === 'hurt' ? -5 :
    attacking ? phase < .24 ? -4 : 4 + variant : pose === 'aim' ? 4 : pose === 'wind' ? -3 : 0
  const dead = pose === 'death' ? Math.min(1, phase * 3) * -1.48 : 0
  const cos = Math.cos(dead)
  const sin = Math.sin(dead)
  const point = (px: number, py: number) => ({
    x: Math.round(x + (px * cos - py * sin) * scale * face),
    y: Math.round(y + (px * sin + py * cos) * scale)
  })
  const poly = (color: number, ...vertices: Point[]) => {
    const pts = vertices.map(([px, py]) => point(px, py))
    g.fillStyle(flash && color !== ink ? 0xf2edf0 : color, alpha)
    g.beginPath().moveTo(pts[0].x, pts[0].y)
    for (const p of pts.slice(1)) g.lineTo(p.x, p.y)
    g.closePath().fillPath()
  }
  const line = (a: Point, b: Point, color: number, width: number) => {
    const from = point(...a)
    const to = point(...b)
    g.lineStyle(width * scale, color, alpha)
    g.lineBetween(from.x, from.y, to.x, to.y)
  }

  const airborne = pose === 'jump' || pose === 'fall' || pose === 'airSlash'
  const footA: Point = [4 + swing * 11 + (airborne ? 5 : 0), airborne ? -7 : Math.min(-1, -swing * 4)]
  const footB: Point = [-5 - swing * 11 - (airborne ? 5 : 0), airborne ? -3 : Math.min(-1, swing * 4)]
  const hip: Point = [lean - 1, bodyY + 10]
  const leg = (foot: Point, color: number) => {
    const knee: Point = [(foot[0] + hip[0]) / 2 + 3, (foot[1] + hip[1]) / 2]
    line(hip, knee, ink, 7)
    line(knee, foot, ink, 6)
    line(hip, knee, color, 4)
    line(knee, foot, color, 3)
    line([foot[0] - 2, foot[1]], [foot[0] + 4, foot[1]], ink, 3)
    line(foot, [foot[0] + 3, foot[1]], edge, 1)
  }
  leg(footB, cloth)
  const collar = bodyY - 5
  const mantle = heavy ? 11 : ronin ? 9 : skin === 'runner' ? 6 : 7
  if (ronin) {
    const pull = pose === 'dash' ? 15 : pose === 'run' ? 8 : 2
    const drift = Math.sin(clock * (enraged ? 15 : 9)) * (enraged ? 3 : 1.5)
    const hem = lean - 12 - pull
    poly(ink, [lean - 2, collar], [lean + 4, bodyY + 8], [lean - 5, bodyY + 21],
      [hem + 5, bodyY + 16], [hem - 4, bodyY + 21 + drift], [hem, bodyY + 7 + drift], [lean - 11, collar + 3])
    poly(cloth, [lean - 3, collar + 2], [lean - 4, bodyY + 17],
      [hem - 2, bodyY + 17 + drift], [hem + 2, bodyY + 6 + drift], [lean - 8, collar + 4])
    line([lean - 7, collar + 4], [hem - 1, bodyY + 16 + drift], edge, 1)
    if (enraged) line([hem - 2, bodyY + 17 + drift], [hem + 4, bodyY + 14 + drift], accent, 1)
  } else if (skin === 'shooter') {
    poly(ink, [lean - 6, collar - 2], [lean - 14, collar - 3], [lean - 15, bodyY + 9], [lean - 7, bodyY + 12])
    poly(cloth, [lean - 8, collar], [lean - 12, collar - 1], [lean - 13, bodyY + 8], [lean - 8, bodyY + 9])
    line([lean - 12, collar - 1], [lean - 13, bodyY + 4], edge, 1)
    line([lean - 12, bodyY + 7], [lean - 9, bodyY + 7], accent, 1)
  }
  poly(ink, [lean - mantle - 2, collar], [lean + mantle, collar - 1], [lean + mantle + 3, bodyY + 6],
    [lean + 6, bodyY + 15], [lean - 9, bodyY + 13], [lean - mantle - 3, bodyY + 2])
  poly(cloth, [lean - mantle, collar], [lean + 4, collar], [lean + 7, bodyY + 9], [lean - 8, bodyY + 12])
  poly(edge, [lean - mantle, collar + 1], [lean - 2, collar], [lean - 7, bodyY + 6], [lean - mantle - 1, bodyY + 4])
  poly(ink, [lean + 2, collar], [lean + 8, bodyY + 6], [lean + 1, bodyY + 9], [lean - 2, bodyY + 2])
  if (skin === 'runner' || skin === 'player') {
    const skirt = pose === 'dash' ? 10 : Math.round(Math.abs(swing) * 4)
    poly(cloth, [lean - 6, bodyY + 7], [lean + 1, bodyY + 10], [lean - 7 - skirt, bodyY + 18], [lean - 10 - skirt, bodyY + 13])
  }
  line([lean - 5, bodyY + 9], [lean + 5, bodyY + 8], steel, 1)
  leg(footA, cloth)

  const head = collar - (heavy ? 8 : ronin ? 12 : 10)
  poly(ink, [lean - 6, head + 2], [lean - 3, head - 2], [lean + 4, head - 2], [lean + 8, head + 3],
    [lean + 7, head + 9], [lean + 3, head + 12], [lean - 4, head + 11])
  poly(cloth, [lean - 4, head + 1], [lean + 3, head - 1], [lean + 6, head + 3], [lean - 3, head + 5])
  line([lean + 2, head + 5], [lean + 6, head + 5], skin === 'player' ? steel : accent, 1)
  if (ronin) {
    poly(ink, [lean - 16, head + 2], [lean - 4, head - 7], [lean + 1, head - 8],
      [lean + 12, head - 2], [lean + 17, head + 2], [lean + 7, head + 5], [lean - 8, head + 5])
    poly(edge, [lean - 13, head + 1], [lean - 3, head - 6], [lean + 1, head - 7], [lean + 13, head + 1])
    poly(cloth, [lean - 6, head + 1], [lean + 1, head - 6], [lean + 12, head + 1])
    line([lean - 13, head + 2], [lean + 15, head + 2], steel, 1)
    line([lean + 2, head + 6], [lean + 6, head + 6], accent, enraged ? 2 : 1)
  } else if (heavy) {
    poly(ink, [lean - 17, bodyY - 5], [lean - 8, bodyY - 7], [lean - 4, bodyY + 4], [lean - 15, bodyY + 8])
    poly(edge, [lean - 16, bodyY - 4], [lean - 9, bodyY - 5], [lean - 11, bodyY + 3], [lean - 15, bodyY + 4])
    poly(ink, [lean + 3, bodyY - 5], [lean + 14, bodyY - 8], [lean + 19, bodyY + 3],
      [lean + 15, bodyY + 14], [lean + 5, bodyY + 12])
    poly(edge, [lean + 6, bodyY - 4], [lean + 13, bodyY - 6], [lean + 17, bodyY + 3],
      [lean + 13, bodyY + 11], [lean + 7, bodyY + 10])
    line([lean + 13, bodyY - 5], [lean + 16, bodyY + 3], steel, 2)
    line([lean + 8, bodyY + 3], [lean + 13, bodyY + 1], accent, 1)
  } else if (skin === 'runner') {
    const tail = lean - (pose === 'dash' || pose === 'run' ? 15 : 10)
    poly(ink, [lean - 6, head + 2], [lean - 3, head - 4], [lean + 3, head - 7], [lean + 9, head + 4])
    poly(edge, [lean - 6, head + 2], [lean + 2, head - 5], [lean + 7, head + 2], [lean + 4, head + 4])
    poly(edge, [lean - 5, collar + 2], [tail, collar + 4 - 2 * swing], [tail + 5, collar], [lean - 2, collar])
  } else if (skin === 'shooter') {
    line([lean - 5, head + 4], [lean + 8, head + 4], steel, 2)
    line([lean + 4, head + 4], [lean + 9, head + 4], accent, 1)
  }

  if (skin === 'player') {
    const wave = Math.sin(clock * (pose === 'break' ? 24 : 12)) * 3 - (airborne ? 5 : 0)
    const tail = pose === 'dash' ? 20 : pose === 'run' || pose === 'break' ? 10 : attacking ? Math.round(7 * phase) : 0
    poly(0x671f37, [lean + 3, collar], [lean - 7, collar + 3], [-12 - tail, collar + 3 + wave],
      [-23 - tail, collar + 6 - wave], [-17 - tail, collar + 1 - wave], [-10 - tail, collar - 1 + wave], [lean - 3, collar - 2])
    line([lean + 5, collar], [lean - 7, collar + 1], accent, 2)
    line([lean - 7, collar + 1], [-13 - tail, collar + wave], accent, 2)
  }

  const start = [-2.32, 1.23, -2.75][variant]
  const end = [.84, -1.81, 1.21][variant]
  const cut = Math.min(1, Math.max(0, (phase - .14) * 2.04))
  const angle = attacking ? start + (end - start) * cut : pose === 'wind' ? -2.35 + phase * .22 : pose === 'parry' ? -1.28 :
    pose === 'break' ? -2.57 + phase * 1.23 : pose === 'dash' ? 2.92 : pose === 'ready' ? .49 :
    pose === 'flick' ? 1.76 - Math.sin(phase * Math.PI) * 1.76 : pose === 'victory' ? -1.66 + phase * 1.94 :
    skin === 'shooter' ? -.06 : 2.26
  const hand: Point = attacking ? [lean + 7 + Math.cos(angle) * 7, bodyY + Math.sin(angle) * 8] :
    [lean + (braced || pose === 'break' || pose === 'victory' ? 11 : skin === 'shooter' ? 13 : 5 + swing * 4),
      bodyY + (pose === 'wind' ? -2 : 5)]
  line([lean + 2, bodyY - 2], hand, ink, 6)
  line([lean + 3, bodyY - 2], hand, edge, 3)
  if (skin === 'shooter') {
    const muzzle = pose === 'aim' ? 25 : 20
    line([hand[0] - 9, hand[1] + 3], [hand[0] + muzzle, hand[1] - 2], ink, 6)
    line([hand[0] + 1, hand[1] - 3], [hand[0] + muzzle, hand[1] - 3], steel, 2)
    line([hand[0] + 2, hand[1]], [hand[0] + 2, hand[1] + 6], cloth, 3)
    line([hand[0] + muzzle - 4, hand[1] - 3], [hand[0] + muzzle, hand[1] - 3], accent, 1)
  } else {
    const reach = ronin ? 29 : skin === 'player' ? 24 : heavy ? 18 : 13
    const blade: Point = [hand[0] + Math.cos(angle) * reach, hand[1] + Math.sin(angle) * reach]
    line(hand, blade, ink, 4)
    line(hand, blade, pose === 'parry' ? 0x64c9d9 : steel, 2)
    if (ronin && enraged) line([hand[0] + Math.cos(angle) * 6, hand[1] + Math.sin(angle) * 6], blade, accent, 1)
    line([hand[0] - Math.sin(angle) * 3, hand[1] + Math.cos(angle) * 3],
      [hand[0] + Math.sin(angle) * 3, hand[1] - Math.cos(angle) * 3], accent, 2)
  }
}
