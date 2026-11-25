export const customSkillsField = 'coc_custom_skills'
export const presetInterestField = 'coc_preset_interest'
export const interestBudgetField = 'coc_interest_budget'
export const interestAllocationsField = 'coc_interest_allocations'
export const occupationPresetField = 'coc_occupation_preset'
export const customSkillLimit = 20

export interface CocCustomSkill {
  id: string
  name: string
  base: number
  occupation: number
  interest: number
  growth?: number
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
  return skill.base + skill.occupation + skill.interest + (skill.growth ?? 0)
}

export function readCocInterestAllocations(value?: string): Record<string, number> {
  if (!value) return {}
  try {
    const allocations: unknown = JSON.parse(value)
    if (!allocations || typeof allocations !== 'object' || Array.isArray(allocations)) return {}
    return Object.fromEntries(Object.entries(allocations).filter(([key, points]) =>
      /^[a-z][a-z_]*$/.test(key) && Number.isSafeInteger(points) && points > 0 && points <= 999))
  } catch {
    return {}
  }
}
