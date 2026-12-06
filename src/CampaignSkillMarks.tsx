import { useEffect, useState } from 'react'
import { api, describeError } from './api'
import { ErrorText, Field } from './ui'

export interface CampaignSkillMark {
  characterId: number
  name: string
  skillKey: string
  skillLabel: string
  markedAt: string
  marked?: boolean
  sources: { sessionId: number; messageId: number | null; startedAt: string; endedAt: string | null; marked?: boolean; adjudicated?: boolean; settled?: boolean }[]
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
          <span className="campaign-skill-mark-label">{mark.marked === false ? '·' : '✓'} {mark.skillLabel}</span>
          <span className="muted">{mark.sources.map(source => `${time(source.startedAt)} 场次${source.marked === false ? ' · 已撤销' : source.adjudicated ? ' · 守秘人勾选' : ''}${source.settled ? ' · 已结算' : ''}`).join('、') || time(mark.markedAt)}</span>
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
  const current = marks?.flatMap(mark => {
    const sources = mark.sources.filter(source => source.sessionId === sessionId)
    return sources.length ? [{ ...mark, marked: sources.some(source => source.marked !== false), sources }] : []
  }) ?? []
  const pending = marks?.filter(mark => mark.marked !== false) ?? []
  return <section className="campaign-skill-marks" aria-label="技能成功标与团后成长">
    <h4>{ended ? '本场成长清单' : '本场技能成功标'}</h4>
    <p className="muted">可成长技能在团内成功使用后记一勾，使用奖励骰时跳过自动勾选。对抗只可为胜方未使用奖励骰的合格技能勾选，由守秘人裁定。同一技能在成长阶段只检定一次。</p>
    {marks === null ? <p className="muted" role="status">正在读取技能成功标…</p>
      : current.length ? <SkillList marks={current} />
        : <p className="muted">本场尚无成功技能记录。</p>}
    {!!pending.length && <details>
      <summary>本团待成长技能 · {pending.length} 项</summary>
      <SkillList marks={pending} />
      <p className="muted">按结算结果更新人物卡后，由守秘人清除本阶段标记。</p>
    </details>}
  </section>
}

interface KeeperSkill { skillKey: string; skillLabel: string; marked: boolean; adjudicated: boolean; pending: boolean; editable?: boolean }
interface KeeperCharacter { characterId: number; name: string; skills: KeeperSkill[]; settleThrough: string | null }

export function KeeperSkillMarks({ path, revision, onChanged }: { path: string; revision: number; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const [characters, setCharacters] = useState<KeeperCharacter[] | null>(null)
  const [characterId, setCharacterId] = useState(0)
  const [skillKey, setSkillKey] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [settlement, setSettlement] = useState<{ characterId: number; name: string; through: string; labels: string[] } | null>(null)
  useEffect(() => {
    if (!open) return
    const request = new AbortController()
    api<KeeperCharacter[]>(path, 'GET', undefined, request.signal)
      .then(next => { if (!request.signal.aborted) {
        setCharacters(next)
        setError('')
      } })
      .catch(cause => { if (!request.signal.aborted) setError(describeError(cause)) })
    return () => request.abort()
  }, [path, revision, open])
  const character = characters?.find(item => item.characterId === characterId) ?? characters?.[0]
  const skill = character?.skills.find(item => item.skillKey === skillKey) ?? character?.skills[0]
  async function adjudicate(marked: boolean | null) {
    if (!character || !skill || skill.editable === false || pending) return
    setPending(true)
    setNotice('')
    setError('')
    try {
      await api(path, 'PUT', { characterId: character.characterId, skillKey: skill.skillKey, marked })
      setNotice(`已更新「${character.name}」的「${skill.skillLabel}」标记。`)
      onChanged()
    } catch (cause) { setError(describeError(cause)) }
    finally { setPending(false) }
  }
  async function settle() {
    if (!settlement || pending) return
    setPending(true)
    setNotice('')
    setError('')
    try {
      await api(`${path}/settle`, 'POST', { characterId: settlement.characterId, through: settlement.through })
      setNotice(`已结算「${settlement.name}」已核对的成长标记。`)
      setSettlement(null)
      onChanged()
    } catch (cause) { setError(describeError(cause)) }
    finally { setPending(false) }
  }
  return <details className="campaign-skill-marks" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>守秘人成长标记裁定</summary>
    <ErrorText error={error} />
    {notice && <p role="status">{notice}</p>}
    {characters && !characters.length && <p>本场尚无可裁定的角色。</p>}
    {character && <fieldset disabled={pending}>
      <Field label="裁定角色"><select value={character.characterId} onChange={event => {
        setCharacterId(Number(event.target.value))
        setSkillKey('')
        setNotice('')
        setSettlement(null)
      }}>
        {characters?.map(item => <option key={item.characterId} value={item.characterId}>{item.name}</option>)}
      </select></Field>
      {skill && <>
        <Field label="裁定技能"><select value={skill.skillKey} onChange={event => {
          setSkillKey(event.target.value)
          setNotice('')
        }}>
          {character.skills.map(item => <option key={item.skillKey} value={item.skillKey}>{item.skillLabel}{item.marked ? ' ✓' : ''}</option>)}
        </select></Field>
        <p>{skill.editable === false ? '来自较早场次，仅供本阶段结算。' : `${skill.marked ? '已勾选' : '未勾选'} · ${skill.adjudicated ? '守秘人裁定' : '自动记录'}`}</p>
        {skill.editable !== false && <div className="campaign-actions">
          <button type="button" className="button subtle" onClick={() => void adjudicate(!skill.marked)}>{skill.marked ? '撤销勾选' : '勾选技能'}</button>
          {skill.adjudicated && <button type="button" className="button subtle" onClick={() => void adjudicate(null)}>恢复自动记录</button>}
        </div>}
      </>}
      {settlement ? <div className="play-session-confirm">
        <p>确认「{settlement.name}」已完成这些技能的成长检定并登记结果？</p>
        <p>{settlement.labels.join('、')}</p>
        <div className="campaign-actions"><button type="button" className="button primary" onClick={() => void settle()}>确认已结算</button>
          <button type="button" className="button subtle" onClick={() => setSettlement(null)}>取消</button></div>
      </div> : character.settleThrough && <button type="button" className="button subtle" onClick={() => {
        if (character.settleThrough) setSettlement({ characterId: character.characterId, name: character.name, through: character.settleThrough,
          labels: character.skills.filter(item => item.pending).map(item => item.skillLabel) })
      }}>结算本阶段成长标记</button>}
    </fieldset>}
  </details>
}
