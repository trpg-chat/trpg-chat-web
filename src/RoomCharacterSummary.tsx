import { ChevronDown } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { api, type User } from './api'
import type { CampaignState } from './Campaign'
import type { OwnCharacter, PlayCharacter, PlaySession } from './CampaignPlaySessions'
import { readCharacterGovernance } from './campaignCharacterBindings'
import { playSystemNames, initialPlayState, type PlaySystem } from './characterPlayState'
import type { SheetValues } from './characterSheetTypes'
import { calculateCocDerivedValues } from './cocCharacterSheet'
import { dndInitiative } from './dndCharacterSheet'
import { Avatar } from './ui'

type CharacterSummary = {
  name: string
  system: PlaySystem
  sheet: SheetValues
  scene?: SheetValues
}

function currentAndMax(current?: string, max?: string | number) {
  if (!current?.trim()) return '—'
  return max === undefined || max === '' ? current : `${current} / ${max}`
}

function resource(label: string, current?: string, max?: number | string, showMax = true) {
  const capacity = Number(max)
  const remaining = Number(current)
  const ratio = current?.trim() && Number.isFinite(remaining) && Number.isFinite(capacity) && capacity > 0
    ? Math.max(0, Math.min(1, remaining / capacity)) : undefined
  return { label, value: showMax ? currentAndMax(current, max) : current || '—', ratio }
}

function characterFacts({ system, sheet, scene }: CharacterSummary) {
  const values = scene ?? initialPlayState(system, sheet)
  if (system === 'COC7') {
    const { hpMax, sanityMax, mpMax } = calculateCocDerivedValues(sheet)
    return {
      details: [sheet.occupation, sheet.era],
      stats: [
        resource('生命 HP', values.hp_current, hpMax),
        resource('理智 SAN', values.san_current, sanityMax),
        resource('幸运 LUCK', values.luck_current, 99, false),
        resource('魔法 MP', values.mp_current, mpMax),
      ],
    }
  }
  return {
    details: [sheet.species, sheet.class, sheet.level ? `${sheet.level} 级` : ''],
    stats: [
      resource('生命 HP', values.hitPoints, sheet.maxHitPoints),
      resource('护甲等级 AC', sheet.armorClass),
      resource('先攻', sheet.dexterity?.trim() ? dndInitiative(sheet) : undefined),
      resource('速度', sheet.speed),
    ],
  }
}

const roleLabels: Record<CampaignState['myRole'], string> = {
  HOST: '主持人', ADMIN: '管理员', PLAYER: '玩家', AUDIENCE: '观众',
}

export function RoomCharacterSummary({ channelId, user, campaign, revision }: {
  channelId: number
  user: User
  campaign: CampaignState | null
  revision: number
}) {
  const role = campaign?.myRole
  const rules = campaign?.ruleSystem
  const canReadCharacter = role === 'PLAYER' || role === 'ADMIN'
  const readBindings = canReadCharacter && Boolean(campaign?.characterBindingsEnabled)
  const readSessions = canReadCharacter && Boolean(campaign?.playSessionsEnabled)
  const statsId = useId()
  const [statsExpanded, setStatsExpanded] = useState(true)
  const [snapshot, setSnapshot] = useState<{ key: string; character: CharacterSummary | null }>()
  const [failed, setFailed] = useState('')
  const scope = `${user.id}/${channelId}/${rules ?? ''}/${readBindings}/${readSessions}`
  const character = snapshot?.key === scope ? snapshot.character : null

  useEffect(() => {
    if (!readBindings && !readSessions) return
    const request = new AbortController()
    const { signal } = request
    const path = `/channels/${channelId}/campaign/play-sessions`

    async function load() {
      try {
        const [governance, sessions] = await Promise.all([
          readBindings ? readCharacterGovernance(channelId, signal) : null,
          readSessions ? api<PlaySession[]>(path, 'GET', undefined, signal) : [],
        ])
        const binding = governance?.bindings.find(item => item.userId === user.id && item.system === rules)
        const session = sessions.find(item => !item.endedAt)
        const rows = session ? await api<PlayCharacter[]>(`${path}/${session.id}/characters`, 'GET', undefined, signal) : []
        const eligible = rows.filter(item => !rules || item.system === rules)
        const record = binding ? eligible.find(item => item.characterId === binding.characterId)
          : eligible.find(item => item.activeForChecks) ?? (eligible.length === 1 ? eligible[0] : undefined)
        const system = record?.system ?? binding?.system
        const characterId = binding?.characterId ?? record?.characterId
        const sheet = binding?.data ?? (characterId && user.personalCharacters
          ? (await api<OwnCharacter[]>('/characters', 'GET', undefined, signal).catch(() => []))
            .find(item => item.id === characterId)?.data
          : undefined)
        if (signal.aborted) return
        setSnapshot({ key: scope, character: system === 'COC7' || system === 'DND2024'
          ? { name: binding?.name ?? record?.name ?? '', system, sheet: sheet ?? {}, scene: record?.values }
          : null })
        setFailed('')
      } catch {
        if (!signal.aborted) setFailed(scope)
      }
    }

    void load()
    return () => request.abort()
  }, [channelId, readBindings, readSessions, revision, rules, scope, user.id, user.personalCharacters])

  const facts = character ? characterFacts(character) : null
  const subtitle = facts?.details.filter(Boolean).join(' · ')
  const canLoad = readBindings || readSessions

  return <section className="room-character-summary" data-character={Boolean(character)} data-stats-expanded={statsExpanded} aria-label="我的跑团资料">
    <div className="room-character-identity">
      <span className="room-self-portrait" aria-hidden="true">
        <Avatar name={character?.name || user.name} url={character ? undefined : user.avatarUrl} />
      </span>
      <div className="room-current-character">
        {character && <p className="room-character-caption">{character.scene ? '本场角色' : '角色卡 · 初始值'}</p>}
        <strong>{character?.name || user.name}</strong>
        {character && <p>{subtitle || playSystemNames[character.system]}</p>}
        <p>{[role && roleLabels[role], character && user.name].filter(Boolean).join(' · ') || '当前账号'}</p>
        {!character && <p>{failed === scope ? '暂时无法读取角色'
          : canLoad && snapshot?.key !== scope ? '正在读取角色…'
          : canReadCharacter ? '尚未绑定或启用角色' : rules ? playSystemNames[rules] : ''}</p>}
      </div>
      <span className="room-character-seal" aria-hidden="true" />
      {facts && <button type="button" className="room-stats-toggle" aria-controls={statsId} aria-expanded={statsExpanded}
        aria-label={statsExpanded ? '收起角色数值' : '展开角色数值'} onClick={() => setStatsExpanded(expanded => !expanded)}>
        <span>数值</span><ChevronDown size={15} aria-hidden="true" />
      </button>}
    </div>
    {facts && <dl id={statsId} className="room-character-stats">{facts.stats.map(({ label, value, ratio }) => <div key={label}>
      <dt>{label}</dt><dd>{value}</dd>
      {ratio !== undefined && <meter value={ratio} aria-hidden="true" />}
    </div>)}</dl>}
  </section>
}
