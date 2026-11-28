const key = 'arybsi.last-strike.v1'
export type Settings = { language: 'en' | 'ru', music: number, sfx: number, shake: boolean, flashes: boolean }
export type Save = { best: number, runs: number, settings: Settings }

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export function loadSave(): Save {
  let value: Partial<Save> = {}
  try { value = JSON.parse(localStorage.getItem(key) ?? '{}') ?? {} } catch { /* browser storage is optional */ }
  const opts = value.settings ?? {} as Partial<Settings>
  const volume = (v: number | undefined, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback
  return {
    best: typeof value.best === 'number' && value.best > 0 ? Math.floor(value.best) : 0,
    runs: typeof value.runs === 'number' && value.runs > 0 ? Math.floor(value.runs) : 0,
    settings: { language: opts.language === 'ru' ? 'ru' : 'en', music: volume(opts.music, .34), sfx: volume(opts.sfx, .62),
      shake: typeof opts.shake === 'boolean' ? opts.shake : !reduced(), flashes: typeof opts.flashes === 'boolean' ? opts.flashes : !reduced() }
  }
}

export function saveLocal(save: Save) {
  try { localStorage.setItem(key, JSON.stringify(save)) } catch { /* continue with the session state */ }
}
