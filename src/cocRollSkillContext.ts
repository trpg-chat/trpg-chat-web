import type { SheetValues } from './characterSheetTypes'
import { cocCardNumber } from './cocCharacterSheet'
import { cocSkillTotal, customSkillsField, readCocCustomSkills } from './cocCustomSkills'
import { cocSkillRows, proficiencyId, rifleName } from './cocSkillPoints'
import { cocSpecialtyOptions, specialtyRule } from './cocSpecialties'
import type { CocRollContext, CocRollParameter } from './cocRollParameters'

const weaponSkillNames = new Map<string, string>([
  ['格斗斗殴', 'fighting_brawl'], ['斗殴', 'fighting_brawl'],
  ['射击手枪', 'firearms_handgun'], ['手枪', 'firearms_handgun'],
  ['射击步枪霰弹枪', 'firearms_rifle_shotgun'], ['射击步枪', 'firearms_rifle_shotgun'],
  ['射击霰弹枪', 'firearms_rifle_shotgun'], ['步枪霰弹枪', 'firearms_rifle_shotgun'],
  ['投掷', 'throw'],
])
const comparable = (name: string) => name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

export function cocRollSkillContext(values: SheetValues = {}) {
  const skills = new Map<string, { label: string; value?: number }>()
  for (const row of cocSkillRows) {
    if (row.specialty && row.key !== 'language_own') {
      const specialty = values[row.specialty]?.trim()
      const id = specialty && proficiencyId(row.key, specialty)
      if (!id) continue
      const key = id === proficiencyId('firearms_rifle_shotgun', rifleName) ? 'firearms_rifle_shotgun' : id
      const label = `${row.label.replace(/^其他/, '')}（${specialty}）`
      const value = cocCardNumber(values[row.key], 0, 999)
      const existing = skills.get(key)
      if (value !== undefined || !existing) skills.set(key, { label: existing?.label ?? label, value })
      continue
    }
    const score = cocCardNumber(values[row.key], 0, 999)
    const existing = skills.get(row.key)
    skills.set(row.key, { label: row.label, value: values[row.key]?.trim() ? score : existing?.value ?? row.base })
  }
  for (const [group, label] of [['fighting_other', '格斗'], ['firearms_other', '射击']] as const) {
    for (const specialty of cocSpecialtyOptions(group)) {
      const key = proficiencyId(group, specialty)
      if (key && !skills.has(key)) skills.set(key, { label: `${label}（${specialty}）`, value: specialtyRule(group, specialty)?.base })
    }
  }
  for (const skill of readCocCustomSkills(values[customSkillsField])) {
    if (typeof skill?.name !== 'string' || typeof skill.id !== 'string') continue
    const value = cocSkillTotal(skill)
    skills.set(`custom:${skill.id}`, { label: skill.name, value: Number.isSafeInteger(value) ? value : undefined })
  }
  const context: CocRollContext = {
    attribute: key => cocCardNumber(values[key], 1, 999),
    skill: key => skills.get(key)?.value,
    skillLabel: key => skills.get(key)?.label,
  }
  return { options: Array.from(skills, ([key, skill]) => ({ key, label: skill.label })), context }
}

export function inferCocWeaponChance(skill: string | undefined, options: ReturnType<typeof cocRollSkillContext>['options']): CocRollParameter | undefined {
  if (!skill?.trim()) return
  const text = comparable(skill)
  const canonical = weaponSkillNames.get(text) ?? options.find(option => comparable(option.label) === text)?.key
  return canonical ? [{ mode: 'skill', skill: canonical }] : undefined
}
