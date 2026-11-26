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
  numeric('san_session_start', '本场开始时的理智', 99),
  numeric('luck_current', '当前幸运', 99),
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

export function playFields(system: PlaySystem): SheetField[] {
  return system === 'COC7' ? cocFields : dndFields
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
    const sanity = initialNumber(derived.sanityInitial, Math.min(99, derived.sanityMax ?? 99))
    return {
      ...defaults, hp_current: initialNumber(derived.hpMax), mp_current: initialNumber(derived.mpMax),
      san_current: sanity, san_session_start: sanity, luck_current: initialNumber(cardData.luck_initial, 99),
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
