import { timing } from '../config.ts'

export class Score {
  points = 0
  combo = 0
  remaining = 0
  kills = 0
  time = 0
  parries = 0
  breakKills = 0
  multiplier = 1

  tick(dt: number) {
    this.time += dt
    this.remaining -= dt
    if (this.remaining <= 0) {
      this.combo = 0
      this.multiplier = 1
    }
  }

  kill(points: number, duringBreak: boolean) {
    this.kills++
    this.combo++
    this.remaining = timing.combo
    this.multiplier = Math.min(5, 1 + (this.combo - 1) * .25)
    this.points += Math.round(points * this.multiplier) + (duringBreak ? 75 : 0)
    if (duringBreak) this.breakKills++
    if (this.combo === 2) return 'double'
    if (this.combo === 3) return 'triple'
    if (this.combo === 6) return 'untouchable'
    return ''
  }

  parry(reflected: boolean) {
    this.parries++
    this.points += reflected ? 90 : 60
    if (this.combo) this.remaining = timing.combo
  }
}
