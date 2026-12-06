import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError, describeError } from './api'
import { carryPlayState, editablePlayState, initialPlayState, playFields, type PlaySystem } from './characterPlayState'
import type { SheetValues } from './characterSheetTypes'
import { ErrorText, Field } from './ui'
import { PlayCharacterChecks } from './PlayCharacterChecks'
import { CampaignSkillMarks, KeeperSkillMarks, type CampaignSkillMark } from './CampaignSkillMarks'
import { readCharacterGovernance } from './campaignCharacterBindings'
import './CampaignPlaySessions.css'

export interface PlaySession { id: number; startedAt: string; endedAt: string | null; cocRulesVersion?: number; hasCocCharacters?: boolean }
export interface PlayCharacter { characterId: number; name: string; system: PlaySystem; revision: number; activeForChecks?: boolean; values: SheetValues }
export interface OwnCharacter { id: number; name: string; system: PlaySystem | 'CUSTOM'; data: SheetValues; legacyPlayState?: SheetValues }
interface Draft { revision: number; values: SheetValues; savedValues: SheetValues }
interface PreviousState { sessionId: number; startedAt: string; values: SheetValues }

const sameValues = (left: SheetValues, right: SheetValues) => {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)])
  return [...keys].every(key => (left[key] ?? '') === (right[key] ?? ''))
}
const sessionTime = (value: string) => new Date(value).toLocaleString('zh-CN')

export function CampaignPlaySessions({ channelId, userId, started, canManage, isHost, revision, ruleSystem, onEditCard }: {
  channelId: number
  userId: number
  started: boolean
  canManage: boolean
  isHost: boolean
  revision: number
  ruleSystem?: PlaySystem | null
  onEditCard?: (id: number, trigger: HTMLButtonElement) => void
}) {
  const path = `/channels/${channelId}/campaign/play-sessions`
  const [sessions, setSessions] = useState<PlaySession[] | null>(null)
  const [cards, setCards] = useState<OwnCharacter[] | null>(null)
  const [governance, setGovernance] = useState<Awaited<ReturnType<typeof readCharacterGovernance>>>(null)
  const [skillMarks, setSkillMarks] = useState<CampaignSkillMark[] | null>(null)
  const [sessionId, setSessionId] = useState<number | null>(null)
  const [selectedCharacterId, setCharacterId] = useState<number | null>(null)
  const [records, setRecords] = useState<{ sessionId: number; rows: PlayCharacter[] } | null>(null)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [refresh, setRefresh] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState<PlaySession | null>(null)
  const alive = useRef(true)
  const recordsGeneration = useRef(0)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  // Realtime refresh updates server snapshots only; each card's editable draft stays intact.
  useEffect(() => {
    const request = new AbortController()
    void Promise.all([
      api<PlaySession[]>(path, 'GET', undefined, request.signal),
      isHost ? [] : api<OwnCharacter[]>('/characters', 'GET', undefined, request.signal),
      isHost ? [] : api<CampaignSkillMark[]>(`${path}/skill-marks`, 'GET', undefined, request.signal),
      !isHost && ruleSystem ? readCharacterGovernance(channelId, request.signal) : null,
    ]).then(([nextSessions, nextCards, nextSkillMarks, nextGovernance]) => {
      if (request.signal.aborted) return
      setSessions(nextSessions)
      setCards(nextCards.filter(card => card.system === 'COC7' || card.system === 'DND2024'))
      setSkillMarks(nextSkillMarks)
      setGovernance(nextGovernance)
      setSessionId(current => current !== null && nextSessions.some(item => item.id === current) ? current : nextSessions[0]?.id ?? null)
      setError('')
    }).catch(cause => { if (!request.signal.aborted) setError(describeError(cause)) })
    return () => request.abort()
  }, [path, channelId, isHost, ruleSystem, revision, refresh])

  useEffect(() => {
    if (isHost || sessionId === null) return
    const request = new AbortController()
    const generation = ++recordsGeneration.current
    void api<PlayCharacter[]>(`${path}/${sessionId}/characters`, 'GET', undefined, request.signal).then(rows => {
      if (!request.signal.aborted && generation === recordsGeneration.current) setRecords({ sessionId, rows })
    }).catch(cause => { if (!request.signal.aborted) setError(describeError(cause)) })
    return () => request.abort()
  }, [path, isHost, sessionId, revision, refresh])

  const selectedSession = sessions?.find(item => item.id === sessionId)
  const extendedCoc = (selectedSession?.cocRulesVersion ?? 0) >= 2
  const openSession = sessions?.find(item => !item.endedAt)
  const previousSession = selectedSession && sessions?.filter(item => item.id < selectedSession.id).sort((left, right) => right.id - left.id)[0]
  const readOnly = Boolean(selectedSession?.endedAt)
  const binding = !readOnly ? governance?.bindings.find(item => item.system === ruleSystem && item.userId === userId) : undefined
  const rows = records?.sessionId === sessionId ? records.rows : null
  const showGrowth = ruleSystem === 'COC7' || (readOnly && (selectedSession?.hasCocCharacters || rows?.some(row => row.system === 'COC7')))
  const eligibleLibrary = (cards ?? []).filter(item => !governance || !ruleSystem || item.system === ruleSystem)
  const eligibleRows = (rows ?? []).filter(item => !governance || !ruleSystem || item.system === ruleSystem)
  const choices = binding ? [{ id: binding.characterId, name: binding.name }]
    : readOnly ? (rows ?? []).map(item => ({ id: item.characterId, name: item.name }))
    : [...new Map([...eligibleLibrary.map(item => ({ id: item.id, name: item.name })), ...eligibleRows.map(item => ({ id: item.characterId, name: item.name }))].map(item => [item.id, item])).values()]
  const characterId = binding?.characterId ?? (choices.some(item => item.id === selectedCharacterId) ? selectedCharacterId : null)
  const record = rows?.find(item => item.characterId === characterId)
  const checkCards = ruleSystem ? rows?.filter(item => item.system === ruleSystem && (!binding || item.characterId === binding.characterId)) ?? [] : []
  const activeCheck = checkCards.find(item => item.activeForChecks)
  const card = cards?.find(item => item.id === characterId)
  const sheet = binding?.data ?? card?.data
  const system = (binding && ruleSystem) || record?.system || (card?.system === 'COC7' || card?.system === 'DND2024' ? card.system : null)
  const draftKey = `${sessionId}/${characterId}/${binding?.revision ?? ''}`
  const draft = drafts[draftKey]
  const conflict = !readOnly && Boolean(draft && draft.revision !== (record?.revision ?? 0))
  const values = readOnly ? record?.values : draft?.values
  const dirty = Boolean(draft && (draft.revision === 0 || !sameValues(draft.values, draft.savedValues)))
  const fields = system ? playFields(system, sheet).flatMap(field => {
    if (!extendedCoc && ['credit_rating_current', 'san_day_loss'].includes(field.key)) return []
    if (field.key === 'san_day_start' && (!extendedCoc || (readOnly && !record?.values.san_day_start && record?.values.san_session_start))) {
      return [{ ...field, key: 'san_session_start', label: '本场开始时的理智（旧记录）' }]
    }
    return [field]
  }) : []

  useEffect(() => {
    if (!selectedSession || selectedSession.endedAt || !rows || !system || characterId === null || draft) return
    const initial = record ? editablePlayState(system, record.values, sheet) : sheet ? initialPlayState(system, sheet) : null
    if (!initial) return
    const request = new AbortController()
    async function previousCocState(): Promise<PreviousState | null> {
      if (system !== 'COC7' || record || !previousSession || sessionId === null) return null
      if (extendedCoc) {
        try {
          return await api<PreviousState | null>(`${path}/${sessionId}/characters/${characterId}/previous-state`, 'GET', undefined, request.signal)
        } catch (cause) {
          if (!(cause instanceof ApiError && cause.status === 404)) throw cause
        }
      }
      // An older replica can still serve the room's historical reads during a rolling upgrade.
      for (const older of (sessions ?? []).filter(item => item.endedAt && item.id < sessionId).sort((a, b) => b.id - a.id)) {
        const rows = await api<PlayCharacter[]>(`${path}/${older.id}/characters`, 'GET', undefined, request.signal)
        const found = rows.find(row => row.characterId === characterId && Object.values(row.values).some(value => value?.trim()))
        if (found) return { sessionId: older.id, startedAt: older.startedAt, values: found.values }
      }
      return null
    }
    async function loadDraft() {
      const previous = await previousCocState()
      if (request.signal.aborted || !initial || !system) return
      const values = previous ? carryPlayState(system, previous.values, sheet, initial, initial) : { ...initial }
      if (system === 'COC7' && !extendedCoc && !record) values.san_session_start = values.san_current
      setDrafts(current => current[draftKey] ? current : { ...current, [draftKey]: { revision: record?.revision ?? 0, values: { ...values }, savedValues: { ...values } } })
      if (previous) setNotice(`已沿用 ${sessionTime(previous.startedAt)} 场次保存的状态。${previous.values.san_session_start && !previous.values.san_day_loss ? '来源场次没有日累计值，请核对游戏日基线和当日累计损失。' : ''}`)
    }
    void loadDraft().catch(cause => { if (!request.signal.aborted) setError(describeError(cause)) })
    return () => request.abort()
  }, [selectedSession, previousSession, sessions, rows, system, characterId, draft, record, sheet, draftKey, path, sessionId, refresh, extendedCoc])

  function update(key: string, value: string) {
    setNotice('')
    setDrafts(current => ({ ...current, [draftKey]: { ...current[draftKey], values: { ...current[draftKey].values, [key]: value } } }))
  }

  async function changeSession(action: 'start' | 'end', endingId?: number) {
    if (pending || (action === 'end' && endingId === undefined)) return
    setPending(true)
    setError('')
    setNotice('')
    try {
      await api(action === 'start' ? path : `${path}/${endingId}`, action === 'start' ? 'POST' : 'PATCH')
      const next = await api<PlaySession[]>(path)
      if (!alive.current) return
      setSessions(next)
      if (action === 'start') {
        setSessionId(next.find(item => !item.endedAt)?.id ?? next[0]?.id ?? null)
        setCharacterId(null)
      }
      else if (endingId !== undefined) setSessionId(endingId)
      setConfirmEnd(null)
      setNotice(action === 'start' ? '新场次已开始。' : '场次已结束，已保存的状态和本场成长清单可在历史场次中查看。')
      setRefresh(current => current + 1)
    } catch (cause) { if (alive.current) setError(describeError(cause)) }
    finally { if (alive.current) setPending(false) }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (pending || readOnly || !draft || !system || characterId === null || sessionId === null) return
    setError('')
    setNotice('')
    const cleaned = Object.fromEntries(fields.map(field => [field.key, (draft.values[field.key] ?? '').trim()]).filter(([, value]) => value !== ''))
    for (const field of fields) {
      const value = cleaned[field.key]
      if (field.kind === 'number' && value) {
        const number = Number(value)
        const validNumber = field.key === 'cash_current' ? /^\d+(?:\.\d{1,2})?$/.test(value) && Number.isFinite(number) : Number.isSafeInteger(number)
        const max = field.max
        if (!validNumber || (field.min !== undefined && number < field.min) || (max !== undefined && number > max)) {
          setError(`请输入范围内的${field.key === 'cash_current' ? '金额（最多两位小数）' : '整数'}作为「${field.label}」`)
          return
        }
        cleaned[field.key] = String(number)
      }
    }
    setPending(true)
    try {
      const payload: Record<string, string | null> = { ...cleaned }
      if (extendedCoc && system === 'COC7') {
        for (const key of ['credit_rating_current', 'san_day_start', 'san_day_loss']) {
          if (!cleaned[key] && draft.savedValues[key]) payload[key] = null
        }
      }
      const saved = await api<PlayCharacter>(`${path}/${sessionId}/characters/${characterId}`, 'PUT', { revision: draft.revision, values: payload })
      if (!alive.current) return
      recordsGeneration.current += 1
      setDrafts(current => ({ ...current, [draftKey]: { revision: saved.revision, values: { ...saved.values }, savedValues: { ...saved.values } } }))
      setRecords(current => current?.sessionId === sessionId ? { sessionId, rows: [saved, ...current.rows.filter(item => item.characterId !== characterId)] } : current)
      setNotice('本场角色状态已保存。')
    } catch (cause) {
      if (!alive.current) return
      setError(cause instanceof ApiError && cause.status === 409 ? '本场状态已发生变化，草稿已保留。请读取最新状态后核对再修改；场次结束后无法继续保存。' : describeError(cause))
      if (cause instanceof ApiError && cause.status === 409) setRefresh(current => current + 1)
    } finally { if (alive.current) setPending(false) }
  }

  async function selectCheckCharacter(next: number | null) {
    if (pending || !selectedSession || readOnly || !ruleSystem || binding) return
    const selectedId = selectedSession.id
    setPending(true)
    setError('')
    setNotice('')
    try {
      await api(`${path}/${selectedId}/active-character`, 'PUT', { characterId: next })
      if (!alive.current) return
      recordsGeneration.current += 1
      setRecords(current => current?.sessionId === selectedId
        ? { ...current, rows: current.rows.map(item => ({ ...item, activeForChecks: item.characterId === next })) } : current)
      if (governance) setRefresh(current => current + 1)
    } catch (cause) { if (alive.current) setError(describeError(cause)) }
    finally { if (alive.current) setPending(false) }
  }

  async function replaceDraft() {
    if (pending || sessionId === null || characterId === null || !system) return
    setPending(true)
    setError('')
    try {
      const latest = await api<PlayCharacter[]>(`${path}/${sessionId}/characters`)
      if (!alive.current) return
      recordsGeneration.current += 1
      const latestRecord = latest.find(item => item.characterId === characterId)
      const initial = latestRecord ? editablePlayState(system, latestRecord.values, sheet) : sheet ? initialPlayState(system, sheet) : {}
      setRecords({ sessionId, rows: latest })
      setDrafts(current => ({ ...current, [draftKey]: { revision: latestRecord?.revision ?? 0, values: { ...initial }, savedValues: { ...initial } } }))
      setNotice('已用最新保存的状态替换此角色的草稿。')
    } catch (cause) { if (alive.current) setError(describeError(cause)) }
    finally { if (alive.current) setPending(false) }
  }

  async function carryPrevious() {
    if (pending || !previousSession || characterId === null || !draft || !system) return
    setPending(true)
    setError('')
    setNotice('')
    try {
      const previous = await api<PlayCharacter[]>(`${path}/${previousSession.id}/characters`)
      if (!alive.current) return
      const previousCharacter = previous.find(item => item.characterId === characterId)
      if (!previousCharacter) {
        setError('上一场没有保存此角色的状态，可直接填写本场状态。')
        return
      }
      setDrafts(current => {
        const draft = current[draftKey]
        const values = carryPlayState(system, previousCharacter.values, sheet, draft.values, draft.savedValues)
        return { ...current, [draftKey]: { ...draft, values } }
      })
      setNotice(`已沿用 ${sessionTime(previousSession.startedAt)} 场次的状态，请核对并保存。`)
    } catch (cause) { if (alive.current) setError(describeError(cause)) }
    finally { if (alive.current) setPending(false) }
  }

  return <section className="campaign-play-sessions" aria-label={isHost ? '场次管理' : '场次角色状态'}>
    <h3>{isHost ? '场次管理' : '场次角色状态'}</h3>
    {!isHost && <p className="muted">场次资源按团和角色分别记录。{ruleSystem === 'COC7' && 'CoC 新场次沿用这名角色在本团最近保存的状态，首次出场从人物卡预填。'}暂停跑团会保留场次。</p>}
    <ErrorText error={error} />
    {notice && <p role="status">{notice}</p>}
    <div className="campaign-actions">
      <button type="button" className="button subtle" disabled={pending} onClick={() => setRefresh(current => current + 1)}>刷新场次</button>
      {canManage && sessions && !openSession && <button type="button" className="button primary" disabled={pending || !started} onClick={() => void changeSession('start')}>开始新场次</button>}
      {canManage && openSession && <button type="button" className="button subtle" disabled={pending} onClick={() => setConfirmEnd({ ...openSession })}>结束当前场次</button>}
    </div>
    {canManage && !started && !openSession && <p className="muted">开始跑团后，主持或管理员可创建实际游戏场次。</p>}
    {confirmEnd && <div className="play-session-confirm" role="group" aria-label="确认结束场次">
      <p>结束 {sessionTime(confirmEnd.startedAt)} 开始的场次？结束后，状态将只读。请先保存需要保留的修改。</p>
      {Object.entries(drafts).some(([key, item]) => key.startsWith(`${confirmEnd.id}/`) && (item.revision === 0 || !sameValues(item.values, item.savedValues))) && <p className="form-error">本场还有未保存的草稿，结束后这些修改不会写入历史。</p>}
      <div className="campaign-actions"><button type="button" className="button primary" disabled={pending} onClick={() => void changeSession('end', confirmEnd.id)}>确认结束场次</button><button type="button" className="button subtle" disabled={pending} onClick={() => setConfirmEnd(null)}>继续本场</button></div>
    </div>}
    {!sessions && !error && <p className="muted" role="status">正在读取场次…</p>}
    {sessions?.length === 0 && <p className="muted">{isHost ? '尚无场次。' : '尚无场次。由主持或管理员开始新场次后，即可选择角色卡记录状态。'}</p>}
    {!!sessions?.length && <>
      <Field label="查看场次"><select value={sessionId ?? ''} disabled={pending} onChange={event => {
        setSessionId(Number(event.target.value))
        setCharacterId(null)
        setError('')
        setNotice('')
      }}>
        {sessions.map(item => <option key={item.id} value={item.id}>{item.endedAt ? '历史 · ' : '进行中 · '}{sessionTime(item.startedAt)}</option>)}
      </select></Field>
      {selectedSession?.endedAt && <p className="muted">本场已于 {sessionTime(selectedSession.endedAt)} 结束。{!isHost && '以下为已保存的历史状态。'}</p>}
      {!isHost && showGrowth && selectedSession && <CampaignSkillMarks marks={skillMarks} sessionId={selectedSession.id} ended={readOnly} />}
      {canManage && extendedCoc && showGrowth && selectedSession && <KeeperSkillMarks key={selectedSession.id}
        path={`${path}/${selectedSession.id}/skill-marks`} revision={revision + refresh} onChanged={() => setRefresh(value => value + 1)} />}
      {!isHost && !rows && !error && <p className="muted" role="status">正在读取本场角色状态…</p>}
      {!isHost && rows && cards && <>
        {binding ? <p><strong>本场出场角色</strong>　{binding.name} · v{binding.revision}</p>
        : <Field label={readOnly ? '本场角色' : '选择本场使用的角色卡'}><select value={characterId !== null && choices.some(item => item.id === characterId) ? characterId : ''} disabled={pending} onChange={event => {
          setCharacterId(event.target.value ? Number(event.target.value) : null)
          setError('')
          setNotice('')
        }}>
          <option value="">选择角色卡</option>{choices.map(item => <option key={item.id} value={item.id}>{item.name}{rows.some(row => row.characterId === item.id) ? ' · 已保存状态' : ''}</option>)}
        </select></Field>}
        {!choices.length && <p className="muted">{readOnly ? '你在本场没有保存角色状态。' : '你还没有可用的角色卡，请先在「我的角色卡」创建 COC 7 版或 DND 2024 角色。'}</p>}
        {!readOnly && ruleSystem && <>
          {binding ? <p className="muted">{activeCheck ? '本团检定采用已选卡面版本。' : '保存本场状态后即可使用出场角色检定。'} 生命等场次资源仍可更新。</p>
          : <Field label="我的当前检定角色"><select value={activeCheck?.characterId ?? ''} disabled={pending || !checkCards.length}
            onChange={event => void selectCheckCharacter(event.target.value ? Number(event.target.value) : null)}>
            <option value="">未选择</option>
            {checkCards.map(item => <option key={item.characterId} value={item.characterId}>{item.name}</option>)}
          </select></Field>}
          {!binding && !checkCards.length && <p className="muted">请先保存一张符合本团规则的角色卡的本场状态。</p>}
          {activeCheck && <PlayCharacterChecks path={`${path}/${sessionId}/characters/${activeCheck.characterId}/checks`}
            stateRevision={activeCheck.revision} campaignRevision={revision} />}
        </>}
        {!readOnly && card && onEditCard && <div className="campaign-actions">
          <button type="button" className="button subtle" onClick={event => onEditCard(card.id, event.currentTarget)}>{binding ? '编辑卡库中的角色卡' : '编辑角色卡'}</button>
        </div>}
        {system && values && (!readOnly || record) && <form className="play-state-form" onSubmit={event => void save(event)}>
          <p><strong>{binding?.name ?? record?.name ?? card?.name}</strong> · {system === 'COC7' ? 'COC 7 版' : 'DND 2024'}{!readOnly && dirty ? ' · 未保存' : ''}</p>
          {conflict && <div className="play-session-confirm"><p role="alert">服务器上的状态已更新，你的草稿仍保留。核对后可用最新状态替换草稿。</p><button type="button" className="button subtle" disabled={pending} onClick={() => void replaceDraft()}>用最新状态替换草稿</button></div>}
          {!readOnly && system !== 'COC7' && draft?.revision === 0 && previousSession && <div className="campaign-actions"><button type="button" className="button subtle" disabled={pending} onClick={() => void carryPrevious()}>沿用上一场状态</button></div>}
          {!readOnly && draft?.revision === 0 && card?.legacyPlayState && Object.keys(card.legacyPlayState).length > 0 && <div className="play-session-legacy">
            <p className="muted">旧卡保存过历史状态。确认适用于本场后，可手动填入。</p><button type="button" className="button subtle" disabled={pending} onClick={() => {
              const legacy = card.legacyPlayState!
              setDrafts(current => {
                const draft = current[draftKey]
                const values = carryPlayState(system, legacy, sheet, draft.values, draft.values)
                if (system === 'COC7' && !extendedCoc && legacy.san_session_start) values.san_session_start = values.san_day_start
                return { ...current, [draftKey]: { ...draft, values } }
              })
              setNotice('已填入旧卡状态，请核对并保存本场状态。')
            }}>填入旧卡状态</button>
          </div>}
          <fieldset className="play-state-fields" disabled={pending}>
            <legend>{readOnly ? '已保存状态' : '本场状态'}</legend>
            {fields.map(field => <div className={field.kind === 'textarea' ? 'play-state-long-field' : undefined} key={field.key}>
              {readOnly ? <div className="play-state-value"><span>{field.label}</span><p>{field.kind === 'select' ? field.options?.find(option => option.value === values[field.key])?.label ?? values[field.key] ?? '—' : values[field.key] || '—'}</p></div> : <Field label={field.label}>
                {field.kind === 'select' ? <select value={values[field.key] ?? ''} onChange={event => update(field.key, event.target.value)}>{field.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                  : field.kind === 'textarea' ? <textarea value={values[field.key] ?? ''} rows={3} maxLength={4000} onChange={event => update(field.key, event.target.value)} />
                    : <input type={field.kind === 'number' ? 'number' : 'text'} value={values[field.key] ?? ''} min={field.min} max={field.max} step={field.kind === 'number' ? field.key === 'cash_current' ? 0.01 : 1 : undefined} maxLength={4000} onChange={event => update(field.key, event.target.value)} />}
              </Field>}
            </div>)}
          </fieldset>
          {!readOnly && extendedCoc && system === 'COC7' && <div>
            <p className="muted">请按实际损失填写本游戏日累计值，恢复理智时保留已累计的损失。守秘人宣布进入下一游戏日后，可用当前理智重设基线并将累计损失归零。旧记录缺少累计值时请按跑团记录核对。</p>
            {Number(values.san_day_start) > 0 && Number(values.san_day_loss) * 5 >= Number(values.san_day_start) && <p role="status">本游戏日累计理智损失已达到日初理智的五分之一，按不定期失常处理。</p>}
            <button type="button" className="button subtle" disabled={pending || !values.san_current} onClick={() => {
              update('san_day_start', values.san_current)
              update('san_day_loss', '0')
            }}>开始新游戏日</button>
          </div>}
          {!readOnly && <button type="submit" className="button primary" disabled={pending || conflict}>{pending ? '处理中…' : '保存本场状态'}</button>}
        </form>}
      </>}
    </>}
  </section>
}
