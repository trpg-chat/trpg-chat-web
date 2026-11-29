import type { AbilityRoll, CharacterCreation } from './characterCreationTypes'
import type { SheetValues } from './characterSheetTypes'

const abilities = [
  { key: 'str', label: '力量 STR' }, { key: 'con', label: '体质 CON' },
  { key: 'siz', label: '体型 SIZ' }, { key: 'dex', label: '敏捷 DEX' },
  { key: 'app', label: '外貌 APP' }, { key: 'int', label: '智力 INT' },
  { key: 'pow', label: '意志 POW' }, { key: 'edu', label: '教育 EDU' },
]
type Die = (sides: number) => number

function rollAbilities(die: Die) {
  const roll = (key: string, label: string, twoDice = false): AbilityRoll => {
    const dice = Array.from({ length: twoDice ? 2 : 3 }, () => die(6))
    const total = dice.reduce((sum, value) => sum + value, twoDice ? 6 : 0) * 5
    return { key, label: `${label}（${twoDice ? '(2D6+6)' : '3D6'} × 5）`, value: String(total), dice }
  }
  return [
    ...abilities.map(({ key, label }) => roll(key, label, ['siz', 'int', 'edu'].includes(key))),
    roll('luck_initial', '起始幸运'),
  ]
}

export const cocCharacterCreation: CharacterCreation = {
  careerLabel: '职业', presets: [], abilities, rollAbilities,
}

export function cocAgeRule(age: number) {
  if (!Number.isInteger(age) || age < 15 || age >= 90) return undefined
  if (age < 20) return { deduction: 5, keys: ['str', 'siz'], appearance: 0, educationChecks: 0 }
  if (age < 40) return { deduction: 0, keys: [], appearance: 0, educationChecks: 1 }
  const band = Math.floor(age / 10) - 4
  return { deduction: [5, 10, 20, 40, 80][band], keys: ['str', 'con', 'dex'],
    appearance: (band + 1) * 5, educationChecks: Math.min(4, band + 2) }
}

export function rollCocInvestigator(age: number, die: Die) {
  const rule = cocAgeRule(age)
  if (!rule) return undefined
  const rolls = rollAbilities(die)
  const values = Object.fromEntries(rolls.map(roll => [roll.key, roll.value]))
  const luck = [Number(values.luck_initial)]
  const education = Number(values.edu)
  const checks: { roll: number; before: number; increase: number }[] = []
  if (age < 20) {
    luck.push((die(6) + die(6) + die(6)) * 5)
    values.luck_initial = String(Math.max(...luck))
    values.edu = String(education - 5)
  } else {
    for (let i = 0; i < rule.educationChecks; i++) {
      const before = Number(values.edu)
      const roll = die(100)
      const increase = roll > before ? die(10) : 0
      values.edu = String(Math.min(99, before + increase))
      checks.push({ roll, before, increase })
    }
  }
  values.app = String(Number(values.app) - rule.appearance)
  return { rule, values, luck, education, checks }
}

export type CocInvestigatorRoll = NonNullable<ReturnType<typeof rollCocInvestigator>>

export function allocateCocAgeDeduction({ rule, values }: CocInvestigatorRoll, allocations: SheetValues) {
  const result = { ...values }
  let total = 0
  for (const key of rule.keys) {
    const raw = allocations[key] || '0'
    if (!/^\d+$/.test(raw)) return undefined
    const deduction = Number(raw)
    total += deduction
    result[key] = String(Number(values[key]) - deduction)
  }
  return total === rule.deduction && Object.values(result).every(value => Number(value) >= 1) ? result : undefined
}
