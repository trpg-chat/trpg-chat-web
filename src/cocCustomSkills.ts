export const customSkillsField = 'coc_custom_skills'
export const presetInterestField = 'coc_preset_interest'
export const customSkillLimit = 20

export interface CocCustomSkill {
  id: string
  name: string
  base: number
  occupation: number
  interest: number
  career: boolean
}

export function readCocCustomSkills(value?: string): CocCustomSkill[] {
  if (!value) return []
  try {
    const skills: unknown = JSON.parse(value)
    return Array.isArray(skills) ? skills : []
  } catch {
    return []
  }
}

export function cocSkillTotal(skill: CocCustomSkill) {
  return skill.base + skill.occupation + skill.interest
}
