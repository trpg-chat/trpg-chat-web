import type { AbilityRoll, CareerPreset, CharacterCreation } from './characterCreationTypes'
import type { SheetValues } from './characterSheetTypes'
import { calculateCocDerivedValues } from './cocCharacterSheet'

// Chaosium, Call of Cthulhu Keeper Rulebook (7th edition), pp. 30–41.
// Use the Keeper Rulebook occupation table consistently: the Investigator Handbook
// expands some occupations and is not interchangeable with this table.
// https://www.chaosium.com/call-of-cthulhu-keeper-rulebook-hardcover/
// The official introductory wiki also documents the eight common skill lists and
// resource calculations (its quick-start skill allocation is a different method):
// https://cthulhuwiki.chaosium.com/investigators/step-three-occupation-and-skills.html
// https://cthulhuwiki.chaosium.com/investigators/step-two-secondary-attributes.html

const abilities = [
  { key: 'str', label: '力量 STR' }, { key: 'con', label: '体质 CON' },
  { key: 'siz', label: '体型 SIZ' }, { key: 'dex', label: '敏捷 DEX' },
  { key: 'app', label: '外貌 APP' }, { key: 'int', label: '智力 INT' },
  { key: 'pow', label: '意志 POW' }, { key: 'edu', label: '教育 EDU' },
]

function score(values: SheetValues, key: string): number | undefined {
  const input = values[key]?.trim()
  if (!input) return undefined
  const value = Number(input)
  return Number.isSafeInteger(value) && value > 0 ? value : undefined
}

interface Occupation {
  id: string
  label: string
  credit: string
  skills: string
  secondary?: 'dex' | 'str'
}

const interpersonal = '社交技能四选一（魅惑、话术、恐吓、说服）'
const physicalChoices = (id: string, label: string, credit: string, skills: string): Occupation[] =>
  (['dex', 'str'] as const).map(secondary => ({ id: `${id}-${secondary}`, label, credit, skills, secondary }))

const occupations: Occupation[] = [
  { id: 'antiquarian', label: '古董收藏家', credit: '30–70',
    skills: `估价、艺术/手艺（任选专长）、历史、图书馆使用、外语、${interpersonal}、侦查、另选一项技能` },
  { id: 'author', label: '作家', credit: '9–30',
    skills: '艺术/手艺（文学）、历史、图书馆使用、博物学或神秘学、外语、母语、心理学、另选一项技能' },
  { id: 'doctor', label: '医生', credit: '30–80',
    skills: '急救、外语（拉丁语）、医学、心理学、科学（生物学）、科学（药学）、另选两项学术或个人专长技能' },
  { id: 'journalist', label: '记者', credit: '9–30',
    skills: `艺术/手艺（摄影）、历史、图书馆使用、母语、${interpersonal}、心理学、另选两项技能` },
  { id: 'professor', label: '教授', credit: '20–70',
    skills: '图书馆使用、外语、母语、心理学、另选四项学术或个人专长技能' },
  ...physicalChoices('private-investigator', '私家侦探', '9–30',
    `艺术/手艺（摄影）、乔装、法律、图书馆使用、${interpersonal}、心理学、侦查、另选一项技能（如锁匠或射击）`),
  ...physicalChoices('police-detective', '警探', '20–50',
    `艺术/手艺（表演）或乔装、射击（选择专长）、法律、聆听、${interpersonal}、心理学、侦查、另选一项技能`),
  ...physicalChoices('criminal', '犯罪者', '5–65',
    `${interpersonal}、心理学、侦查、潜行；另从估价、乔装、格斗、射击、锁匠、机械维修、妙手中选择四项专长`),
]

function occupationPreset(occupation: Occupation): CareerPreset {
  const secondaryLabel = occupation.secondary === 'dex' ? '敏捷' : '力量'
  const formula = occupation.secondary ? `EDU × 2 + ${occupation.secondary.toUpperCase()} × 2` : 'EDU × 4'
  const points = (values: SheetValues): number | undefined => {
    const edu = score(values, 'edu')
    const secondary = occupation.secondary ? score(values, occupation.secondary) : undefined
    if (edu === undefined || (occupation.secondary && secondary === undefined)) return undefined
    return occupation.secondary ? edu * 2 + secondary! * 2 : edu * 4
  }
  const guidance = `职业技能：${occupation.skills}。信用评级范围：${occupation.credit}（从职业技能点中分配）。职业技能点：${formula}。`
  return {
    id: occupation.id,
    label: occupation.secondary ? `${occupation.label}（${secondaryLabel}计点）` : occupation.label,
    patch: values => {
      const total = points(values)
      return {
        occupation: occupation.label,
        occupation_skills: guidance,
        ...(total === undefined ? {} : { occupation_points: String(total) }),
      }
    },
    description: values => {
      const total = points(values)
      return `${guidance}${total === undefined ? '填写所需属性后可计算总额。' : `当前职业技能点总额：${total}。`}技能数值、可选技能和信用评级由玩家分配；多门外语或科学等专长分别记录，多余专长可填在“其他技能 / 更多专长”。采用《守秘人规则书》第七版职业表。`
    },
  }
}

/** Only fill unrecorded starting resources; a zero or an existing loss is retained. */
export function initializeCocResources(values: SheetValues): SheetValues {
  const derived = calculateCocDerivedValues(values)
  const initial: Record<string, number | string | undefined> = {
    hp_current: derived.hpMax,
    mp_current: derived.mpMax,
    san_current: derived.sanityInitial,
    san_session_start: derived.sanityInitial,
    luck_current: score(values, 'luck_initial'),
  }
  const next: SheetValues = {}
  for (const [key, value] of Object.entries(initial)) {
    if (!values[key]?.trim() && value !== undefined) next[key] = String(value)
  }
  return next
}

export const cocCharacterCreation: CharacterCreation = {
  careerLabel: '职业',
  presets: occupations.map(occupationPreset),
  abilities,
  initialize: initializeCocResources,
  rollAbilities: die => {
    const roll = (key: string, label: string, twoDice = false): AbilityRoll => {
      const dice = Array.from({ length: twoDice ? 2 : 3 }, () => die(6))
      const total = dice.reduce((sum, value) => sum + value, twoDice ? 6 : 0) * 5
      return { key, label: `${label}（${twoDice ? '(2D6+6)' : '3D6'} × 5）`, value: String(total), dice }
    }
    // These are the base rolls, before the player's age adjustments and EDU checks.
    return [
      ...abilities.map(({ key, label }) => roll(key, label, ['siz', 'int', 'edu'].includes(key))),
      roll('luck_initial', '起始幸运'),
    ]
  },
}
