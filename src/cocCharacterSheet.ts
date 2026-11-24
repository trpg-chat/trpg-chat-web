import type { CharacterTemplate, SheetField, SheetValues } from './characterSheetTypes'

// References: Chaosium's official investigator sheets and secondary attributes guide.
// https://www.chaosium.com/40th-anniversary-investigator-sheets/
// https://cthulhuwiki.chaosium.com/investigators/step-two-secondary-attributes.html
// The official auto-fill sheet includes the full STR/DEX/SIZ and age MOV calculation;
// the introductory wiki instead simplifies every human investigator's MOV to 8.

function score(values: SheetValues, key: string, min = 0): number | undefined {
  const input = values[key]?.trim()
  if (!input) return undefined
  const value = Number(input)
  return Number.isSafeInteger(value) && value >= min ? value : undefined
}

function rollDetail(value: number | undefined): string | undefined {
  return value === undefined ? undefined : `困难 ${Math.floor(value / 2)} · 极难 ${Math.floor(value / 5)}`
}

function characteristic(key: string, label: string): SheetField {
  return { key, label, kind: 'number', min: 1, detail: values => rollDetail(score(values, key, 1)) }
}

function skill(key: string, label: string, base?: number): SheetField {
  return {
    key, label: base === undefined ? label : `${label}（基础 ${base}%）`, kind: 'number', min: 0,
    ...(base === undefined ? {} : { defaultValue: String(base) }),
    detail: values => rollDetail(score(values, key)),
  }
}

function specialty(key: string, label: string, base?: number): SheetField[] {
  return [{ key: `${key}_specialty`, label: `${label}专长名称` }, skill(key, `${label}数值`, base)]
}

export interface CocDerivedValues {
  hpMax?: number
  mpMax?: number
  sanityInitial?: number
  sanityMax?: number
  move?: number
  build?: number
  damageBonus?: string
  dodgeBase?: number
  ownLanguageBase?: number
  interestPoints?: number
}

/** Derived values only: current resources are always recorded independently by the player. */
export function calculateCocDerivedValues(values: SheetValues): CocDerivedValues {
  const str = score(values, 'str', 1)
  const con = score(values, 'con', 1)
  const siz = score(values, 'siz', 1)
  const dex = score(values, 'dex', 1)
  const pow = score(values, 'pow', 1)
  const edu = score(values, 'edu', 1)
  const int = score(values, 'int', 1)
  const age = score(values, 'age', 1)
  const mythos = score(values, 'cthulhu_mythos')
  const result: CocDerivedValues = {}

  if (con !== undefined && siz !== undefined) result.hpMax = Math.floor((con + siz) / 10)
  if (pow !== undefined) {
    result.mpMax = Math.floor(pow / 5)
    result.sanityInitial = pow
  }
  if (mythos !== undefined && mythos <= 99) result.sanityMax = 99 - mythos
  if (dex !== undefined) result.dodgeBase = Math.floor(dex / 2)
  if (edu !== undefined) result.ownLanguageBase = edu
  if (int !== undefined) result.interestPoints = int * 2

  if (str !== undefined && siz !== undefined) {
    const total = str + siz
    if (total <= 64) { result.build = -2; result.damageBonus = '-2' }
    else if (total <= 84) { result.build = -1; result.damageBonus = '-1' }
    else if (total <= 124) { result.build = 0; result.damageBonus = '0' }
    else if (total <= 164) { result.build = 1; result.damageBonus = '+1D4' }
    else if (total <= 204) { result.build = 2; result.damageBonus = '+1D6' }
    else {
      const dice = Math.floor((total - 205) / 80) + 2
      result.build = dice + 1
      result.damageBonus = `+${dice}D6`
    }
  }

  // Age is required: a missing age must not silently give an older investigator full MOV.
  if (str !== undefined && siz !== undefined && dex !== undefined && age !== undefined) {
    const base = str < siz && dex < siz ? 7 : str > siz && dex > siz ? 9 : 8
    const agePenalty = age < 40 ? 0 : Math.min(5, Math.floor(age / 10) - 3)
    result.move = base - agePenalty
  }
  return result
}

const dynamicSkill = (key: string, label: string, baseKey: 'dodgeBase' | 'ownLanguageBase'): SheetField => ({
  ...skill(key, label),
  detail: values => {
    const base = calculateCocDerivedValues(values)[baseKey]
    const entered = score(values, key)
    return [base === undefined ? undefined : `基础 ${base}%`, rollDetail(entered ?? base)].filter(Boolean).join(' · ') || undefined
  },
})

export const cocCharacterSheet: CharacterTemplate = {
  title: 'CoC 第七版调查员角色卡',
  sections: [
    {
      title: '调查员资料',
      fields: [
        { key: 'occupation', label: '职业' },
        { key: 'age', label: '年龄（属性请填写年龄调整后的值）', kind: 'number', min: 15 },
        { key: 'pronouns', label: '性别 / 称谓' },
        { key: 'era', label: '时代 / 年代' },
        { key: 'birthplace', label: '出生地' },
        { key: 'residence', label: '居住地' },
        { key: 'occupation_skills', label: '职业技能与职业点计算公式', kind: 'textarea' },
        { key: 'occupation_points', label: '职业技能点总额', kind: 'number', min: 0 },
      ],
    },
    {
      title: '基本属性',
      fields: [
        characteristic('str', '力量 STR'), characteristic('con', '体质 CON'),
        characteristic('siz', '体型 SIZ'), characteristic('dex', '敏捷 DEX'),
        characteristic('app', '外貌 APP'), characteristic('int', '智力 INT'),
        characteristic('pow', '意志 POW'), characteristic('edu', '教育 EDU'),
      ],
    },
    {
      title: '资源与状态',
      fields: [
        { key: 'hp_current', label: '当前生命 HP', kind: 'number', min: 0 },
        { key: 'mp_current', label: '当前魔法 MP', kind: 'number', min: 0 },
        { key: 'san_current', label: '当前理智 SAN', kind: 'number', min: 0, max: 99 },
        { key: 'san_session_start', label: '本场景 / 本日开始时理智', kind: 'number', min: 0, max: 99 },
        { key: 'luck_initial', label: '起始幸运', kind: 'number', min: 0, max: 99 },
        { key: 'luck_current', label: '当前幸运', kind: 'number', min: 0, max: 99 },
        { key: 'conditions', label: '状态（临时 / 不定性疯狂、重伤、昏迷、濒死等）', kind: 'textarea' },
      ],
    },
    {
      title: '调查与知识技能',
      fields: [
        skill('accounting', '会计', 5), skill('anthropology', '人类学', 1),
        skill('appraise', '估价', 5), skill('archaeology', '考古学', 1),
        skill('cthulhu_mythos', '克苏鲁神话', 0), skill('history', '历史', 5),
        skill('law', '法律', 5), skill('library_use', '图书馆使用', 20),
        skill('listen', '聆听', 20), skill('medicine', '医学', 1),
        skill('natural_world', '博物学', 10), skill('navigate', '导航', 10),
        skill('occult', '神秘学', 5), skill('psychoanalysis', '精神分析', 1),
        skill('psychology', '心理学', 10), skill('spot_hidden', '侦查', 25),
        skill('track', '追踪', 10),
      ],
    },
    {
      title: '行动、社交与技术技能',
      fields: [
        skill('charm', '魅惑', 15), skill('climb', '攀爬', 20),
        skill('credit_rating', '信用评级', 0), skill('disguise', '乔装', 5),
        skill('drive_auto', '汽车驾驶', 20), skill('electrical_repair', '电气维修', 10),
        skill('fast_talk', '话术', 5), skill('first_aid', '急救', 30),
        skill('intimidate', '恐吓', 15), skill('jump', '跳跃', 20),
        skill('locksmith', '锁匠', 1), skill('mechanical_repair', '机械维修', 10),
        skill('persuade', '说服', 10), skill('ride', '骑术', 5),
        skill('sleight_of_hand', '妙手', 10), skill('stealth', '潜行', 20),
        skill('swim', '游泳', 20), skill('throw', '投掷', 20),
        skill('computer_use', '计算机使用（现代）', 5), skill('electronics', '电子学（现代）', 1),
      ],
    },
    {
      title: '战斗技能',
      fields: [
        dynamicSkill('dodge', '闪避（基础 DEX / 2；填写最终值）', 'dodgeBase'),
        skill('fighting_brawl', '格斗：斗殴', 25),
        skill('firearms_handgun', '射击：手枪', 20),
        skill('firearms_rifle_shotgun', '射击：步枪 / 霰弹枪', 25),
        ...specialty('fighting_other', '其他格斗（按具体武器确认基础值）'),
        ...specialty('firearms_other', '其他射击（按具体武器确认基础值）'),
      ],
    },
    {
      title: '语言与专业技能',
      fields: [
        { key: 'language_own_name', label: '母语名称' },
        dynamicSkill('language_own', '母语（基础 EDU；填写最终值）', 'ownLanguageBase'),
        ...specialty('language_other', '外语', 1),
        ...specialty('art_craft', '艺术 / 手艺', 5),
        ...specialty('science', '科学', 1),
        ...specialty('pilot', '驾驶：飞行器', 1),
        ...specialty('survival', '生存', 10),
        { key: 'additional_skills', label: '其他技能 / 更多专长（名称、全值、成长记录）', kind: 'textarea' },
      ],
    },
    {
      title: '武器、装备与资产',
      fields: [
        { key: 'weapons', label: '武器（技能、伤害、射程、攻击次数、弹药、故障值）', kind: 'textarea', detail: () => '徒手斗殴基础伤害 1D3 + DB；枪械通常不加 DB。' },
        { key: 'equipment', label: '随身装备与物品', kind: 'textarea' },
        { key: 'spending_level', label: '日常开销水平' },
        { key: 'cash', label: '现金（注明币种）' },
        { key: 'assets', label: '资产与财产', kind: 'textarea' },
      ],
    },
    {
      title: '背景与经历',
      fields: [
        { key: 'personal_description', label: '形象描述', kind: 'textarea' },
        { key: 'ideology_beliefs', label: '思想与信念', kind: 'textarea' },
        { key: 'significant_people', label: '重要之人', kind: 'textarea' },
        { key: 'meaningful_locations', label: '重要之地', kind: 'textarea' },
        { key: 'treasured_possessions', label: '宝贵之物', kind: 'textarea' },
        { key: 'traits', label: '特质', kind: 'textarea' },
        { key: 'key_connection', label: '关键背景联系' },
        { key: 'injuries_scars', label: '伤口与疤痕', kind: 'textarea' },
        { key: 'phobias_manias', label: '恐惧症与躁狂症', kind: 'textarea' },
        { key: 'tomes_spells', label: '典籍与法术', kind: 'textarea' },
        { key: 'strange_encounters', label: '神话接触与奇异经历', kind: 'textarea' },
        { key: 'fellow_investigators', label: '伙伴与关系', kind: 'textarea' },
        { key: 'story_notes', label: '个人故事与成长记录', kind: 'textarea' },
      ],
    },
  ],
  metrics: values => {
    const derived = calculateCocDerivedValues(values)
    const display = (value: number | string | undefined) => value === undefined ? '' : String(value)
    return [
      { label: '生命上限 HP', value: display(derived.hpMax) },
      { label: '魔法上限 MP', value: display(derived.mpMax) },
      { label: '建卡初始理智 SAN', value: display(derived.sanityInitial) },
      { label: '理智上限', value: display(derived.sanityMax) },
      { label: '移动率 MOV（含年龄）', value: display(derived.move) },
      { label: '体格 Build', value: display(derived.build) },
      { label: '伤害加值 DB', value: display(derived.damageBonus) },
      { label: '个人兴趣点 INT × 2', value: display(derived.interestPoints) },
    ]
  },
}
