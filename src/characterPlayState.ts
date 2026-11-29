import { calculateCocDerivedValues } from './cocCharacterSheet'
import type { SheetField, SheetValues } from './characterSheetTypes'

export type PlaySystem = 'COC7' | 'DND2024'
export const playSystemNames: Record<PlaySystem, string> = { COC7: 'CoC 第七版', DND2024: 'D&D 2024' }

const MAX_SCENE_VALUE = 2_147_483_647
const numeric = (key: string, label: string, max = MAX_SCENE_VALUE, defaultValue = ''): SheetField =>
  ({ key, label, kind: 'number', min: 0, max, defaultValue })

const cocFields: SheetField[] = [
  numeric('hp_current', '当前生命 HP'),
  numeric('mp_current', '当前魔法 MP'),
  numeric('san_current', '当前理智 SAN', 99),
  numeric('san_day_start', '本游戏日开始时的理智', 99),
  numeric('san_day_loss', '本游戏日累计理智损失'),
  numeric('luck_current', '当前幸运', 99),
  numeric('credit_rating_current', '当前信用评级', 99),
  numeric('armor_current', '当前护甲'),
  numeric('movement_current', '当前移动率 MOV'),
  numeric('cash_current', '当前现金'),
  numeric('ammo_current', '当前弹药'),
  { key: 'conditions', label: '当前状态', kind: 'textarea' },
]

const dndFields: SheetField[] = [
  numeric('hitPoints', '当前生命值 HP'),
  numeric('temporaryHitPoints', '临时生命值', undefined, '0'),
  { key: 'remainingHitDice', label: '剩余生命骰' },
  {
    key: 'heroicInspiration', label: '英雄激励', kind: 'select', defaultValue: 'no',
    options: [{ value: 'no', label: '无' }, { value: 'yes', label: '有' }],
  },
  numeric('deathSaveSuccesses', '死亡豁免成功次数', 3, '0'),
  numeric('deathSaveFailures', '死亡豁免失败次数', 3, '0'),
  numeric('exhaustion', '力竭等级', 6, '0'),
  { key: 'conditions', label: '当前状态', kind: 'textarea' },
  ...Array.from({ length: 9 }, (_, index) => numeric(`spellSlots${index + 1}Remaining`, `${index + 1} 环剩余法术位`)),
  numeric('pactSlotsRemaining', '契约魔法剩余法术位'),
]

export function playFields(system: PlaySystem, cardData?: SheetValues): SheetField[] {
  if (system !== 'COC7') return dndFields
  if (!cardData) return cocFields
  const { hpMax, sanityMax } = calculateCocDerivedValues(cardData)
  return cocFields.map(field => {
    if (field.key === 'hp_current' && hpMax !== undefined) return { ...field, max: hpMax }
    if (field.key === 'san_current') return { ...field, max: sanityMax }
    return field
  })
}

function initialNumber(value: string | number | undefined, maximum = MAX_SCENE_VALUE) {
  if (value === undefined || String(value).trim() === '') return ''
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed >= 0 ? String(Math.min(parsed, maximum)) : ''
}

function initialCash(value: string | undefined) {
  const text = value?.trim() ?? ''
  const amount = Number(text)
  return /^\d+(?:\.\d{1,2})?$/.test(text) && Number.isFinite(amount) && amount <= MAX_SCENE_VALUE ? String(amount) : ''
}

export function initialPlayState(system: PlaySystem, cardData: SheetValues): SheetValues {
  const defaults = Object.fromEntries(playFields(system).map(field => [field.key, field.defaultValue ?? '']))
  if (system === 'COC7') {
    const derived = calculateCocDerivedValues(cardData)
    const sanity = initialNumber(derived.sanityInitial)
    return {
      ...defaults, hp_current: initialNumber(derived.hpMax), mp_current: initialNumber(derived.mpMax),
      san_current: sanity, san_day_start: sanity, san_day_loss: '0', luck_current: initialNumber(cardData.luck_initial, 99),
      credit_rating_current: initialNumber(cardData.credit_rating || '0', 99),
      armor_current: initialNumber(cardData.armor_base), movement_current: initialNumber(cardData.movement_base) || initialNumber(derived.move),
      cash_current: initialCash(cardData.cash), ammo_current: initialNumber(cardData.ammo_initial),
    }
  }
  const hitDice = cardData.hitDice?.trim() ?? ''
  const singlePool = /^(?:d\d+\s*[×x*]\s*(\d+)|(\d+)d\d+)$/i.exec(hitDice)
  return {
    ...defaults,
    hitPoints: initialNumber(cardData.maxHitPoints),
    remainingHitDice: singlePool?.[1] ?? singlePool?.[2] ?? hitDice,
    ...Object.fromEntries(Array.from({ length: 9 }, (_, index) => {
      const tier = index + 1
      return [`spellSlots${tier}Remaining`, initialNumber(cardData[`spellSlots${tier}Max`])]
    })),
    pactSlotsRemaining: initialNumber(cardData.pactSlotsMax),
  }
}

export function carryPlayState(system: PlaySystem, previous: SheetValues, card: SheetValues | undefined, current: SheetValues, initial: SheetValues) {
  const next = { ...current }
  for (const field of playFields(system, card)) {
    if ((current[field.key] ?? '') !== (initial[field.key] ?? '')) continue
    const source = previous[field.key] ?? (field.key === 'san_day_start' ? previous.san_session_start : undefined)
    if (source?.trim()) next[field.key] = ['san_current', 'hp_current', 'san_day_start'].includes(field.key) ? initialNumber(source, field.max) : source
  }
  if (system === 'COC7' && !previous.san_day_loss && previous.san_session_start) next.san_day_loss = ''
  return next
}

export function editablePlayState(system: PlaySystem, saved: SheetValues, card: SheetValues | undefined): SheetValues {
  if (system !== 'COC7') return { ...saved }
  const next = { ...saved }
  for (const field of playFields(system, card)) {
    if ((field.key === 'san_current' || field.key === 'hp_current') && next[field.key]?.trim()) {
      next[field.key] = initialNumber(next[field.key], field.max)
    }
  }
  if (!next.san_day_start && next.san_session_start) next.san_day_start = initialNumber(next.san_session_start, 99)
  return next
}
