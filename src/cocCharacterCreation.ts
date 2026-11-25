import type { AbilityRoll, CareerPreset, CharacterCreation } from './characterCreationTypes'
import type { SheetValues } from './characterSheetTypes'
import { calculateCocDerivedValues, cocCharacterSheet } from './cocCharacterSheet'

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
  credit: [number, number]
  skills: string
  allocation: string[]
  specialties?: SheetValues
  secondary?: 'dex' | 'str'
}

const interpersonal = '社交技能四选一（魅惑、话术、恐吓、说服）'
const physicalChoices = (occupation: Occupation): Occupation[] =>
  (['dex', 'str'] as const).map(secondary => ({ ...occupation, id: `${occupation.id}-${secondary}`, secondary }))

const occupations: Occupation[] = [
  { id: 'antiquarian', label: '古董收藏家', credit: [30, 70],
    skills: `估价、艺术/手艺（任选专长）、历史、图书馆使用、外语、${interpersonal}、侦查、另选一项技能`,
    allocation: ['appraise', 'art_craft', 'history', 'library_use', 'language_other', 'persuade', 'spot_hidden', 'archaeology'],
    specialties: { art_craft_specialty: '修复', language_other_specialty: '拉丁语' } },
  { id: 'author', label: '作家', credit: [9, 30],
    skills: '艺术/手艺（文学）、历史、图书馆使用、博物学或神秘学、外语、母语、心理学、另选一项技能',
    allocation: ['art_craft', 'history', 'library_use', 'occult', 'language_other', 'language_own', 'psychology', 'listen'],
    specialties: { art_craft_specialty: '文学', language_other_specialty: '法语' } },
  { id: 'doctor', label: '医生', credit: [30, 80],
    skills: '急救、外语（拉丁语）、医学、心理学、科学（生物学）、科学（药学）、另选两项学术或个人专长技能',
    allocation: ['first_aid', 'language_other', 'medicine', 'psychology', 'science', 'science_pharmacy', 'psychoanalysis', 'library_use'],
    specialties: { language_other_specialty: '拉丁语', science_specialty: '生物学' } },
  { id: 'journalist', label: '记者', credit: [9, 30],
    skills: `艺术/手艺（摄影）、历史、图书馆使用、母语、${interpersonal}、心理学、另选两项技能`,
    allocation: ['art_craft', 'history', 'library_use', 'language_own', 'fast_talk', 'psychology', 'listen', 'spot_hidden'],
    specialties: { art_craft_specialty: '摄影' } },
  { id: 'professor', label: '教授', credit: [20, 70],
    skills: '图书馆使用、外语、母语、心理学、另选四项学术或个人专长技能',
    allocation: ['library_use', 'language_other', 'language_own', 'psychology', 'history', 'anthropology', 'archaeology', 'natural_world'],
    specialties: { language_other_specialty: '拉丁语' } },
  ...physicalChoices({ id: 'private-investigator', label: '私家侦探', credit: [9, 30],
    skills: `艺术/手艺（摄影）、乔装、法律、图书馆使用、${interpersonal}、心理学、侦查、另选一项技能（如锁匠或射击）`,
    allocation: ['art_craft', 'disguise', 'law', 'library_use', 'fast_talk', 'psychology', 'spot_hidden', 'locksmith'],
    specialties: { art_craft_specialty: '摄影' } }),
  ...physicalChoices({ id: 'police-detective', label: '警探', credit: [20, 50],
    skills: `艺术/手艺（表演）或乔装、射击（选择专长）、法律、聆听、${interpersonal}、心理学、侦查、另选一项技能`,
    allocation: ['disguise', 'firearms_handgun', 'law', 'listen', 'intimidate', 'psychology', 'spot_hidden', 'first_aid'] }),
  ...physicalChoices({ id: 'criminal', label: '犯罪者', credit: [5, 65],
    skills: `${interpersonal}、心理学、侦查、潜行；另从估价、乔装、格斗、射击、锁匠、机械维修、妙手中选择四项专长`,
    allocation: ['fast_talk', 'psychology', 'spot_hidden', 'stealth', 'disguise', 'fighting_brawl', 'locksmith', 'sleight_of_hand'] }),
]

const interestSkills = ['spot_hidden', 'listen', 'first_aid', 'stealth', 'library_use', 'navigate']
const skillFields = cocCharacterSheet.sections.filter(section => section.title.endsWith('技能')).flatMap(section => section.fields)

function distribute(points: number, keys: string[], totals: Record<string, number>): number {
  // Give each recommended skill an equal share, redistributing points when one reaches 99.
  let remaining = points
  while (remaining > 0) {
    const available = keys.filter(key => totals[key] < 99)
    if (!available.length) break
    const share = Math.floor(remaining / available.length)
    const extra = remaining % available.length
    for (const [index, key] of available.entries()) {
      const added = Math.min(share + (index < extra ? 1 : 0), 99 - totals[key])
      totals[key] += added
      remaining -= added
    }
  }
  return remaining
}

function allocateSkills(occupation: Occupation, values: SheetValues, occupationPoints: number | undefined) {
  const derived = calculateCocDerivedValues(values)
  const interestPoints = derived.interestPoints
  const dynamicBases = { dodge: derived.dodgeBase, language_own: derived.ownLanguageBase } as Record<string, number | undefined>
  const [creditMinimum] = occupation.credit
  if (occupationPoints === undefined || interestPoints === undefined) {
    return { reason: '请先填写年龄调整后的教育、智力及职业公式所需属性。' }
  }
  if (occupationPoints < creditMinimum) return { reason: '职业技能点不足以达到该职业的信用评级下限。' }
  const hasSkillEdits = skillFields.some(field => {
    const value = values[field.key]?.trim()
    const base = dynamicBases[field.key] ?? field.defaultValue ?? ''
    return value && value !== String(base)
  })
  if (hasSkillEdits) return { reason: '卡面已有技能或专长记录，可直接手动分配剩余点数。' }

  // The sheet has one Science field. Record the doctor's second specialty alongside other skills.
  const bases: Record<string, number> = { science_pharmacy: 1 }
  for (const field of skillFields) {
    const base = dynamicBases[field.key] ?? (field.defaultValue && Number(field.defaultValue))
    if (typeof base === 'number') bases[field.key] = base
  }
  const totals = { ...bases, credit_rating: creditMinimum }
  const unspentOccupation = distribute(occupationPoints - creditMinimum, occupation.allocation, totals)
  const unspentInterest = distribute(interestPoints, interestSkills, totals)
  if (unspentOccupation || unspentInterest) return { reason: '推荐技能达到 99%，请按团规手动分配剩余点。' }
  const patch: SheetValues = { ...occupation.specialties }
  for (const [key, value] of Object.entries(totals)) {
    if (value <= bases[key]) continue
    if (key === 'science_pharmacy') patch.additional_skills = `科学（药学）${value}%`
    else patch[key] = String(value)
  }
  return { patch, summary: `职业技能点 ${occupationPoints}（含信用评级 ${creditMinimum}） · 个人兴趣点 ${interestPoints}` }
}

function occupationPreset(occupation: Occupation): CareerPreset {
  const secondaryLabel = occupation.secondary === 'dex' ? '敏捷' : '力量'
  const formula = occupation.secondary ? `EDU × 2 + ${occupation.secondary.toUpperCase()} × 2` : 'EDU × 4'
  const points = (values: SheetValues): number | undefined => {
    const edu = score(values, 'edu')
    const secondary = occupation.secondary ? score(values, occupation.secondary) : undefined
    if (edu === undefined) return undefined
    if (!occupation.secondary) return edu * 4
    return secondary === undefined ? undefined : (edu + secondary) * 2
  }
  const guidance = `职业技能：${occupation.skills}。信用评级范围：${occupation.credit.join('–')}（从职业技能点中分配）。职业技能点：${formula}。`
  return {
    id: occupation.id,
    label: occupation.secondary ? `${occupation.label}（${secondaryLabel}计点）` : occupation.label,
    allocateSkills: values => allocateSkills(occupation, values, points(values)),
    patch: values => {
      const total = points(values)
      return {
        occupation: occupation.label,
        occupation_skills: guidance,
        occupation_points: total === undefined ? '' : String(total),
      }
    },
    description: values => {
      const total = points(values)
      return `${guidance}${total === undefined ? '填写所需属性后可计算总额。' : `当前职业技能点总额：${total}。`}采用《守秘人规则书》第七版职业表。`
    },
  }
}

export const cocCharacterCreation: CharacterCreation = {
  careerLabel: '职业',
  presets: occupations.map(occupationPreset),
  abilities,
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
