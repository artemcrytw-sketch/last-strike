import { timing } from '../config.ts'

export class Break {
  charge = 0
  remaining = 0

  get active() { return this.remaining > 0 }

  gain(amount: number) {
    if (!this.active) this.charge = Math.min(100, this.charge + amount)
  }

  activate() {
    if (this.charge < 100 || this.active) return false
    this.charge = 0
    this.remaining = timing.break
    return true
  }

  tick(dt: number) {
    if (!this.active) return false
    this.remaining = Math.max(0, this.remaining - dt)
    return !this.active
  }
}
