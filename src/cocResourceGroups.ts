import { cocBuiltInSpells } from './cocBuiltInSpells'
import { cocLibraryKinds, cocRecordDefinitions, type CocLibraryEntry, type CocLibraryKind } from './cocCardRecords'
import { cocRollParametersField } from './cocRollParameters'

export const cocGroupsPath = '/coc-library/groups'
export const cocTransferPath = '/coc-library/transfer'
export const cocPacksPath = '/coc-library/packs'
export type ResourceKind = CocLibraryKind
export type ResourceRow = { kind: ResourceKind; data: CocLibraryEntry['data'] }
export type ResourceEntry = CocLibraryEntry & ResourceRow
export type ResourceGroup = { id: number; revision: number; name: string; description: string; entryIds: number[] }
export type ResourceBundle = { name?: string | null; description?: string; entries: ResourceRow[] }
export type ExpansionPack = Omit<ResourceGroup, 'entryIds'> & {
  owner: string; own: boolean; publicPack: boolean; shared: boolean; official: boolean
  entryCount: number; kinds: CocLibraryKind[]; entries: CocLibraryEntry[]
}

export const cocPackLinkToken = () => new URLSearchParams(window.location.hash.slice(1)).get('coc-pack')

export function resourceRow(entry: ResourceEntry): ResourceRow {
  return {
    kind: entry.kind,
    data: { ...Object.fromEntries([...cocRecordDefinitions[cocLibraryKinds[entry.kind].record].fields.map(([key]) => key), cocRollParametersField].flatMap(key =>
      entry.data[key] ? [[key, entry.data[key]]] : [])), name: entry.data.name },
  }
}

export function resourceEntries(group: ResourceGroup, entries: ResourceEntry[]): ResourceEntry[] {
  const byId = new Map(entries.map(entry => [entry.id, entry]))
  return group.entryIds.flatMap(id => {
    const entry = byId.get(id)
    return entry ? [entry] : []
  })
}

export const cocResourceName = (text: string) => text.normalize('NFKC').trim().toLowerCase()

export const cocStarterResources: ResourceEntry[] = [
  ...cocBuiltInSpells,
  { id: -101, revision: 1, kind: 'WEAPON', data: { name: '练习短棍', type: '近战', skill: '格斗（斗殴）', range: '接触', notes: '营火原创武器录入示例，伤害等数值由守秘人裁定。' } },
  { id: -102, revision: 1, kind: 'WEAPON', data: { name: '便携弹弓', type: '远程', notes: '营火原创武器录入示例，使用技能、射程和伤害由守秘人裁定。' } },
]

export const cocStarterBundle: ResourceBundle = {
  name: '营火 CoC 入门示例',
  description: '用于试跑和录入的原创条目，是否采用由守秘人决定。',
  entries: cocStarterResources.map(resourceRow),
}
