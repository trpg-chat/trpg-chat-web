export type CocRecordField = readonly [key: string, label: string, long?: boolean, numeric?: boolean]

export const cocRecordDefinitions = {
  item: { title: '随身物品', name: 'name', fields: [['name', '物品名称'], ['condition', '状态'], ['location', '携带部位'], ['slots', '背包格'], ['notes', '备注', true], ['source', '来源']] },
  combat: { title: '战斗记录', name: 'name', fields: [['name', '名称'], ['type', '类型'], ['skill', '使用技能'], ['chance', '检定值'], ['damage', '伤害'], ['range', '射程'], ['impale', '贯穿'], ['attacks', '次数'], ['capacity', '装弹量'], ['initial_ammo', '初始弹药'], ['malfunction', '故障值'], ['notes', '备注', true], ['source', '来源']] },
  armor: { title: '护甲', name: 'name', fields: [['name', '护甲名称或类型'], ['value', '护甲值', false, true], ['coverage', '覆盖部位']] },
  spell: { title: '法术', name: 'name', fields: [['name', '法术名称'], ['other_cost', '其他使用代价'], ['mp_cost', '魔法值消耗'], ['san_cost', '理智消耗'], ['casting_time', '施法时间'], ['effect', '作用', true], ['source', '法术来源']] },
  mythos: { title: '神话遭遇', name: 'name', fields: [['name', '遭遇对象'], ['discoveries', '经历与发现', true], ['notes', '备注', true]] },
  experience: { title: '调查员经历', name: 'name', fields: [['name', '经历模组'], ['changes', '人物变化描述', true], ['growth', '成长记录', true]] },
  companion: { title: '调查员伙伴', name: 'name', fields: [['name', '伙伴姓名'], ['player', '玩家'], ['notes', '注释', true], ['changes', '造成改变', true], ['scenario', '相遇模组']] },
} satisfies Record<string, { title: string; name: string; fields: readonly CocRecordField[] }>

export type CocRecordKind = keyof typeof cocRecordDefinitions
export const cocRecordField = (kind: CocRecordKind) => `coc_${kind}_records`
export interface CocDetailRecord { id: string; [key: string]: string }

export function readCocRecords(raw = ''): CocDetailRecord[] | null {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.every(item => item && typeof item === 'object' && typeof item.id === 'string'
      && Object.values(item).every(value => typeof value === 'string')) ? parsed as CocDetailRecord[] : null
  } catch { return null }
}

export const cocLibraryKinds = {
  ITEM: { name: '物品', record: 'item' },
  WEAPON: { name: '武器', record: 'combat' },
  SPELL: { name: '法术', record: 'spell' },
} satisfies Record<string, { name: string; record: CocRecordKind }>

export type CocLibraryKind = keyof typeof cocLibraryKinds
export interface CocLibraryEntry {
  id: number
  kind: CocLibraryKind
  revision: number
  data: { name: string; [key: string]: string }
}
