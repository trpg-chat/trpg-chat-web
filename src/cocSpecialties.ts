import rules from './cocSpecialtyRules.json'
import aliases from './cocSpecialtyAliases.json'
import hints from './cocOccupationSpecialtyHints.json'

const languages = ['汉语', '英语', '法语', '德语', '日语', '拉丁语', '希伯来语', '梵语']
export const specialtyGroup = (key: string) => key.replace(/_(two|three)$/, '')
const normalized = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
const catalog: Record<string, { name: string; base: number; aliases: string[] }[]> = rules
const hintNames: Record<string, Record<string, string[]>> = hints
const translations: Record<string, Record<string, string[]>> = aliases
const namesByGroup = new Map<string, Map<string, string>>()
for (const [group, entries] of Object.entries(translations)) {
  const names = new Map<string, string>()
  for (const [name, alternatives] of Object.entries(entries)) {
    for (const alias of [name, ...alternatives]) names.set(normalized(alias), name)
  }
  namesByGroup.set(group, names)
}

export function canonicalSpecialty(key: string, name: string) {
  const group = key === 'language_own' ? 'language_other' : specialtyGroup(key)
  return specialtyRule(key, name)?.name ?? namesByGroup.get(group)?.get(normalized(name)) ?? name.trim()
}

export function specialtyRule(key: string, name: string) {
  const reading = normalized(name)
  return catalog[specialtyGroup(key)]?.find(rule => [rule.name, ...rule.aliases].some(alias => normalized(alias) === reading))
}

export function specialtyIdentity(key: string, name: string) {
  return normalized(canonicalSpecialty(key, name))
}

// Suggestions for the workbook's free-text specialty slots. Skill totals are stored separately.
const specialties: Record<string, readonly string[]> = {
  art_craft: ['表演', '摄影', '绘画', '书法', '文学', '乐器', '歌唱', '舞蹈', '木工', '厨艺', '制图', '修复', '伪造'],
  fighting_other: rules.fighting_other.map(rule => rule.name),
  firearms_other: rules.firearms_other.map(rule => rule.name),
  language_own: languages,
  language_other: languages,
  pilot: ['飞行器', '船艇', '热气球'],
  science: ['数学', '生物学', '化学', '物理学', '天文学', '地质学', '动物学', '植物学', '药学', '工程学', ...rules.science.slice(1).map(rule => rule.name)],
  survival: ['林地', '山地', '海上', '沙漠', '极地'],
  lore: ['地方传说', '民间传说', '宗教传说'],
}

export function matchesSpecialtyHint(key: string, name: string, hint: string, performanceGroup = false) {
  if (!name.trim()) return false
  // These workbook marks denote open classes or replacements, not literal specialty names.
  if (['置换', '欧洲', '乐器'].includes(hint) || performanceGroup && ['表', '演', '类'].includes(hint)) return true
  const actual = specialtyIdentity(key, name)
  return [hint, ...hintNames[specialtyGroup(key)]?.[hint] ?? []].some(value => specialtyIdentity(key, value) === actual)
}

export function cocSpecialtyOptions(skillKey: string, occupationHint?: string): readonly string[] {
  const group = specialtyGroup(skillKey)
  const options = specialties[group] ?? []
  const preferred = occupationHint && (hintNames[group]?.[occupationHint]?.[0]
    ?? specialtyRule(skillKey, occupationHint)?.name ?? options.find(text => text === occupationHint))
  return preferred ? [preferred, ...options.filter(option => option !== preferred)] : options
}

export function matchesSpecialtySearch(key: string, value: string, query: string) {
  const group = key === 'language_own' ? 'language_other' : specialtyGroup(key)
  const name = canonicalSpecialty(key, value)
  const search = normalized(query)
  return [name, ...specialtyRule(key, name)?.aliases ?? [], ...translations[group]?.[name] ?? []]
    .some(alias => normalized(alias).includes(search))
}

export function searchCocSpecialties(key: string, query: string, hint?: string) {
  return cocSpecialtyOptions(key, hint).filter(name => matchesSpecialtySearch(key, name, query))
}
