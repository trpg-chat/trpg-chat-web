import type { AbilityRoll, CareerPreset, CharacterCreation } from './characterCreationTypes'
import type { SheetValues } from './characterSheetTypes'
import { cocOccupations, extraOccupationSkills, type Occupation, type OccupationAttribute } from './cocOccupations'
import { calculateCocDerivedValues, cocCharacterSheet } from './cocCharacterSheet'
import { customSkillsField, presetInterestField, readCocCustomSkills } from './cocCustomSkills'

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
  const customSkills = readCocCustomSkills(values[customSkillsField])
  const availableOccupation = occupationPoints - customSkills.reduce((sum, skill) => sum + skill.occupation, 0)
  const availableInterest = interestPoints - customSkills.reduce((sum, skill) => sum + skill.interest, 0)
  if (availableOccupation < creditMinimum) return { reason: '剩余职业技能点不足以达到信用评级下限。' }
  if (availableInterest < 0) return { reason: '自定义技能的兴趣加点超过可用总额。' }
  const hasSkillEdits = skillFields.some(field => {
    const value = values[field.key]?.trim()
    const base = dynamicBases[field.key] ?? field.defaultValue ?? ''
    return value && value !== String(base)
  })
  if (hasSkillEdits) return { reason: '卡面已有技能或专长记录，可直接手动分配剩余点数。' }

  const bases: Record<string, number> = Object.fromEntries(
    Object.entries(extraOccupationSkills).map(([key, skill]) => [key, skill.base]),
  )
  for (const field of skillFields) {
    const base = dynamicBases[field.key] ?? (field.defaultValue && Number(field.defaultValue))
    if (typeof base === 'number') bases[field.key] = base
  }
  if (occupation.allocation.includes('dodge') && derived.dodgeBase === undefined) {
    return { reason: '请先填写年龄调整后的敏捷，用于计算闪避基础值。' }
  }
  const totals = { ...bases, credit_rating: creditMinimum }
  const unspentOccupation = distribute(availableOccupation - creditMinimum, occupation.allocation, totals)
  const unspentInterest = distribute(availableInterest, interestSkills, totals)
  if (unspentOccupation || unspentInterest) return { reason: '推荐技能达到 99%，请按团规手动分配剩余点。' }
  const patch: SheetValues = { ...occupation.specialties, [presetInterestField]: String(availableInterest) }
  const extraSkills: string[] = []
  for (const [key, value] of Object.entries(totals)) {
    if (value <= bases[key]) continue
    const extra = extraOccupationSkills[key]
    if (extra) extraSkills.push(`${extra.label}${value}%`)
    else patch[key] = String(value)
  }
  if (extraSkills.length) patch.additional_skills = extraSkills.join('\n')
  return { patch, summary: `职业技能点 ${availableOccupation} · 信用评级 ${creditMinimum} · 个人兴趣点 ${availableInterest}` }
}

const attributeNames: Record<OccupationAttribute, string> = { app: '外貌', dex: '敏捷', pow: '意志', str: '力量' }

function occupationPreset(occupation: Occupation, attribute?: OccupationAttribute): CareerPreset {
  const formula = attribute ? `EDU × 2 + ${attribute.toUpperCase()} × 2` : 'EDU × 4'
  const variant = attribute && (occupation.attributes?.length ?? 0) > 1 ? attribute : undefined
  const qualifier = variant ? `${attributeNames[variant]}计点` : occupation.modernOnly ? '现代' : ''
  const points = (values: SheetValues): number | undefined => {
    const edu = score(values, 'edu')
    const secondary = attribute ? score(values, attribute) : undefined
    if (edu === undefined) return undefined
    if (!attribute) return edu * 4
    return secondary === undefined ? undefined : (edu + secondary) * 2
  }
  const guidance = `职业技能：${occupation.skills}。信用评级范围：${occupation.credit.join('–')}（从职业技能点中分配）。职业技能点：${formula}。`
  return {
    id: variant ? `${occupation.id}-${variant}` : occupation.id,
    label: qualifier ? `${occupation.label}（${qualifier}）` : occupation.label,
    creditRatingRange: occupation.credit,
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
      return `${occupation.modernOnly ? '仅适用于现代背景。' : ''}${guidance}${total === undefined ? '填写所需属性后可计算总额。' : `当前职业技能点总额：${total}。`}采用《守秘人规则书》第七版职业表。`
    },
  }
}

export const cocCharacterCreation: CharacterCreation = {
  careerLabel: '职业',
  presets: cocOccupations.flatMap(occupation => occupation.attributes
    ? occupation.attributes.map(attribute => occupationPreset(occupation, attribute))
    : [occupationPreset(occupation)]),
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
