import { clamp } from '../config.ts'

export type MusicState = {
  playing: boolean
  paused: boolean
  dead: boolean
  breaking: boolean
  boss: boolean
  storm?: boolean
  phaseTwo?: boolean
  recovering?: boolean
  wave: number
  combo: number
  danger: number
}

export function musicMix(state: MusicState, victory: boolean) {
  const activity = clamp((state.wave - 1) * .09 + state.combo * .075 + state.danger * .08, 0, .84)
  const recovering = victory || state.recovering
  return {
    level: state.paused || state.dead ? 0 : state.breaking ? .125 : recovering ? .16 : state.storm ? .19 :
      state.boss ? (state.phaseTwo ? .94 : .85) : state.playing ? .68 + activity * .27 : .30,
    cutoff: state.breaking ? 425 : recovering ? 850 : state.storm ? 570 :
      state.boss ? (state.phaseTwo ? 15300 : 7100) : state.playing ? 2550 + activity * 13200 : 980,
    boss: state.boss && !recovering ? 1 : 0,
    drive: state.breaking || recovering || state.storm || !state.playing ? 0 :
      state.boss ? (state.phaseTwo ? 1.5 : .75) : activity * 1.65
  }
}

export class Music {
  private ctx: AudioContext
  private filter: BiquadFilterNode
  private bass: BiquadFilterNode
  private level: GainNode
  private duckGain: GainNode
  private battle: GainNode
  private boss: GainNode
  private victoryUntil = 0
  private duckUntil = 0
  private duckLevel = 1
  private values = { level: -1, cutoff: -1, boss: -1, drive: -1, duck: 1 }
  private ready = new Set<string>()

  constructor(ctx: AudioContext, output: AudioNode) {
    this.ctx = ctx
    this.filter = ctx.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.frequency.value = 980
    this.filter.Q.value = .46
    this.bass = ctx.createBiquadFilter()
    this.bass.type = 'lowshelf'
    this.bass.frequency.value = 125
    this.level = ctx.createGain()
    this.level.gain.value = 0
    this.duckGain = ctx.createGain()
    this.battle = ctx.createGain()
    this.boss = ctx.createGain()
    this.boss.gain.value = 0
    this.battle.connect(this.filter)
    this.boss.connect(this.filter)
    this.filter.connect(this.bass).connect(this.level).connect(this.duckGain).connect(output)
    void this.load('club-diver', this.battle)
    void this.load('harmful-or-fatal', this.boss)
  }

  get tracks() { return [...this.ready] }

  private async load(name: string, output: AudioNode) {
    try {
      const response = await fetch(import.meta.env.BASE_URL + 'audio/' + name + '.ogg')
      if (!response.ok) return
      const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer())
      const loop = this.ctx.createBufferSource()
      loop.buffer = buffer
      loop.loop = true
      loop.connect(output)
      loop.start()
      this.ready.add(name)
    } catch { /* The rest of the mix still plays if a browser cannot decode a track. */ }
  }

  reset() { this.victoryUntil = this.duckUntil = 0 }
  victory() { this.victoryUntil = this.ctx.currentTime + 1.55 }

  duck(level: number, duration: number) {
    const now = this.ctx.currentTime
    this.duckLevel = this.duckUntil > now ? Math.min(this.duckLevel, level) : level
    this.duckUntil = Math.max(this.duckUntil, now + duration)
  }

  update(volume: number, state: MusicState) {
    const now = this.ctx.currentTime
    const mix = musicMix(state, this.victoryUntil > now)
    mix.level *= volume ** 1.35 * .78
    const duck = this.duckUntil > now ? this.duckLevel : 1
    if (duck !== this.values.duck) {
      this.duckGain.gain.setTargetAtTime(duck, now, duck < this.values.duck ? .035 : .22)
      this.values.duck = duck
    }
    if (!this.ready.has('harmful-or-fatal')) mix.boss = 0
    if (Math.abs(mix.level - this.values.level) > .002 || mix.level === 0 && this.values.level !== 0) {
      this.level.gain.setTargetAtTime(mix.level, now, state.breaking || state.dead || state.paused ? .035 : .22)
      this.values.level = mix.level
    }
    if (mix.cutoff !== this.values.cutoff) {
      this.filter.frequency.setTargetAtTime(mix.cutoff, now, state.breaking ? .04 : .17)
      this.values.cutoff = mix.cutoff
    }
    if (mix.boss !== this.values.boss) {
      this.battle.gain.setTargetAtTime(1 - mix.boss, now, .29)
      this.boss.gain.setTargetAtTime(mix.boss, now, .29)
      this.values.boss = mix.boss
    }
    if (mix.drive !== this.values.drive) {
      this.bass.gain.setTargetAtTime(mix.drive, now, .24)
      this.values.drive = mix.drive
    }
  }
}
