import type { SheetValues } from './characterSheetTypes'
import { cocCardNumber } from './cocCharacterSheet'

export interface CocOccupationTemplate {
  id: string
  sourceRow: number
  name: string
  credit: [number, number]
  terms: string
  formula: string
  skills: string
  description: string
  variant?: string
  /** Original workbook marks; specialty strings and choice symbols are significant. */
  marks: Record<string, string>
  /** Counts for ☆, ⊙, ☯, ※, then arbitrary additional skills. */
  groups: number[]
}

export const cocOccupationFormulaField = 'coc_occupation_formula'
export const cocOccupationAttributeField = 'coc_occupation_attribute'
export const cocOccupationFormulaAttributes = [
  { key: 'str', label: '力量' }, { key: 'con', label: '体质' }, { key: 'siz', label: '体型' },
  { key: 'dex', label: '敏捷' }, { key: 'app', label: '外貌' }, { key: 'int', label: '智力' },
  { key: 'pow', label: '意志' }, { key: 'edu', label: '教育' }, { key: 'luck_initial', label: '幸运' },
] as const

export interface CocOccupationFormulaTerm { attribute: string; multiplier: number | '' }

export function readCocOccupationFormula(value?: string): CocOccupationFormulaTerm[] {
  if (!value) return []
  try {
    const result: unknown = JSON.parse(value)
    if (!Array.isArray(result)) return []
    return result.map(term => term && typeof term === 'object'
      ? { attribute: typeof term.attribute === 'string' ? term.attribute : '', multiplier: typeof term.multiplier === 'number' && Number.isFinite(term.multiplier) ? term.multiplier : '' }
      : { attribute: '', multiplier: '' })
  } catch { return [] }
}

/** Recipe validity only; missing character readings are a separate condition. */
export function hasIncompleteCocOccupationFormula(values: SheetValues): boolean {
  if (values[cocOccupationFormulaField] === undefined) return false
  const terms = readCocOccupationFormula(values[cocOccupationFormulaField])
  return !terms.length || terms.some(term =>
    !cocOccupationFormulaAttributes.some(attribute => attribute.key === term.attribute)
    || !Number.isSafeInteger(term.multiplier) || Number(term.multiplier) < 0)
}

export function customCocOccupationPoints(values: SheetValues): number | undefined {
  if (values[cocOccupationFormulaField] === undefined) {
    const legacy = values.occupation_points?.trim()
    const amount = Number(legacy)
    return legacy && Number.isSafeInteger(amount) && amount >= 0 ? amount : undefined
  }
  if (hasIncompleteCocOccupationFormula(values)) return undefined
  let total = 0
  for (const term of readCocOccupationFormula(values[cocOccupationFormulaField])) {
    const reading = cocCardNumber(values[term.attribute], 0, 999)
    if (reading === undefined) return undefined
    total += reading * Number(term.multiplier)
  }
  return Number.isSafeInteger(total) ? total : undefined
}

// Resolve saved references from the previous Keeper Rulebook selection without
// changing its stored ID, or confusing identically named gaslight occupations.
const legacyRows: Record<string, number> = {
  antiquarian: 11, artist: 15, athlete: 17, author: 18, clergy: 25,
  criminal: 35, dilettante: 44, doctor: 46, drifter: 47, engineer: 53,
  entertainer: 54, farmer: 56, hacker: 27, journalist: 67, lawyer: 74,
  librarian: 75, 'military-officer': 77, missionary: 78, musician: 81,
  parapsychologist: 85, pilot: 89, 'police-detective': 91, 'police-officer': 92,
  'private-investigator': 93, professor: 94, soldier: 106, 'tribe-member': 110, zealot: 116,
}

export function findCocOccupation(id: string | undefined, library: readonly CocOccupationTemplate[] = []): CocOccupationTemplate | undefined {
  if (!id) return undefined
  const exact = library.find(occupation => occupation.id === id)
  if (exact) return exact
  const legacy = id.replace(/-(?:app|dex|pow|str)$/, '')
  return library.find(occupation => occupation.sourceRow === legacyRows[legacy])
}

function normalizeOccupationSearch(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase().replace(/×/g, '*').replace(/·/g, ' ')
}

export function searchCocOccupations(library: readonly CocOccupationTemplate[], query: string): readonly CocOccupationTemplate[] {
  const normalized = normalizeOccupationSearch(query).trim()
  if (!normalized) return library

  const compact = normalized.replace(/\s+/g, '')
  const terms = normalized.replace(/\s*([*+(),])\s*/g, '$1').split(/\s+/)
  return library.filter(({ name, variant, terms: formulaLabel, formula, skills, marks }) => {
    const skillLabels = Object.entries(marks ?? {}).filter(([, mark]) => mark.trim()).map(([label, mark]) => `${label} ${mark}`)
    const searchable = normalizeOccupationSearch(`${name} ${variant ?? ''} ${formulaLabel} ${formula} ${skills ?? ''} ${skillLabels.join(' ')}`).replace(/\s+/g, '')
    return searchable.includes(compact) || terms.every(term => searchable.includes(term))
  })
}

// The source workbook uses exactly these twelve formulas. Parse only this
// grammar, never JavaScript/Excel evaluation, so imported text cannot run code.
const formulas = new Set([
  'EDU*4', 'EDU*2+DEX*2', 'EDU*2+APP*2', 'EDU*2+STR*2',
  'EDU*2+MAX(STR*2,DEX*2)', 'EDU*2+MAX(APP*2,POW*2)',
  'EDU*2+MAX(DEX*2,POW*2)', 'EDU*2+MAX(DEX*2,APP*2)',
  'EDU*2+MAX(DEX*2,APP*2,STR*2)', 'EDU*2+MAX(POW*2,DEX*2)',
  'EDU*2+MAX(EDU*2,APP*2)', 'EDU*2+MAX(APP*2,DEX*2)',
])

function formulaAttributes(formula: string) {
  return [...formula.slice(6).matchAll(/(EDU|STR|DEX|APP|POW)\*2/g)].map(match => match[1].toLowerCase())
}

export function cocOccupationAttributeChoices(occupation: Pick<CocOccupationTemplate, 'formula'>) {
  return formulas.has(occupation.formula) && occupation.formula.includes('MAX(') ? formulaAttributes(occupation.formula) : []
}

export function cocOccupationExpression(occupation: Pick<CocOccupationTemplate, 'formula'>, values: SheetValues) {
  const choice = values[cocOccupationAttributeField]
  const formula = cocOccupationAttributeChoices(occupation).includes(choice)
    ? `EDU*2+${choice.toUpperCase()}*2` : occupation.formula
  return formula.replace(/EDU|STR|CON|SIZ|DEX|APP|INT|POW/g, key => {
    const attribute = cocOccupationFormulaAttributes.find(item => item.key === key.toLowerCase())
    return `${attribute?.label ?? key} ${values[key.toLowerCase()]?.trim() || '—'}`
  }).replace(/MAX\(/g, '取最大值（').replace(/\)/g, '）').replace(/\*/g, ' × ').replace(/\+/g, ' ＋ ').replace(/,/g, '，')
}

export function calculateCocOccupationPoints(occupation: Pick<CocOccupationTemplate, 'formula'>, values: SheetValues): number | undefined {
  if (!formulas.has(occupation.formula)) return undefined
  const edu = cocCardNumber(values.edu, 1, 999)
  if (edu === undefined) return undefined
  if (occupation.formula === 'EDU*4') return edu * 4
  const selected = values[cocOccupationAttributeField]
  const keys = selected && cocOccupationAttributeChoices(occupation).includes(selected) ? [selected] : formulaAttributes(occupation.formula)
  const scores = keys.map(key => cocCardNumber(values[key], 1, 999))
  // Automatic highest-value selection needs all operands. Explicit selection only needs that score.
  if (!scores.length || scores.some(value => value === undefined)) return undefined
  return edu * 2 + Math.max(...scores as number[]) * 2
}

const choiceSymbols = ['☆', '⊙', '☯', '※'] as const
const choicePattern = /[☆⊙☯※]/

function normalizeLabel(label: string): string {
  const normalized = label.trim().replace(/\s*Ω$/, '').replace(/:/g, '：').replace(/：$/, '')
  return ({ 魅惑: '取悦', 侦查: '侦察', 图书馆: '图书馆使用', 格斗: '格斗：斗殴', 射击: '射击：手枪' } as Record<string, string>)[normalized] ?? normalized
}

export function cocOccupationLabelsMatch(first: string, second: string): boolean {
  return normalizeLabel(first) === normalizeLabel(second)
}

function matchingEntry(occupation: CocOccupationTemplate, label: string): [string, string] | undefined {
  const normalized = normalizeLabel(label)
  return Object.entries(occupation.marks).find(([name]) => normalizeLabel(name) === normalized)
}

/** Raw specialty hints such as 摄影、生物、拉丁, without changing source meaning. */
export function getCocOccupationSpecialtyHint(occupation: CocOccupationTemplate, label: string): string | undefined {
  const mark = matchingEntry(occupation, label)?.[1]
  const hint = mark?.replace(/[★☆⊙☯※]/g, '').trim()
  return hint || undefined
}

/**
 * Eligibility of the workbook row. Numbered branches remain separate sheet rows;
 * ★ means that category is eligible, not that every branch is a required skill.
 * Textual specialty restrictions remain available through SpecialtyHint and the
 * source `skills` recipe; do not infer three required languages from three ★s.
 */
export function getCocOccupationSkillStatus(occupation: CocOccupationTemplate, label: string): 'fixed' | 'choice' | 'other' {
  const normalized = normalizeLabel(label)
  if (normalized === '信用评级') return 'fixed'
  if (normalized === '克苏鲁神话') return 'other'
  const mark = matchingEntry(occupation, label)?.[1]
  if (!mark) return 'other'
  return choicePattern.test(mark) ? 'choice' : 'fixed'
}

export interface CocOccupationChoiceGroup {
  id: string
  label: string
  count: number
  mark: string
  /** Empty for arbitrary choices: UI supplies its full skill catalog. */
  candidateLabels: string[]
}

/** Exact matrix groups, preserving specialty restrictions alongside row labels. */
export function getCocOccupationChoiceGroups(occupation: CocOccupationTemplate): CocOccupationChoiceGroup[] {
  const labels = ['任选本职技能', '第二组任选技能', '任选社交技能', '任选职业专长', '任选其他技能']
  return occupation.groups.flatMap((count, index) => {
    if (count <= 0) return []
    const mark = choiceSymbols[index] ?? ''
    return [{
      id: `group-${index}`, label: labels[index], count, mark,
      candidateLabels: mark ? Object.entries(occupation.marks).filter(([, value]) => value.includes(mark)).map(([label]) => label) : [],
    }]
  })
}
