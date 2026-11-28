import type { Cue, Effect } from '../combat/run.ts'
import { clamp, WIDTH } from '../config.ts'
import type { Settings } from '../systems/save.ts'
import { Music, type MusicState } from './music.ts'

type Sound = { volume: number, pan: number, priority: boolean }

const CENTER: Sound = { volume: 1, pan: 0, priority: true }
const IMPORTANT = new Set<Effect>(['break', 'resolve', 'perfect', 'death', 'bossDown', 'storm', 'surge',
  'thunderTell', 'thunderHit', 'chargePickup'])
const POSITIONAL = new Set<Effect>(['wind', 'shoot', 'stomp', 'thunderTell', 'thunderHit', 'hit',
  'kill', 'critical', 'block', 'rupture', 'mark', 'debris', 'chargeDrop'])
const COOLDOWNS: Partial<Record<Effect, number>> = {
  rupture: .045, mark: .043, hit: .033, kill: .042, land: .07, debris: .073, wind: .09, shoot: .055
}
const MOVEMENT_AND_COMBAT: Partial<Record<Effect, [number, number, number, number, number]>> = {
  parry: [420, 380, .072, .046, 4800], dash: [190, 61, .19, .145, 1620], jump: [91, 128, .07, .043, 700],
  land: [106, 48, .095, .13, 1030], shoot: [263, 59, .15, .16, 2440],
  mark: [622, 401, .15, .081, 4320], debris: [115, 64, .11, .11, 1400]
}

export class AudioManager {
  private ctx?: AudioContext
  private music?: Music
  private fx?: GainNode
  private ambiance?: GainNode
  private noise?: AudioBuffer
  private rainFilter?: BiquadFilterNode
  private voices = new Set<AudioScheduledSourceNode>()
  private lastCue = new Map<Effect, number>()
  private fxVolume = -1
  private rainVolume = -1
  private rainCutoff = 920

  get tracks() { return this.music?.tracks ?? [] }

  start() {
    try {
      if (!this.ctx) {
        const ctx = this.ctx = new AudioContext()
        const compressor = ctx.createDynamicsCompressor()
        compressor.threshold.value = -11
        compressor.knee.value = 12
        compressor.ratio.value = 4
        compressor.attack.value = .003
        compressor.release.value = .18
        const headroom = ctx.createGain()
        headroom.gain.value = .76
        compressor.connect(headroom).connect(ctx.destination)
        this.music = new Music(ctx, compressor)
        this.fx = ctx.createGain()
        this.ambiance = ctx.createGain()
        this.fx.gain.value = this.ambiance.gain.value = 0
        this.fx.connect(compressor)
        this.ambiance.connect(compressor)
        this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
        const data = this.noise.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
        const rain = ctx.createBufferSource()
        rain.buffer = this.noise
        rain.loop = true
        const low = this.rainFilter = ctx.createBiquadFilter()
        low.type = 'lowpass'
        low.frequency.value = 920
        rain.connect(low).connect(this.ambiance)
        rain.start()
      }
      void this.ctx.resume().catch(() => undefined)
    } catch { /* gameplay remains available without Web Audio */ }
  }

  begin() {
    this.music?.reset()
    this.lastCue.clear()
    if (!this.ctx || !this.fx) return
    const now = this.ctx.currentTime
    for (const voice of this.voices) voice.stop(now)
    this.voices.clear()
    this.tone(CENTER, 132, 57, .23, .16, 'sine', now)
    this.hiss(CENTER, .12, .065, 940, now)
  }

  update(settings: Settings, state: MusicState) {
    const ctx = this.ctx
    if (!ctx || !this.music || !this.fx || !this.ambiance || !this.rainFilter) return
    const now = ctx.currentTime
    this.music.update(settings.music, state)
    const fxVolume = state.paused ? 0 : settings.sfx ** 1.65
    const rainVolume = fxVolume * (state.breaking ? .035 : state.storm ? .19 : state.dead ? .035 : .105)
    const rainCutoff = state.breaking ? 490 : state.storm ? 1560 : 920
    if (fxVolume !== this.fxVolume) this.fx.gain.setTargetAtTime(this.fxVolume = fxVolume, now, .035)
    if (rainVolume !== this.rainVolume) this.ambiance.gain.setTargetAtTime(this.rainVolume = rainVolume, now, .13)
    if (rainCutoff !== this.rainCutoff) this.rainFilter.frequency.setTargetAtTime(this.rainCutoff = rainCutoff, now, .28)
  }

  cue(cue: Cue, listenerX = WIDTH / 2) {
    if (!this.ctx || !this.fx || !this.noise) return
    const effect = cue.kind
    if (effect === 'bossDown') this.music?.victory()
    if (this.fxVolume === 0) return
    const now = this.ctx.currentTime
    if (now - (this.lastCue.get(effect) ?? -1) < (COOLDOWNS[effect] ?? .026)) return
    this.lastCue.set(effect, now)
    const priority = IMPORTANT.has(effect) || cue.enemy === 'ronin' && ['entry', 'wind', 'stomp', 'shoot'].includes(effect)
    const distance = POSITIONAL.has(effect) ? cue.x - listenerX : 0
    const sound: Sound = {
      volume: 1 - clamp(Math.abs(distance) / 460, 0, 1) * (priority ? .27 : .48),
      pan: clamp(distance / 280, -.68, .68),
      priority
    }
    const pitch = .945 + Math.random() * .11
    const variation = .92 + Math.random() * .16
    const variant = cue.variant ?? 0
    if (this.special(cue, sound, now)) return
    if (effect === 'slash') {
      const attack = variant === 1 || variant === 2 ? variant : 0
      this.hiss(sound, [.09, .077, .147][attack], [.135, .131, .195][attack] * variation, [3260, 4170, 2240][attack] * pitch, now)
      this.tone(sound, [360, 560, 249][attack] * pitch, [118, 198, 80][attack], .097 + .026 * attack, .062, 'triangle', now)
      return
    }
    if (effect === 'hit' || effect === 'kill' || effect === 'critical' || effect === 'perfect' ||
        effect === 'block' || effect === 'rupture') {
      if (effect === 'kill' && (variant === 2 || cue.inBreak)) return
      const parry = effect === 'perfect'
      const heavy = effect === 'critical' || effect === 'rupture'
      const armored = cue.enemy === 'ronin' || cue.enemy === 'tank'
      this.hiss(sound, heavy ? .133 : .081, (heavy ? .169 : .107) * variation, (parry ? 5600 : armored ? 2700 : 4150) * pitch, now)
      this.tone(sound, (parry ? 1510 : effect === 'block' ? 1090 : armored ? 712 : 831) * pitch,
        (parry ? 1430 : 492) * pitch, parry ? .23 : .12, heavy ? .067 : .098, 'triangle', now + .009)
      if (parry) this.tone(sound, 1946 * pitch, 1820 * pitch, .31, .081, 'sine', now + .027)
      if (effect !== 'block') this.tone(sound, heavy ? 144 : 191, heavy ? 51 : 63, heavy ? .205 : .103,
        (heavy ? .275 : .168) * variation, 'sine', now)
      return
    }
    if (effect === 'break' || effect === 'resolve' || effect === 'stomp' || effect === 'death') {
      const suck = effect === 'break'
      const resolve = effect === 'resolve'
      this.hiss(sound, suck ? .34 : .22, .16, suck ? 830 : 2900, now, suck ? .15 : .008)
      this.tone(sound, suck ? 60 : resolve ? 163 : 113, suck ? 181 : 39,
        suck ? .36 : .43, .30, 'sine', now, suck ? .18 : .008)
      this.tone(sound, suck ? 179 : 321, 53, .30, .114, 'triangle', now + .022)
      if (resolve) this.tone(sound, 98, 43, .42, .16, 'sine', now + .073)
      return
    }
    const basic = MOVEMENT_AND_COMBAT[effect]
    if (!basic) return
    const [from, to, length, volume, noiseBand] = basic
    this.tone(sound, from * pitch, to * pitch, length, volume * variation, 'triangle', now)
    this.hiss(sound, length, volume * .66, noiseBand * pitch, now)
  }

  private special(cue: Cue, sound: Sound, at: number): boolean {
    switch (cue.kind) {
      case 'wave':
        this.tone(sound, 174, 174, .23, .13, 'triangle', at)
        this.tone(sound, 233, 233, .35, .105, 'triangle', at + .115)
        return true
      case 'storm':
        this.music?.duck(.63, 1.12)
        this.hiss(sound, 1.12, .255, 480, at, .33)
        this.tone(sound, 58, 94, 1.02, .18, 'sine', at, .37)
        this.tone(sound, 137, 113, .51, .11, 'triangle', at + .21, .13)
        return true
      case 'entry':
        if (cue.enemy !== 'ronin') return false
        this.music?.duck(.44, .65)
        this.hiss(sound, .43, .195, 850, at)
        this.tone(sound, 128, 48, .79, .32, 'sine', at)
        this.tone(sound, 311, 298, .64, .125, 'triangle', at + .065)
        this.tone(sound, 468, 454, .74, .069, 'sine', at + .19, .03)
        return true
      case 'surge':
        this.music?.duck(.43, .62)
        this.tone(sound, 72, 142, .62, .22, 'triangle', at, .11)
        this.hiss(sound, .46, .25, 1580, at + .085, .19)
        this.tone(sound, 222, 353, .40, .11, 'triangle', at + .19, .08)
        this.tone(sound, 439, 575, .25, .125, 'sine', at + .39, .045)
        return true
      case 'wind':
        this.telegraph(cue, sound, at)
        return true
      case 'shoot':
        if (cue.enemy !== 'ronin') return false
        this.hiss(sound, .123, .205, 3070, at)
        this.tone(sound, 452, 147, .21, .17, 'triangle', at)
        return true
      case 'stomp':
        if (cue.enemy !== 'ronin') return false
        this.tone(sound, 154, 43, .4, .29, 'sine', at)
        this.hiss(sound, .27, .245, 1140, at)
        this.tone(sound, 355, 77, .25, .145, 'triangle', at + .026)
        return true
      case 'thunderTell':
        this.music?.duck(.64, .38)
        this.hiss(sound, .30, .14, 5250, at, .045)
        this.tone(sound, 610, 777, .18, .148, 'triangle', at)
        this.tone(sound, 816, 1050, .23, .156, 'triangle', at + .20)
        return true
      case 'thunderHit':
        this.hiss(sound, .12, .27, 4630, at, .004)
        this.hiss(sound, .51, .18, 365, at + .023)
        this.tone(sound, 161, 39, .49, .24, 'sine', at)
        return true
      case 'chargeDrop':
        this.tone(sound, 498, 664, .16, .095, 'triangle', at + .04)
        this.tone(sound, 987, 890, .25, .08, 'sine', at + .065)
        return true
      case 'chargePickup':
        this.tone(sound, 660, 724, .11, .121, 'triangle', at)
        this.tone(sound, 990, 1056, .29, .118, 'sine', at + .055)
        return true
      case 'bossDown':
        this.music?.duck(.46, 1.14)
        this.tone(sound, 143, 44, .44, .25, 'sine', at)
        this.hiss(sound, .28, .167, 1660, at)
        this.tone(sound, 294, 294, .78, .14, 'triangle', at + .16, .03)
        this.tone(sound, 370, 370, .79, .113, 'sine', at + .31, .035)
        this.tone(sound, 440, 440, .87, .124, 'sine', at + .47, .04)
        return true
      default:
        return false
    }
  }

  private telegraph(cue: Cue, sound: Sound, at: number) {
    if (cue.enemy !== 'ronin') {
      const pitch = cue.enemy === 'tank' ? 330 : cue.enemy === 'shooter' ? 920 : 650
      this.hiss(sound, .12, .118, pitch * 2, at)
      this.tone(sound, pitch, pitch * 1.12, .095, .093, 'triangle', at)
      return
    }
    switch (cue.variant) {
      case 4:
        this.tone(sound, 98, 142, .43, .18, 'triangle', at, .05)
        this.hiss(sound, .28, .19, 720, at + .085, .095)
        break
      case 3:
        this.hiss(sound, .16, .17, 2400, at)
        this.tone(sound, 603, 401, .15, .13, 'triangle', at + .02)
        break
      case 2:
        this.tone(sound, 690, 690, .088, .122, 'triangle', at)
        this.tone(sound, 897, 972, .14, .15, 'triangle', at + .09)
        break
      case 1:
        this.tone(sound, 480, 270, .26, .15, 'triangle', at)
        this.hiss(sound, .17, .16, 2050, at + .018)
        break
      default:
        this.tone(sound, 317, 205, .20, .137, 'triangle', at)
        this.hiss(sound, .08, .14, 1730, at)
    }
  }

  private tone(sound: Sound, from: number, to: number, length: number, volume: number, type: OscillatorType, at: number,
    attack = .008) {
    if (this.voices.size >= (sound.priority ? 20 : 12)) return
    const ctx = this.ctx!
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, at)
    osc.frequency.exponentialRampToValueAtTime(to, at + length)
    this.envelope(osc, sound, at, length, volume, attack)
  }

  private hiss(sound: Sound, length: number, volume: number, band: number, at: number, attack = .008) {
    if (this.voices.size >= (sound.priority ? 20 : 12)) return
    const ctx = this.ctx!
    const noise = ctx.createBufferSource()
    noise.buffer = this.noise!
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = band
    filter.Q.value = .8
    noise.connect(filter)
    const readOffset = Math.random() * Math.min(1.1, noise.buffer.duration - length)
    this.envelope(noise, sound, at, length, volume, attack, filter, readOffset)
  }

  private envelope(source: AudioScheduledSourceNode, sound: Sound, at: number, length: number, volume: number,
    attack: number, output: AudioNode = source, readOffset = 0) {
    const ctx = this.ctx!
    const bus = this.fx!
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(.0001, at)
    gain.gain.exponentialRampToValueAtTime(volume * sound.volume, at + attack)
    gain.gain.exponentialRampToValueAtTime(.0001, at + length)
    output.connect(gain)
    const panner = sound.pan === 0 ? undefined : ctx.createStereoPanner()
    if (panner) {
      panner.pan.value = sound.pan
      gain.connect(panner).connect(bus)
    } else gain.connect(bus)
    this.voices.add(source)
    if (source instanceof AudioBufferSourceNode) source.start(at, readOffset)
    else source.start(at)
    source.stop(at + length + .01)
    source.onended = () => {
      this.voices.delete(source)
      source.disconnect()
      if (output !== source) output.disconnect()
      gain.disconnect()
      panner?.disconnect()
    }
  }
}
