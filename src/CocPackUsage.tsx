import { ChevronRight } from 'lucide-react'
import type { CocDetailRecord, CocLibraryEntry } from './cocCardRecords'

export const cocPackUsageLabels = { BORROWED: '借鉴', DIRECT: '直接使用' } as const
export type CocPackUsage = keyof typeof cocPackUsageLabels
export type CocPackReference = { id: number; name: string }
export type CocPackSelection = { pack: CocPackReference; usage: CocPackUsage }

export function cocPackUsage(record: CocDetailRecord): CocPackUsage | undefined {
  return record.pack_usage === 'DIRECT' || record.pack_usage === 'BORROWED' ? record.pack_usage : undefined
}

export function cocPackOrigin(entry: CocLibraryEntry, selection: CocPackSelection) {
  return {
    pack_usage: selection.usage,
    pack_id: String(selection.pack.id),
    pack_name: selection.pack.name,
    pack_entry_id: String(entry.id),
    pack_entry_name: entry.data.name,
    pack_entry_revision: String(entry.revision),
  }
}

export function CocPackUsageBadge({ usage }: { usage: CocPackUsage }) {
  return <span className="coc-pack-usage-badge" data-pack-usage={usage}>{cocPackUsageLabels[usage]}</span>
}

export function CocPackSelectionButtons({ pending, add }: { pending?: boolean; add: (usage: CocPackUsage) => void }) {
  return <div className="coc-picker-entry-actions">
    <button type="button" className="button subtle" disabled={pending} onClick={() => add('BORROWED')}>借鉴后编辑</button>
    <button type="button" className="button primary" disabled={pending} onClick={() => add('DIRECT')}>直接使用</button>
  </div>
}

export function CocPickerEntrySummary({ name, pack }: { name: string; pack: string }) {
  return <summary className="coc-picker-entry-summary">
    <span><strong>{name}</strong><small>{pack}</small></span>
    <ChevronRight size={17} aria-hidden="true" />
  </summary>
}
