import { SlidersHorizontal, LocateFixed, MapPin, MousePointer2, Ruler, Swords, Users } from 'lucide-react'

export const mapTools = [
  { id: 'select', name: '选择', key: 'V', icon: MousePointer2 },
  { id: 'measure', name: '测距', key: 'R', icon: Ruler },
  { id: 'ping', name: '指示', key: 'P', icon: LocateFixed },
  { id: 'encounter', name: '遭遇', key: 'I', icon: Swords },
  { id: 'tokens', name: '棋子', key: 'T', icon: Users },
  { id: 'annotations', name: '标绘', key: 'A', icon: MapPin },
  { id: 'grid', name: '设置', key: 'G', icon: SlidersHorizontal },
] as const
export type RailAction = typeof mapTools[number]['id']

export function MapToolRail({ active, available, disabled, onChoose }: {
  active: RailAction; available: (action: RailAction) => boolean; disabled: boolean; onChoose: (action: RailAction) => void
}) {
  return <nav className="map-tool-rail" aria-label="地图工具">
    {mapTools.filter(tool => available(tool.id)).map(({ id, name, key, icon: Icon }) =>
      <button type="button" className="map-rail-button" key={id} data-tool-id={id} aria-pressed={active === id}
        aria-keyshortcuts={key} title={`${name} (${key})`} disabled={disabled} onClick={() => onChoose(id)}>
        <Icon size={20} strokeWidth={1.7} aria-hidden="true" /><span>{name}</span>
      </button>)}
  </nav>
}
