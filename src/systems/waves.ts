import { clamp, LEFT, RIGHT, type Kind } from '../config.ts'

const opening: Kind[][] = [
  ['runner', 'runner', 'runner', 'shooter'],
  ['runner', 'tank', 'runner', 'shooter', 'runner', 'tank']
]
const endless: Kind[][] = [
  ['shooter', 'runner', 'runner', 'tank', 'shooter'],
  ['tank', 'runner', 'tank', 'runner', 'runner', 'shooter'],
  ['runner', 'shooter', 'shooter', 'runner', 'tank', 'runner']
]

export class Waves {
  wave = 1
  next = .65
  index = 0
  gateX = LEFT + 42
  stage: 'assault' | 'warning' | 'duel' | 'recovery' | 'endless' = 'assault'

  tick(time: number, count: number, add: (kind: Kind, x: number) => void, playerX: number) {
    if (this.stage === 'duel') return
    if (this.stage === 'warning') {
      if (time < this.next) return
      this.stage = 'duel'
      add('ronin', this.gateX)
      return
    }
    if (this.stage === 'recovery') {
      if (time < this.next) return
      this.stage = 'endless'
      this.wave = 4
      this.next = time + .9
      return 'wave'
    }
    const group = this.stage === 'endless' ? endless[(this.wave - 4) % endless.length] : opening[this.wave - 1]
    if (this.index >= group.length) {
      if (count) return
      this.index = 0
      this.wave++
      if (this.stage === 'assault' && this.wave === 3) {
        this.stage = 'warning'
        this.gateX = playerX < (LEFT + RIGHT) / 2 ? RIGHT - 42 : LEFT + 42
        this.next = time + 2.6
        return 'storm'
      }
      this.next = time + 1.15
      return 'wave'
    }
    const cap = this.wave === 1 ? 2 : this.wave === 2 ? 3 : Math.min(5, this.wave - 1)
    if (time < this.next || count >= cap) return
    const edge = Math.abs(playerX - LEFT) < 142 ? RIGHT : Math.abs(playerX - RIGHT) < 142 ? LEFT :
      (this.index + this.wave) % 2 ? RIGHT : LEFT
    const first = this.wave === 1 && this.index === 0
    add(group[this.index++], first ? clamp(playerX + (edge === RIGHT ? 118 : -118), LEFT, RIGHT) : edge)
    this.next = time + (this.wave === 1 ? (first ? 3.4 : 2.35) : this.wave === 2 ?
      (this.index === 2 || this.index === 5 ? 1.25 : 2.6) : Math.max(1.35, 2.35 - .12 * (this.wave - 4)))
  }

  resolve(time: number) {
    this.stage = 'recovery'
    this.index = 0
    this.next = time + 3.2
  }
}
