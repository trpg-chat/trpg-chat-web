export const cocRollParametersField = 'roll_parameters'

const attributes = ['str', 'con', 'siz', 'dex', 'app', 'int', 'pow', 'edu'] as const
type Attribute = typeof attributes[number]
export const cocMaximumParameterAlternatives = 4
export const cocMaximumDiceTerms = 4
export const cocMaximumAttributeTerms = 4

export const cocParameterFields = {
  chance: { min: 0, max: 999, units: [''], modes: ['fixed', 'attribute', 'skill'] },
  damage: { min: -999, max: 999, units: [''], modes: ['fixed', 'dice'], multiple: true, damageBonus: true },
  range: { min: 0, max: 99999, units: ['', '接触', '码', '米', '英尺', '千米', '视距'], modes: ['fixed', 'attribute'], multiple: true },
  attacks: { min: 0, max: 999, units: ['', '每轮', '每2轮', '每3轮', '最多', '全自动'], modes: ['fixed'], multiple: true },
  capacity: { min: 0, max: 99999, units: ['', '一次性'], modes: ['fixed'], multiple: true },
  initial_ammo: { min: 0, max: 99999, units: [''], modes: ['fixed'] },
  malfunction: { min: 1, max: 100, units: [''], modes: ['fixed'] },
  impale: { min: 0, max: 1, units: [''], modes: ['fixed'] },
  slots: { min: 0, max: 999, units: [''], modes: ['fixed'] },
  value: { min: 0, max: 999, units: [''], modes: ['fixed'] },
  mp_cost: { min: 0, max: 999, units: ['', '点', '每轮', '每天', '每小时', '至少'], modes: ['fixed', 'dice', 'attribute'], multiple: true },
  san_cost: { min: 0, max: 999, units: ['', '点', '每轮', '每天', '每小时', '至少'], modes: ['fixed', 'dice', 'attribute'], multiple: true },
  other_cost: { min: 0, max: 999, units: ['', 'POW', 'HP', 'MP', 'SAN', '幸运'], modes: ['fixed', 'dice', 'attribute'], multiple: true },
  casting_time: { min: 0, max: 99999, units: ['', '即时', '轮', '秒', '分钟', '小时', '天', '周', '月', '年', '至少轮', '至少分钟', '至少小时', '至少天'],
    modes: ['fixed', 'dice', 'attribute'], multiple: true },
} satisfies Record<string, {
  min: number; max: number; units: string[]; modes: CocRollValue['mode'][]; multiple?: boolean; damageBonus?: boolean
}>

export type CocParameterField = keyof typeof cocParameterFields
type FieldOptions = { min: number; max: number; units: readonly string[]; modes: readonly CocRollValue['mode'][]; multiple?: boolean; damageBonus?: boolean }
export const cocParameterOptions = (field: CocParameterField): FieldOptions => cocParameterFields[field]
export const isCocParameterField = (field: string): field is CocParameterField => Object.hasOwn(cocParameterFields, field)

export interface CocAttributeTerm { attribute: Attribute; factor: number; divisor: number }
export type CocRollValue =
  | { mode: 'fixed'; value: number; unit?: string }
  | { mode: 'dice'; dice: { count: number; sides: number }[]; modifier: number; db?: 0.5 | 1; unit?: string }
  | { mode: 'attribute'; terms: CocAttributeTerm[]; unit?: string }
  | { mode: 'skill'; skill: string }
export type CocRollParameter = CocRollValue[]
type RollParameters = Partial<Record<CocParameterField, CocRollParameter>>

const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
const map = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)

export function validCocRollParameter(field: CocParameterField, input: unknown): input is CocRollParameter {
  const options = cocParameterOptions(field)
  return Array.isArray(input) && input.length > 0 && input.length <= (options.multiple ? cocMaximumParameterAlternatives : 1) &&
    input.every(value => {
      if (!map(value) || !options.modes.some(mode => mode === value.mode) ||
          (value.unit !== undefined && !options.units.some(unit => unit === value.unit))) return false
      switch (value.mode) {
        case 'fixed': return integer(value.value, options.min, options.max)
        case 'attribute': return Array.isArray(value.terms) && value.terms.length > 0 && value.terms.length <= cocMaximumAttributeTerms
          && value.terms.every(term => map(term) && attributes.some(attribute => attribute === term.attribute)
            && integer(term.factor, 1, 99) && integer(term.divisor, 1, 99))
        case 'skill': return typeof value.skill === 'string' && /^[a-z_][^\x00-\x1f\x7f]{0,159}$/.test(value.skill)
        case 'dice': return Array.isArray(value.dice) && value.dice.length <= cocMaximumDiceTerms &&
          value.dice.every(term => map(term) && integer(term.count, 1, 100) && integer(term.sides, 2, 1000)) &&
          integer(value.modifier, options.min, options.max) &&
          (value.db === undefined || (options.damageBonus && (value.db === 0.5 || value.db === 1))) &&
          (value.dice.length > 0 || value.db !== undefined)
        default: return false
      }
    })
}

export function readCocRollParameters(raw?: string): RollParameters {
  if (!raw) return {}
  try {
    const data: unknown = JSON.parse(raw)
    if (!map(data) || data.version !== 1 || !map(data.fields)) return {}
    return Object.fromEntries(Object.entries(data.fields).filter(([key, parameter]) =>
      isCocParameterField(key) && validCocRollParameter(key, parameter)))
  } catch { return {} }
}

export function encodeCocRollParameters(fields: RollParameters): string {
  return Object.keys(fields).length > 0 ? JSON.stringify({ version: 1, fields }) : ''
}

export function cocRecordParameter(data: Record<string, string>, field: CocParameterField): CocRollParameter | undefined {
  return readCocRollParameters(data[cocRollParametersField])[field] ?? parseLegacyCocParameter(field, data[field])
}

export function updateCocRecordParameter<T extends Record<string, string>>(data: T, field: CocParameterField,
  parameter: CocRollParameter | undefined, context: CocRollContext): T {
  const fields = readCocRollParameters(data[cocRollParametersField])
  const next: Record<string, string> = { ...data }
  if (parameter) {
    fields[field] = parameter
    next[field] = describeCocRollParameter(field, parameter, context)
  } else {
    delete fields[field]
    if (field === 'chance') next[field] = ''
    else delete next[field]
  }
  const encoded = encodeCocRollParameters(fields)
  if (encoded) next[cocRollParametersField] = encoded
  else delete next[cocRollParametersField]
  return next as T
}

const markerUnits: Record<string, number> = { 接触: 0, 视距: 0, 即时: 0, 全自动: 0, 一次性: 1 }

/** Parse the unambiguous number and dice forms used by existing cards and catalogs. */
export function parseLegacyCocParameter(field: CocParameterField, raw?: string): CocRollParameter | undefined {
  if (!raw?.trim()) return
  const source = raw.normalize('NFKC').trim().replace(/\s+/g, '')
  if (field === 'impale' && /^(是|否)(?:\([^()]+\))?$/.test(source))
    return [{ mode: 'fixed', value: source.startsWith('是') ? 1 : 0 }]
  const options = cocParameterOptions(field)
  let legacy = source.replace(/伤害加值/g, 'DB').replace(/每(\d+)轮(\d+)次/g, '$2每$1轮')
    .replace(/1\/2DB/ig, '0.5DB').replace(/(STR|CON|SIZ|DEX|APP|INT|POW|EDU)\//ig, '$1÷')
  if (field === 'chance') legacy = legacy.replace(/%$/, '')
  if (field === 'attacks') legacy = legacy.replace(/^(\d+)\(最多(\d+)\)/, '$1/$2最多')
  const inheritedUnit = [...options.units].sort((a, b) => b.length - a.length)
    .find(unit => unit && !(unit in markerUnits) && legacy.endsWith(unit))
  const variants = legacy.split(/\/|或/)
  const result: CocRollValue[] = []
  for (const variant of variants) {
    if (Object.hasOwn(markerUnits, variant) && options.units.includes(variant)) {
      result.push({ mode: 'fixed', value: markerUnits[variant], unit: variant })
      continue
    }
    const suffix = [...options.units].sort((a, b) => b.length - a.length).find(unit => unit && variant.endsWith(unit))
    let text = suffix ? variant.slice(0, -suffix.length) : variant
    let selectedUnit = suffix || (field === 'range' || field === 'casting_time' || field === 'other_cost' ? inheritedUnit : undefined)
    if (text.endsWith('+') && ['mp_cost', 'san_cost', 'casting_time'].includes(field)) {
      text = text.slice(0, -1)
      selectedUnit = field === 'casting_time' && suffix ? `至少${suffix}` : '至少'
    }
    const unit = selectedUnit ? { unit: selectedUnit } : {}
    if (/^[+-]?\d+$/.test(text)) {
      result.push({ mode: 'fixed', value: Number(text), ...unit })
      continue
    }
    const formulas = text.split('+').map(term => /^(str|con|siz|dex|app|int|pow|edu)(?:[×*](\d+))?(?:[÷/](\d+))?$/i.exec(term))
    if (formulas.every(formula => formula !== null)) {
      const terms = formulas.map(formula => ({ attribute: formula[1].toLowerCase() as Attribute,
        factor: Number(formula[2] ?? 1), divisor: Number(formula[3] ?? 1) }))
      result.push({ mode: 'attribute', terms, ...unit })
      continue
    }
    const normalized = text.replace(/½|1\/2|半/g, '0.5')
    const terms = normalized.match(/[+-]?[^+-]+/g)
    if (!terms || terms.join('') !== normalized || !terms.some(term => /D/i.test(term))) return
    const dice: { count: number; sides: number }[] = []
    let modifier = 0
    let db: 0.5 | 1 | undefined
    for (const term of terms) {
      const die = /^\+?(\d*)d(\d+)$/i.exec(term)
      if (die) dice.push({ count: Number(die[1] || 1), sides: Number(die[2]) })
      else if (/^[+-]?\d+$/.test(term)) modifier += Number(term)
      else if (/^\+?(0\.5)?DB$/i.test(term) && db === undefined) db = term.includes('0.5') ? 0.5 : 1
      else return
    }
    result.push({ mode: 'dice', dice, modifier, ...(db ? { db } : {}), ...unit })
  }
  return validCocRollParameter(field, result) ? result : undefined
}

export type CocRollContext = {
  attribute?: (key: string) => number | undefined
  skill?: (key: string) => number | undefined
  skillLabel?: (key: string) => string | undefined
}

/** Produces deterministic inputs for a subsequent dice action without evaluating free text. */
export function resolveCocRollValue(value: CocRollValue, context: CocRollContext): number | undefined {
  if (value.mode === 'fixed') return value.value
  if (value.mode === 'skill') return context.skill?.(value.skill)
  if (value.mode === 'attribute') {
    let total = 0
    for (const term of value.terms) {
      const base = context.attribute?.(term.attribute)
      if (base === undefined) return undefined
      total += base * term.factor / term.divisor
    }
    return Math.floor(total)
  }
  return undefined
}

export function resolveCocCheck(parameter: CocRollParameter | undefined, context: CocRollContext) {
  if (parameter?.length !== 1) return undefined
  const target = resolveCocRollValue(parameter[0], context)
  return integer(target, 0, 999)
    ? { regular: target, hard: Math.floor(target / 2), extreme: Math.floor(target / 5) }
    : undefined
}

export function describeCocRollParameter(field: CocParameterField, parameter: CocRollParameter, context: CocRollContext = {}) {
  return parameter.map(value => {
    if (value.mode === 'skill') return context.skillLabel?.(value.skill) ?? `关联技能（${value.skill}）`
    if (value.mode === 'fixed' && field === 'impale') return value.value ? '是' : '否'
    const unit = value.unit
    if (value.mode === 'fixed' && unit && Object.hasOwn(markerUnits, unit)) return unit
    const text = value.mode === 'fixed' ? String(value.value) : value.mode === 'attribute'
      ? value.terms.map(term => term.attribute.toUpperCase() + (term.factor === 1 ? '' : ` × ${term.factor}`) +
          (term.divisor === 1 ? '' : ` ÷ ${term.divisor}`)).join(' + ')
      : value.dice.map(die => `${die.count}D${die.sides}`).join('+') +
        (value.modifier || (!value.dice.length && !value.db) ? (value.modifier > 0 && value.dice.length ? '+' : '') + value.modifier : '') +
        (value.db ? (value.dice.length || value.modifier ? '+' : '') + (value.db === 0.5 ? '半 DB' : 'DB') : '')
    if (unit?.startsWith('至少')) return `至少 ${text}${unit.slice(2)}`
    if (unit === '最多') return `最多 ${text}`
    if (unit?.startsWith('每')) return `${unit} ${text}${field === 'attacks' ? ' 次' : ''}`
    return unit ? `${text} ${unit}` : text
  }).join(' / ')
}
