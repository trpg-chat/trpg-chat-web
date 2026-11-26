export interface CampaignSkillMark {
  characterId: number
  name: string
  skillKey: string
  skillLabel: string
  markedAt: string
  sources: { sessionId: number; messageId: number | null; startedAt: string; endedAt: string | null }[]
}

const time = (value: string) => new Date(value).toLocaleString('zh-CN')

function SkillList({ marks }: { marks: CampaignSkillMark[] }) {
  const characters = [...new Set(marks.map(mark => mark.characterId))]
  return <div className="campaign-skill-mark-characters">
    {characters.map(characterId => {
      const skills = marks.filter(mark => mark.characterId === characterId)
      return <div key={characterId}>
        <strong>{skills[0].name}</strong>
        <ul className="campaign-skill-marks-list">{skills.map(mark => <li key={mark.skillKey}>
          <span className="campaign-skill-mark-label">✓ {mark.skillLabel}</span>
          <span className="muted">来源：{mark.sources.map(source => `${time(source.startedAt)} 场次`).join('、') || time(mark.markedAt)}</span>
        </li>)}</ul>
      </div>
    })}
  </div>
}

export function CampaignSkillMarks({ marks, sessionId, ended }: {
  marks: CampaignSkillMark[] | null
  sessionId: number
  ended: boolean
}) {
  const current = marks?.filter(mark => mark.sources.some(source => source.sessionId === sessionId)) ?? []
  return <section className="campaign-skill-marks" aria-label="技能成功标与团后成长">
    <h4>{ended ? '本场成长清单' : '本场技能成功标'}</h4>
    <p className="muted">团内角色技能检定通过后自动勾选，同一技能重复成功只保留一个待成长标记，失败不会清除。只记录在本团，不改动人物卡。</p>
    {marks === null ? <p className="muted" role="status">正在读取技能成功标…</p>
      : current.length ? <SkillList marks={current} />
        : <p className="muted">本场尚无成功技能记录。</p>}
    {!!marks?.length && <details>
      <summary>本团待成长技能 · {marks.length} 项</summary>
      <SkillList marks={marks} />
      <p className="muted">保留各来源场次，供团后成长检定核对。成长数值由你确认后编辑人物卡，此处暂不自动加点或清除标记。</p>
    </details>}
  </section>
}
