const en = {
  play: 'Play', controls: 'Controls', settings: 'Settings', best: 'Best score', back: 'Back',
  slogan: 'One blade. One life. No second chances.', pause: 'Paused', resume: 'Resume',
  retry: 'Retry', menu: 'Main menu', dead: 'Run ended', final: 'Final score', time: 'Survival time',
  kills: 'Enemies defeated', wave: 'Wave', score: 'Score', combo: 'Combo', parries: 'Perfect parries',
  breakKills: 'Break kills', music: 'Music', sfx: 'Sound effects', shake: 'Camera shake', flashes: 'Intense flashes',
  language: 'Language', musicCredits: 'Music credits', move: 'Move', jump: 'Jump', slash: 'Slash', parry: 'Parry', dash: 'Dash',
  restart: 'Restart', ready: 'Ready', double: 'Double', triple: 'Triple', untouchable: 'Untouchable',
  perfect: 'Perfect parry', timeBreaker: 'Time breaker', breakActive: 'Break active', ronin: 'Ronin approaching',
  bossDown: 'Ronin defeated', roninPhase: 'Ronin unleashed', stormWarning: 'The storm brings Ronin',
  reinforcements: 'Reinforcements incoming', endlessWave: 'Hold the rooftop',
  firstHint: 'Move with A / D · Jump with Space · Slash with LMB or J',
  parryHint: 'Parry incoming attacks with RMB or K · Dash with Shift',
  breakHint: 'BREAK ready · Press Q to stop the rush',
  lightningHint: 'Clear the marked area or lure an enemy into it', chargeHint: 'Walk over the charge to restore 25% BREAK',
  showcase: 'Showcase', showcaseKeys: '1 BREAK · 2 Ronin · 3 Parry · 4 Combo · 5 Finisher · 6 Storm · H HUD · R Repeat',
  lmb: 'LMB', rmb: 'RMB', loading: 'Loading rooftop…', newBest: 'New record'
}
export type CopyKey = keyof typeof en
const ru: Record<CopyKey, string> = {
  play: 'Играть', controls: 'Управление', settings: 'Настройки', best: 'Рекорд', back: 'Назад',
  slogan: 'Один клинок. Одна жизнь. Без права на ошибку.', pause: 'Пауза', resume: 'Продолжить',
  retry: 'Повторить', menu: 'Главное меню', dead: 'Забег окончен', final: 'Итоговый счёт', time: 'Время выживания',
  kills: 'Побеждено врагов', wave: 'Волна', score: 'Счёт', combo: 'Серия', parries: 'Точные парирования',
  breakKills: 'Убийства в BREAK', music: 'Музыка', sfx: 'Звуковые эффекты', shake: 'Тряска камеры', flashes: 'Яркие вспышки',
  language: 'Язык', musicCredits: 'Авторы музыки', move: 'Движение', jump: 'Прыжок', slash: 'Удар', parry: 'Парирование', dash: 'Рывок',
  restart: 'Перезапуск', ready: 'Готово', double: 'Двойной удар', triple: 'Тройной удар', untouchable: 'Неуязвимый',
  perfect: 'Точное парирование', timeBreaker: 'Разлом времени', breakActive: 'BREAK активен', ronin: 'Приближается ронин',
  bossDown: 'Ронин повержен', roninPhase: 'Ронин меняет стойку', stormWarning: 'Шторм приводит ронина',
  reinforcements: 'Идёт подкрепление', endlessWave: 'Удерживай крышу',
  firstHint: 'A / D — движение · Space — прыжок · ЛКМ или J — удар',
  parryHint: 'ПКМ или K — парирование · Shift — рывок',
  breakHint: 'BREAK готов · Нажмите Q, чтобы замедлить время',
  lightningHint: 'Выйди из отмеченной зоны или заманивай в неё врагов', chargeHint: 'Подбери заряд, чтобы восстановить 25% BREAK',
  showcase: 'Демонстрация', showcaseKeys: '1 BREAK · 2 Ронин · 3 Парирование · 4 Комбо · 5 Финал · 6 Шторм · H HUD · R Повтор',
  lmb: 'ЛКМ', rmb: 'ПКМ', loading: 'Загрузка крыши…', newBest: 'Новый рекорд'
}
export const copy = { en, ru }

export const clock = (seconds: number) => [Math.floor(seconds / 60), Math.floor(seconds % 60)]
  .map(v => String(v).padStart(2, '0')).join(':')
