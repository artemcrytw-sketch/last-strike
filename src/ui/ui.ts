import type { Run } from '../combat/run.ts'
import { timing } from '../config.ts'
import { loadSave, saveLocal, type Settings } from '../systems/save.ts'
import { clock, copy, type CopyKey } from './copy.ts'

export type Screen = 'menu' | 'playing' | 'paused' | 'dead' | 'controls' | 'settings'
type Command = 'start' | 'resume' | 'menu' | 'controls' | 'settings' | 'back'
const format = (n: number) => String(n).padStart(6, '0')

export class UI {
  save = loadSave()
  screen: Screen = 'menu'
  returnTo: 'menu' | 'paused' = 'menu'
  hideHud = false
  newBest = false
  private overlay = document.querySelector<HTMLElement>('#overlay')!
  private hud = document.querySelector<HTMLElement>('#hud')!
  private score!: HTMLElement
  private combo!: HTMLElement
  private time!: HTMLElement
  private wave!: HTMLElement
  private meter!: HTMLElement
  private meterText!: HTMLElement
  private message!: HTMLElement
  private hint!: HTMLElement
  private boss!: HTMLElement
  private bossFill!: HTMLElement

  constructor(readonly showcase: boolean, readonly command: (command: Command) => void) {
    this.overlay.addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-command]')
      if (button) this.command(button.dataset.command as Command)
    })
    this.overlay.addEventListener('input', event => {
      const input = event.target as HTMLInputElement
      const key = input.name as keyof Settings
      if (key === 'music' || key === 'sfx') this.save.settings[key] = Number(input.value)
      if (key === 'shake' || key === 'flashes') this.save.settings[key] = input.checked
      if (key === 'language') this.save.settings.language = input.value === 'ru' ? 'ru' : 'en'
      saveLocal(this.save)
      if (key === 'language') {
        this.show('settings')
        this.overlay.querySelector<HTMLElement>('select')?.focus()
      }
    })
  }

  t(key: CopyKey) { return copy[this.save.settings.language][key] }

  result(run: Run) {
    this.newBest = !this.showcase && run.score.points > this.save.best
    if (!this.showcase) {
      this.save.best = Math.max(run.score.points, this.save.best)
      this.save.runs++
      saveLocal(this.save)
    }
    this.show('dead', run)
  }

  show(screen: Screen, run?: Run) {
    this.screen = screen
    document.documentElement.lang = this.save.settings.language
    this.overlay.hidden = screen === 'playing'
    this.hud.hidden = screen !== 'playing' || this.hideHud
    document.querySelector<HTMLElement>('#stage')!.dataset.screen = screen
    if (screen === 'playing') {
      this.setupHud()
      document.querySelector<HTMLElement>('canvas')?.focus({ preventScroll: true })
      return
    }

    const t = (key: CopyKey) => this.t(key)
    const button = (cmd: Command, key: CopyKey, primary = false, shortcut = '') =>
      `<button data-command="${cmd}" class="${primary ? 'primary' : ''}"><span>${t(key)}</span>${shortcut ? `<kbd>${shortcut}</kbd>` : ''}</button>`
    const title = (key: CopyKey) => `<h2>${t(key)}</h2>`
    let markup = ''
    if (screen === 'menu') {
      markup = `<div class="menu"><header class="studio">Arybsi Studio</header>
        <h1>LAST<span>STRIKE</span></h1><p class="slogan">${t('slogan')}</p>
        <div class="actions">${button('start', 'play', true, '↵')}${button('controls', 'controls')}${button('settings', 'settings')}</div>
        <div class="record">${t('best')} <strong>${format(this.save.best)}</strong></div>
        ${this.showcase ? `<div class="showcaseTag">${t('showcase')}</div>` : ''}
      </div>`
    } else if (screen === 'paused') {
      markup = title('pause') + button('resume', 'resume', true, 'Esc') + button('settings', 'settings') + button('menu', 'menu')
    } else if (screen === 'controls') {
      const controls: [CopyKey, string][] = [
        ['move', 'A / D · ← / →'], ['jump', 'Space'], ['slash', t('lmb') + ' / J'], ['parry', t('rmb') + ' / K'],
        ['dash', 'Shift'], ['restart', 'R'], ['pause', 'Esc']
      ]
      markup = title('controls') + '<dl>' + controls.map(([key, keys]) => `<dt>${t(key)}</dt><dd>${keys}</dd>`).join('') +
        '<dt>BREAK</dt><dd>Q</dd></dl>' + button('back', 'back', true, 'Esc')
    } else if (screen === 'settings') {
      const opts = this.save.settings
      markup = title('settings') + `<div class="settings">
        <label>${t('language')}<select name="language"><option value="en"${opts.language === 'en' ? ' selected' : ''}>English</option><option value="ru"${opts.language === 'ru' ? ' selected' : ''}>Русский</option></select></label>
        <label>${t('music')}<input type="range" min="0" max="1" step=".01" name="music" value="${opts.music}"></label>
        <label>${t('sfx')}<input type="range" min="0" max="1" step=".01" name="sfx" value="${opts.sfx}"></label>
        <label>${t('shake')}<input type="checkbox" name="shake" ${opts.shake ? 'checked' : ''}></label>
        <label>${t('flashes')}<input type="checkbox" name="flashes" ${opts.flashes ? 'checked' : ''}></label>
        <a class="musicCredits" target="_blank" rel="noopener" href="${import.meta.env.BASE_URL}licenses/Audio-CC-BY-4.0.md">${t('musicCredits')}</a>
      </div>` + button('back', 'back', true, 'Esc')
    } else if (run) {
      markup = title('dead') + `<p class="final">${this.newBest ? t('newBest') : t('final')}<strong>${format(run.score.points)}</strong></p>
        <dl><dt>${t('best')}</dt><dd>${format(this.save.best)}</dd>
        <dt>${t('time')}</dt><dd>${clock(run.score.time)}</dd>
        <dt>${t('kills')}</dt><dd>${run.score.kills}</dd>
        <dt>${t('wave')}</dt><dd>${run.waves.wave}</dd>
        <dt>${t('parries')}</dt><dd>${run.score.parries}</dd>
        <dt>${t('breakKills')}</dt><dd>${run.score.breakKills}</dd></dl>` +
        button('start', 'retry', true, 'R') + button('menu', 'menu')
    }
    this.overlay.innerHTML = screen === 'menu' ? markup : `<section class="panel">${markup}</section>`
    this.overlay.querySelector<HTMLElement>('button')?.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
  }

  private setupHud() {
    this.hud.innerHTML = `<div class="topHud"><div><span>${this.t('score')}</span><strong id="score"></strong></div>
      <div id="combo"></div><div class="time"><span id="wave"></span><strong id="clock"></strong></div></div>
      <div id="boss" hidden><span>RONIN</span><i></i></div><div id="message"></div>
      <div class="bottomHud"><div id="hint"></div><div id="breakMeter"><div class="meterLabel"><span>BREAK <kbd>Q</kbd></span><strong></strong></div><div class="track"><i></i></div></div></div>`
    const find = (selector: string) => this.hud.querySelector<HTMLElement>(selector)!
    this.score = find('#score')
    this.combo = find('#combo')
    this.time = find('#clock')
    this.wave = find('#wave')
    this.meter = find('.track i')
    this.meterText = find('.meterLabel strong')
    this.message = find('#message')
    this.hint = find('#hint')
    this.boss = find('#boss')
    this.bossFill = find('#boss i')
  }

  update(run: Run) {
    if (this.screen !== 'playing') return
    this.hud.hidden = this.hideHud
    if (this.hideHud) return
    const s = run.score
    const t = (key: CopyKey) => this.t(key)
    this.score.textContent = format(s.points)
    this.combo.textContent = s.combo >= 2 ? `×${s.multiplier.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}` : ''
    this.time.textContent = clock(s.time)
    this.wave.textContent = t('wave') + ' ' + String(run.waves.wave).padStart(2, '0')
    this.meter.style.transform = `scaleX(${run.meter.active ? run.meter.remaining / timing.break : run.meter.charge / 100})`
    this.meterText.textContent = run.meter.active ? run.meter.remaining.toFixed(1) + 's' :
      run.meter.charge === 100 ? t('ready') : Math.floor(run.meter.charge) + '%'
    this.meterText.parentElement!.dataset.ready = String(run.meter.charge === 100 || run.meter.active)
    this.message.textContent = run.messageTime > 0 ? t(run.message as CopyKey) : ''
    this.message.dataset.cue = run.message
    this.hint.textContent = this.showcase ? t('showcaseKeys') : run.lightning ? t('lightningHint') :
      run.meter.charge === 100 ? t('breakHint') :
      run.charges.length && !run.meter.active ? t('chargeHint') :
      this.save.runs < 3 && s.time < 4 ? t('firstHint') :
      this.save.runs < 3 && s.time < 10 ? t('parryHint') : ''
    const boss = run.enemies.find(enemy => enemy.kind === 'ronin' && enemy.hp > 0)
    this.boss.hidden = !boss
    if (boss) {
      this.boss.dataset.phase = boss.hp <= 4 ? '2' : '1'
      this.bossFill.style.transform = `scaleX(${boss.hp / 9})`
    }
  }
}
