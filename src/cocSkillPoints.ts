import type { SheetValues } from './characterSheetTypes'
import { cocCardNumber } from './cocCharacterSheet'
import { getCocOccupationChoiceGroups, getCocOccupationSpecialtyHint, type CocOccupationTemplate } from './cocOccupationLibrary'
import { matchesSpecialtyHint, specialtyGroup, specialtyIdentity, specialtyRule } from './cocSpecialties'

export interface CocSkillRow {
  key: string
  label: string
  workbookLabel: string
  base?: number
  specialty?: string
  legacy?: boolean
}

const row = (key: string, label: string, base?: number, workbookLabel = label, specialty = false): CocSkillRow => ({
  key, label, workbookLabel, ...(base === undefined ? {} : { base }), ...(specialty ? { specialty: `${key}_specialty` } : {}),
})

/** Every named skill slot on CY23.3Plus 人物卡, with stable existing check keys. */
export const cocSkillRows: readonly CocSkillRow[] = [
  row('accounting', '会计', 5), row('anthropology', '人类学', 1), row('appraise', '估价', 5), row('archaeology', '考古学', 1),
  row('art_craft', '技艺', 5, '技艺①', true), row('art_craft_two', '技艺', 5, '技艺②', true), row('art_craft_three', '技艺', 5, '技艺③', true),
  row('charm', '取悦', 15), row('climb', '攀爬', 20), row('computer_use', '计算机使用（现代）', 5, '计算机使用 Ω'),
  row('credit_rating', '信用评级', 0), row('cthulhu_mythos', '克苏鲁神话', 0), row('disguise', '乔装', 5),
  row('dodge', '闪避'), row('drive_auto', '汽车驾驶', 20), row('electrical_repair', '电气维修', 10), row('electronics', '电子学（现代）', 1, '电子学 Ω'),
  row('fast_talk', '话术', 5), row('fighting_brawl', '格斗：斗殴', 25, '格斗：'),
  row('fighting_other', '其他格斗', 0, '格斗①', true), row('fighting_other_two', '其他格斗', 0, '格斗②', true), row('fighting_other_three', '其他格斗', 0, '格斗③', true),
  row('firearms_handgun', '射击：手枪', 20, '射击：'), row('firearms_other', '其他射击', 0, '射击①', true),
  row('firearms_other_two', '其他射击', 0, '射击②', true), row('firearms_other_three', '其他射击', 0, '射击③', true),
  row('first_aid', '急救', 30), row('history', '历史', 5), row('intimidate', '恐吓', 15), row('jump', '跳跃', 20),
  row('language_other', '外语', 1, '外语①', true), row('language_other_two', '外语', 1, '外语②', true), row('language_other_three', '外语', 1, '外语③', true),
  { ...row('language_own', '母语'), specialty: 'language_own_name' }, row('law', '法律', 5), row('library_use', '图书馆使用', 20), row('listen', '聆听', 20), row('locksmith', '锁匠', 1),
  row('mechanical_repair', '机械维修', 10), row('medicine', '医学', 1), row('natural_world', '博物学', 10), row('navigate', '导航', 10),
  row('occult', '神秘学', 5), row('operate_heavy_machinery', '操作重型机械', 1), row('persuade', '说服', 10),
  row('pilot', '驾驶', 1, '驾驶：', true), row('psychoanalysis', '精神分析', 1), row('psychology', '心理学', 10), row('ride', '骑术', 5),
  row('science', '科学', 1, '科学①', true), row('science_two', '科学', 1, '科学②', true), row('science_three', '科学', 1, '科学③', true),
  row('sleight_of_hand', '妙手', 10), row('spot_hidden', '侦查', 25), row('stealth', '潜行', 20), row('survival', '生存', 10, '生存：', true),
  row('swim', '游泳', 20), row('throw', '投掷', 20), row('track', '追踪', 10), row('animal_handling', '动物驯养', 5), row('diving', '潜水', 1),
  row('demolitions', '爆破', 1), row('lip_reading', '读唇', 1), row('hypnosis', '催眠', 1), row('artillery', '炮术', 1), row('lore', '学识', 1, '学识：', true),
  { ...row('firearms_rifle_shotgun', '射击：步枪 / 霰弹枪', 25), legacy: true },
]

export const cocSkillPartsField = 'coc_skill_parts'
export const cocSkillBasesField = 'coc_skill_bases'
export const cocSkillPointLimit = 999

export function getCocSkillTotalLimit(key: string) {
  return key === 'cthulhu_mythos' ? 99 : cocSkillPointLimit
}

const interestField = 'coc_interest_allocations'
const skillKeys = new Set(cocSkillRows.map(skill => skill.key))
export interface CocSkillPoints {
  /** Occupation points, then earned growth. */
  parts: Record<string, [number, number]>
  /** Explicit base overrides; absent keys follow the workbook default. */
  bases: Record<string, number>
  interest: Record<string, number>
}

function nonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= cocSkillPointLimit
}
function entered(value?: string): number | undefined {
  return cocCardNumber(value, 0, cocSkillPointLimit)
}
function object(value?: string): Record<string, unknown> {
  if (!value) return {}
  try {
    const result: unknown = JSON.parse(value)
    return result && typeof result === 'object' && !Array.isArray(result) ? result as Record<string, unknown> : {}
  } catch { return {} }
}
function numbers(value?: string): Record<string, number> {
  return Object.fromEntries(Object.entries(object(value)).filter(([key, number]) => skillKeys.has(key) && nonnegative(number))) as Record<string, number>
}

export const careerChoicesField = 'coc_career_choices'

export function readCocCareerChoices(values: SheetValues): Record<string, string[]> {
  return Object.fromEntries(Object.entries(object(values[careerChoicesField])).filter(([, keys]) =>
    Array.isArray(keys) && keys.every(key => typeof key === 'string'))) as Record<string, string[]>
}

export function readRecordedCocSkillParts(value?: string): Record<string, [number, number]> {
  const parts: Record<string, [number, number]> = {}
  for (const [key, entry] of Object.entries(object(value))) {
    if (skillKeys.has(key) && Array.isArray(entry) && entry.length === 2 && entry.every(nonnegative)) parts[key] = [entry[0], entry[1]]
  }
  return parts
}

export function getCocSkillBase(skill: CocSkillRow, values: SheetValues): number {
  if (skill.key === 'dodge') return Math.floor((entered(values.dex) ?? 0) / 2)
  if (skill.key === 'language_own') return entered(values.edu) ?? 0
  if (skill.specialty) return specialtyRule(skill.key, values[skill.specialty] ?? '')?.base ?? skill.base ?? 0
  return skill.base ?? 0
}

export function eraAllowsSkill(key: string, era = '') {
  return (key !== 'computer_use' && key !== 'electronics') ||
    !/(?:19[0-2]\d|18\d{2}|古典|经典|經典|煤[气氣][灯燈]|gaslight|victorian|维多利亚|維多利亞|classic)/i.test(era.normalize('NFKC'))
}

export function hasSkillInvestment(key: string, points: CocSkillPoints) {
  return Boolean(points.parts[key]?.some(Boolean) || points.interest[key] || points.bases[key] !== undefined)
}

/** Preserve saved totals without inventing historical point allocations. */
export function readCocSkillPoints(values: SheetValues, savedData?: SheetValues): CocSkillPoints {
  const source = savedData ?? values
  const bases = numbers(source[cocSkillBasesField])
  const interest = numbers(source[interestField])
  delete interest.cthulhu_mythos
  const storedParts = readRecordedCocSkillParts(source[cocSkillPartsField])
  const parts: Record<string, [number, number]> = {}
  for (const skill of cocSkillRows) {
    parts[skill.key] = storedParts[skill.key] ?? [0, 0]
  }
  for (const skill of cocSkillRows) {
    const key = skill.key
    const total = entered(source[key])
    // A separate savedData argument ensures form-prefilled defaults are not treated as legacy history.
    if (total === undefined) continue
    const personal = interest[key] ?? 0
    const base = bases[key] ?? getCocSkillBase(skill, source)
    const oldBase = skill.base
    if (total < (bases[key] ?? 0) + parts[key][0] + personal) continue
    if (bases[key] === undefined && oldBase !== undefined && oldBase < base && (storedParts[key]?.some(Boolean) || personal)
      && total === oldBase + parts[key][0] + parts[key][1] + personal && total - oldBase + base <= cocSkillPointLimit) {
      // A matching old breakdown identifies the omitted rule base. A manual total alone does not.
      continue
    }
    if (storedParts[key]) {
      const [occupation, growth] = parts[key]
      if (base + occupation + growth + personal !== total && total >= occupation + personal) {
        // A campaign or older client may update the canonical total without knowing authoring metadata.
        const available = total - occupation - personal
        const reconciledBase = Math.min(base, available)
        if (reconciledBase !== base) bases[key] = reconciledBase
        parts[key] = [occupation, available - reconciledBase]
      }
      continue
    }
    if (total < base + personal) {
      // Valid historical cards can have a lower base than the new workbook defaults.
      bases[key] = Math.max(0, total - personal)
      parts[key] = [0, 0]
    } else {
      parts[key] = [0, total - base - personal]
    }
  }
  const state = { parts, bases, interest }
  const credit = parts.credit_rating[1]
  if (!storedParts.credit_rating && credit && /^\d{1,16}$/.test(source.occupation_points?.trim() ?? '')) {
    // Older cards put occupation points directly in credit. Each proficiency counts once.
    const budget = Number(source.occupation_points)
    if (Number.isSafeInteger(budget) && credit + cocAllocatedSkillPoints(source, state).occupation <= budget) {
      parts.credit_rating = [credit, 0]
    }
  }
  return state
}

export const rifleKey = 'firearms_rifle_shotgun'
export const rifleName = '步枪 / 霰弹枪'
const firearmSlots = cocSkillRows.filter(row => row.specialty && specialtyGroup(row.key) === 'firearms_other')

export function getCocSkillTotal(row: CocSkillRow, values: SheetValues, points: CocSkillPoints) {
  const key = row.key
  const base = points.bases[key] ?? getCocSkillBase(row, values)
  const [job, growth] = points.parts[key] ?? [0, 0]
  const interest = points.interest[key] ?? 0
  const saved = entered(values[key])
  if (saved !== undefined && saved < (points.bases[key] ?? 0) + job + interest) {
    // A manual campaign total can fall below already-spent points. Keep both until that allocation changes.
    const [oldJob, oldGrowth] = readRecordedCocSkillParts(values[cocSkillPartsField])[key] ?? [0, 0]
    if (oldJob === job && oldGrowth === growth && (numbers(values[interestField])[key] ?? 0) === interest &&
      numbers(values[cocSkillBasesField])[key] === points.bases[key]) return saved
  }
  return base + job + growth + interest
}

const fixedSpecialties: Record<string, [string, string]> = {
  fighting_brawl: ['fighting_other', '斗殴'],
  firearms_handgun: ['firearms_other', '手枪'],
  [rifleKey]: ['firearms_other', rifleName],
}

export function proficiencyId(key: string, name: string) {
  const [group, label] = fixedSpecialties[key] ?? [specialtyGroup(key), name]
  return label.trim() ? group + ':' + specialtyIdentity(group, label) : undefined
}

export interface CocProficiency {
  keys: string[]
  source: string
  fixed?: string
}
export type CocProficiencies = Map<string, CocProficiency>

/** Each member points to the same record, including the stable display key for fixed skills. */
export function cocProficiencies(values: SheetValues, points: CocSkillPoints): CocProficiencies {
  const recorded = readRecordedCocSkillParts(values[cocSkillPartsField])
  const bases = numbers(values[cocSkillBasesField])
  const groups = new Map<string, CocProficiency & { rank: number; total: number }>()
  const byKey: CocProficiencies = new Map()
  for (const row of cocSkillRows) {
    const key = row.key
    if (!row.specialty && !fixedSpecialties[key]) continue
    if (key === rifleKey && entered(values[key]) === undefined && !hasSkillInvestment(key, points)) continue
    const id = proficiencyId(key, row.specialty ? values[row.specialty] ?? '' : '')
    if (!id) continue
    const total = getCocSkillTotal(row, values, points)
    const raw = entered(values[key])
    const allocated = points.parts[key]?.[0] > 0 || points.interest[key] > 0 || bases[key] !== undefined
      || Boolean(recorded[key]?.some(Boolean)) || (total !== raw && hasSkillInvestment(key, points))
    const valid = nonnegative(total) && !(values[key]?.trim() && raw === undefined)
    const score = valid ? total : -1
    const rank = !valid ? -1 : allocated ? 2 : total !== getCocSkillBase(row, values) ? 1 : 0
    const group = groups.get(id) ?? { keys: [] as string[], source: key, rank, total: score, fixed: undefined }
    group.keys.push(key)
    if (fixedSpecialties[key]) group.fixed = key
    if (rank > group.rank || rank === group.rank && (score > group.total || score === group.total && key === group.fixed)) {
      Object.assign(group, { source: key, rank, total: score })
    }
    groups.set(id, group)
    byKey.set(key, group)
  }
  return byKey
}

export function isCocRifleRow(row: CocSkillRow, values: SheetValues) {
  return row.key === rifleKey || Boolean(row.specialty && specialtyRule(row.key, values[row.specialty] ?? '')?.name === rifleName)
}

export function preferredCocRifleKey(values: SheetValues, points: CocSkillPoints) {
  const groups = cocProficiencies(values, points)
  const slot = firearmSlots.find(row => isCocRifleRow(row, values))
  return groups.get(rifleKey)?.source ?? (slot && groups.get(slot.key)?.source)
}

/** A historical fixed rifle may borrow an unused selector when it has no named slot. */
export function cocSkillSlots(values: SheetValues, points: CocSkillPoints, groups = cocProficiencies(values, points)) {
  const choices = Object.values(readCocCareerChoices(values)).flat()
  const fixedRifle = groups.get(rifleKey)
  const rifle = fixedRifle ?? groups.get(firearmSlots.find(row => isCocRifleRow(row, values))?.key ?? '')
  const unused = (row: CocSkillRow) => !values[row.specialty!]?.trim() && (!values[row.key] || entered(values[row.key]) === 0)
    && !hasSkillInvestment(row.key, points) && !choices.includes(row.key)
  const rifleSlot = rifle && (rifle.source !== rifleKey ? rifle.source : rifle.keys.find(key => key !== rifleKey) ?? firearmSlots.find(unused)?.key)
  return cocSkillRows.filter(row => !row.legacy && (row.specialty || fixedSpecialties[row.key])).map(row => {
    const group = groups.get(row.key)
    const isRifle = row.key === rifleSlot
    const shown = isRifle || row.key === (group?.fixed ?? group?.source)
    const source = isRifle ? rifle!.source : group && shown ? group.source : row.key
    return {
      key: row.key, source, rifle: isRifle,
      frozen: Boolean(group && !shown),
      locked: isRifle ? rifle!.keys.length > 1 : Boolean(group && group.keys.length > 1),
      keepRifle: Boolean(isRifle && rifle!.keys.length > 1),
    }
  })
}

export function cocFirearmSlots(values: SheetValues, points: CocSkillPoints) {
  return cocSkillSlots(values, points).filter(slot => specialtyGroup(slot.key) === 'firearms_other')
}

export function cocAllocatedSkillPoints(values: SheetValues, points: CocSkillPoints, groups = cocProficiencies(values, points)) {
  let occupation = 0, interest = 0
  for (const row of cocSkillRows) {
    const group = groups.get(row.key)
    if (group && group.source !== row.key) continue
    occupation += points.parts[row.key]?.[0] ?? 0
    interest += points.interest[row.key] ?? 0
  }
  return { occupation, interest }
}

export function cocSkillValidationError(values: SheetValues, points: CocSkillPoints, occupation?: CocOccupationTemplate, previous?: SheetValues) {
  const before = previous && readCocSkillPoints(previous)
  const choices = readCocCareerChoices(values)
  const groups = occupation && getCocOccupationChoiceGroups(occupation)
  const priorChoices = previous ? readCocCareerChoices(previous) : {}
  const historical = previous && before ? cocProficiencies(previous, before) : undefined
  const oldCopies = [...new Set(historical?.values())].filter(group => group.keys.length > 1)
  if (oldCopies.length) {
    const proposed = writeCocSkillPoints(values, points, false, historical)
    const saved = cocProficiencies(proposed, readCocSkillPoints(proposed))
    for (const old of oldCopies) {
      const group = saved.get(old.source)
      if (!group || group.source !== old.source || group.keys.length !== old.keys.length || old.keys.some(key => !group.keys.includes(key))) {
        return '本次修改会改变旧卡用于检定的专长记录，请保留原专长和有效记录'
      }
    }
  }
  const seen = new Map<string, { label: string; unchanged: boolean }>()
  for (const row of cocSkillRows) {
    const key = row.key
    const assigned = (state: CocSkillPoints) => [...(state.parts[key] ?? [0, 0]), state.interest[key] ?? 0, state.bases[key] ?? -1]
    const priorParts = before && assigned(before)
    const reduced = priorParts && assigned(points).every((value, index) => value <= priorParts[index])
    const selected = Object.keys(choices).filter(group => choices[group].includes(key))
    const selectionKept = selected.every(group => priorChoices[group]?.includes(key))
    if (!eraAllowsSkill(key, values.era) && (hasSkillInvestment(key, points) || selected.length) &&
      !(previous && !eraAllowsSkill(key, previous.era) && reduced && selectionKept)) {
      return `「${row.label}」不适用于当前时代，请移除该技能的分配和职业选项，或修改时代`
    }
    let group: string, name: string
    if (row.specialty) {
      group = specialtyGroup(key)
      name = values[row.specialty]?.trim() ?? ''
    } else if (key === rifleKey && (entered(values[key]) !== undefined || hasSkillInvestment(key, points))) {
      group = 'firearms_other'
      name = rifleName
    } else continue
    const sameName = !row.specialty || name === (previous?.[row.specialty]?.trim() ?? '')
    const unchanged = Boolean(previous && sameName && reduced && selectionKept && (row.specialty || entered(previous[key]) !== undefined))
    if (!name) {
      if ((hasSkillInvestment(key, points) || selected.length) && !unchanged) return `请填写「${row.workbookLabel}」的专长名称`
      continue
    }
    const id = proficiencyId(key, name)!
    const old = historical?.get(key)
    const wasDuplicate = Boolean(old && old.keys.length > 1)
    const activeCopy = wasDuplicate && old?.source === key && sameName
    if (wasDuplicate && !activeCopy && !unchanged) return '旧卡中重复专长的历史记录须保留原值'

    if (!activeCopy && !unchanged && ((group === 'fighting_other' && ['斗殴', '鬥毆', 'brawl', 'brawling'].includes(specialtyIdentity(group, name))) ||
      (group === 'firearms_other' && ['手枪', '手槍', 'handgun', 'pistol'].includes(specialtyIdentity(group, name))))) {
      return `「${name}」已有固定技能栏，请使用该栏分配点数`
    }
    const allowDuplicate = unchanged || activeCopy
    const prior = seen.get(id)
    if (prior && !(allowDuplicate && prior.unchanged)) return `「${prior.label}」与「${row.workbookLabel}」使用了相同的专长「${name}」`
    seen.set(id, { label: row.workbookLabel, unchanged: allowDuplicate })
    if (wasDuplicate && key !== old?.source) continue
    if (!occupation || !row.specialty || (!points.parts[key]?.[0] && !selected.length)) continue
    if (unchanged && previous?.coc_occupation_preset === values.coc_occupation_preset) continue
    const hint = getCocOccupationSpecialtyHint(occupation, row.workbookLabel)
    // Arbitrary additional career picks can choose an unrelated specialty.
    const unrestricted = groups?.some(group => !group.candidateLabels.length && selected.includes(group.id))
    if (!unrestricted && hint && !matchesSpecialtyHint(key, name, hint, occupation.marks['技艺③'] === '类')) {
      return `「${occupation.name}」的「${row.workbookLabel}」限于「${hint}」，请调整专长或职业点`
    }
  }
}

/** Write stable final totals for linked checks alongside compact authoring metadata. */
export function writeCocSkillPoints(values: SheetValues, state: CocSkillPoints, validate = true, groups = cocProficiencies(values, state)): SheetValues {
  const next = { ...values }
  const parts: Record<string, unknown> = {}
  const bases: Record<string, unknown> = {}
  const interest: Record<string, unknown> = {}
  const recorded = object(values[cocSkillPartsField])
  const originalBases = object(values[cocSkillBasesField])
  const originalInterest = object(values[interestField])
  for (const skill of cocSkillRows) {
    const key = skill.key
    const group = groups.get(key)
    if (group && key !== group.source) {
      if (Object.hasOwn(recorded, key)) parts[key] = recorded[key]
      if (Object.hasOwn(originalBases, key)) bases[key] = originalBases[key]
      if (Object.hasOwn(originalInterest, key)) interest[key] = originalInterest[key]
      continue
    }
    const [occupation, growth] = state.parts[key] ?? [0, 0]
    const base = state.bases[key] ?? getCocSkillBase(skill, values)
    const personal = state.interest[key] ?? 0
    if (!eraAllowsSkill(key, values.era) && !hasSkillInvestment(key, state)) {
      delete next[key]
      continue
    }
    if (validate && ![base, occupation, growth, personal].every(nonnegative)) throw new Error(`「${skill.label}」的技能点须为 0–${cocSkillPointLimit} 的整数`)
    if (validate && key === 'cthulhu_mythos' && personal) throw new Error(`「${skill.label}」不能分配兴趣点`)
    const total = getCocSkillTotal(skill, values, state)
    if (validate && total > cocSkillPointLimit) throw new Error(`「${skill.label}」的技能全值不能超过 ${cocSkillPointLimit}%`)
    // Keep a manual legacy proficiency distinguishable from recorded allocations on later reads.
    const manual = (skill.legacy || skill.specialty || group && group.keys.length > 1) && total === entered(values[key]) && !recorded[key]
      && !occupation && originalBases[key] === undefined && personal === (originalInterest[key] ?? 0)
    if (!manual && (occupation || growth)) parts[key] = [occupation, growth]
    if (!manual && state.bases[key] !== undefined) bases[key] = base
    if (personal) interest[key] = personal
    // Dormant optional slots and the legacy rifle row remain optional until used or already saved.
    if (skill.specialty && key !== 'language_own' && !values[skill.specialty]?.trim() && !values[key] && !occupation && !growth && !personal && state.bases[key] === undefined) continue
    if (skill.legacy && !values[key] && !occupation && !growth && !personal && state.bases[key] === undefined) continue
    if ((key === 'dodge' && !entered(values.dex) || key === 'language_own' && !entered(values.edu))
      && !values[key] && !occupation && !growth && !personal && state.bases[key] === undefined) continue
    next[key] = String(total)
  }
  for (const [key, entries] of [[cocSkillPartsField, parts], [cocSkillBasesField, bases], [interestField, interest]] as const) {
    const serialized = Object.keys(entries).length ? JSON.stringify(entries) : ''
    if (validate && serialized.length > 4000) throw new Error('技能点记录超出保存容量，请减少自定义记录')
    if (serialized) next[key] = serialized
    else delete next[key]
  }
  return next
}
