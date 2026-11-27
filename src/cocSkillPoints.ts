import type { SheetValues } from './characterSheetTypes'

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
  row('charm', '取悦', 15), row('climb', '攀爬', 20), row('computer_use', '计算机使用', 5, '计算机使用 Ω'),
  row('credit_rating', '信用评级', 0), row('cthulhu_mythos', '克苏鲁神话', 0), row('disguise', '乔装', 5),
  row('dodge', '闪避'), row('drive_auto', '汽车驾驶', 20), row('electrical_repair', '电气维修', 10), row('electronics', '电子学', 1, '电子学 Ω'),
  row('fast_talk', '话术', 5), row('fighting_brawl', '格斗：斗殴', 25, '格斗：'),
  row('fighting_other', '其他格斗', 0, '格斗①', true), row('fighting_other_two', '其他格斗', 0, '格斗②', true), row('fighting_other_three', '其他格斗', 0, '格斗③', true),
  row('firearms_handgun', '射击：手枪', 20, '射击：'), row('firearms_other', '其他射击', 0, '射击①', true),
  row('firearms_other_two', '其他射击', 0, '射击②', true), row('firearms_other_three', '其他射击', 0, '射击③', true),
  row('first_aid', '急救', 30), row('history', '历史', 5), row('intimidate', '恐吓', 15), row('jump', '跳跃', 20),
  row('language_other', '外语', 1, '外语①', true), row('language_other_two', '外语', 1, '外语②', true), row('language_other_three', '外语', 1, '外语③', true),
  { ...row('language_own', '母语'), specialty: 'language_own_name' }, row('law', '法律', 5), row('library_use', '图书馆使用', 20), row('listen', '聆听', 20), row('locksmith', '锁匠', 1),
  row('mechanical_repair', '机械维修', 10), row('medicine', '医学', 1), row('natural_world', '博物学', 10), row('navigate', '导航', 10),
  row('occult', '神秘学', 5), row('operate_heavy_machinery', '操作重型机械', 1), row('persuade', '说服', 10),
  row('pilot', '驾驶：飞行器', 1, '驾驶：', true), row('psychoanalysis', '精神分析', 1), row('psychology', '心理学', 10), row('ride', '骑术', 5),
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
  if (!value?.trim()) return undefined
  const numeric = Number(value)
  return nonnegative(numeric) ? numeric : undefined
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
  // The workbook grants mathematics a 10% base instead of the generic science 1%.
  if (skill.key.startsWith('science') && skill.specialty && values[skill.specialty]?.trim() === '数学') return 10
  return skill.base ?? 0
}

/** Preserve saved totals without inventing historical point allocations. */
export function readCocSkillPoints(values: SheetValues, savedData?: SheetValues): CocSkillPoints {
  const source = savedData ?? values
  const bases = numbers(source[cocSkillBasesField])
  const interest = numbers(source[interestField])
  delete interest.credit_rating
  delete interest.cthulhu_mythos
  const storedParts = readRecordedCocSkillParts(source[cocSkillPartsField])
  const parts: Record<string, [number, number]> = {}
  for (const skill of cocSkillRows) {
    parts[skill.key] = storedParts[skill.key] ?? [0, 0]
  }
  const occupied = Object.values(parts).reduce((sum, [occupation]) => sum + occupation, 0)
  const budget = entered(source.occupation_points)
  for (const skill of cocSkillRows) {
    const key = skill.key
    const total = entered(source[key])
    // A separate savedData argument ensures form-prefilled defaults are not treated as legacy history.
    if (total === undefined) continue
    const personal = interest[key] ?? 0
    const base = bases[key] ?? getCocSkillBase(skill, source)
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
      const unclassified = total - base - personal
      // Only credit is intrinsically occupational; old skill totals otherwise remain unclassified growth.
      const creditIsSafe = key === 'credit_rating' && budget !== undefined && unclassified + occupied <= budget
      parts[key] = creditIsSafe ? [unclassified, 0] : [0, unclassified]
    }
  }
  return { parts, bases, interest }
}

/** Write stable final totals for linked checks alongside compact authoring metadata. */
export function writeCocSkillPoints(values: SheetValues, state: CocSkillPoints, validate = true): SheetValues {
  const next = { ...values }
  const parts: Record<string, [number, number]> = {}
  const bases: Record<string, number> = {}
  const interest: Record<string, number> = {}
  for (const skill of cocSkillRows) {
    const key = skill.key
    const [occupation, growth] = state.parts[key] ?? [0, 0]
    const base = state.bases[key] ?? getCocSkillBase(skill, values)
    const personal = state.interest[key] ?? 0
    if (validate && ![base, occupation, growth, personal].every(nonnegative)) throw new Error(`「${skill.label}」的技能点须为 0–${cocSkillPointLimit} 的整数`)
    if (validate && (key === 'credit_rating' || key === 'cthulhu_mythos') && personal) throw new Error(`「${skill.label}」不能分配兴趣点`)
    const total = base + occupation + growth + personal
    if (validate && total > cocSkillPointLimit) throw new Error(`「${skill.label}」的技能全值不能超过 ${cocSkillPointLimit}%`)
    if (occupation || growth) parts[key] = [occupation, growth]
    if (state.bases[key] !== undefined) bases[key] = base
    if (personal) interest[key] = personal
    // Dormant optional slots and the legacy rifle row remain optional until used or already saved.
    if (skill.specialty && key !== 'language_own' && !values[skill.specialty]?.trim() && !values[key] && !occupation && !growth && !personal && state.bases[key] === undefined) continue
    if (skill.legacy && !values[key] && !occupation && !growth && !personal && state.bases[key] === undefined) continue
    if ((key === 'dodge' && entered(values.dex) === undefined || key === 'language_own' && entered(values.edu) === undefined)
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
