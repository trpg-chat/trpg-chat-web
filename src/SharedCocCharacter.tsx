import { useEffect, useId, useLayoutEffect, useState, type ReactNode, type Ref } from 'react'
import { ArrowLeft, CircleAlert } from 'lucide-react'
import { api, ApiError, describeError } from './api'
import { CocAttributeRadar } from './CocAttributeRadar'
import { cocDetailReaderGroups, cocKeyConnection, type CocDetailReaderField, type CocDetailReaderGroup } from './CocCardDetails'
import { CocCharacterPreview, CocReaderFields, CocReadSkillTable, cocReaderSkillAllocated, type CocPreviewMode } from './CocCharacterPreview'
import { CocPackUsageBadge } from './CocPackUsage'
import { calculateCocDerivedValues, cocCharacterSheet, cocPortraitMaxLength } from './cocCharacterSheet'
import { cocSkillTotal, customSkillsField, interestBudgetField, occupationPresetField, presetInterestField, readCocCustomSkills } from './cocCustomSkills'
import { useCocOccupations } from './cocOccupationCache'
import { cocOccupationAttributeChoices, cocOccupationAttributeField, cocOccupationExpression, cocOccupationFormulaAttributes, cocOccupationFormulaField, findCocOccupation, readCocOccupationFormula } from './cocOccupationLibrary'
import { cocSkillPartsField, cocSkillRows, getCocSkillBase, cocProficiencies, isCocRifleRow, readCocSkillPoints, readRecordedCocSkillParts, rifleName, writeCocSkillPoints } from './cocSkillPoints'
import { isCocCareerSkill } from './CocSkillTable'
import type { SheetSection, SheetValues } from './characterSheetTypes'
import { ErrorText } from './ui'

interface SharedCard {
  name: string
  data: SheetValues
}

const sharePath = '/characters/shared'
const tokenFormat = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/

export function sharedCharacterFromUrl() {
  return window.location.pathname === sharePath ? window.location.hash.slice(1) : null
}

function shareLink(token: string) {
  const url = new URL(sharePath, window.location.origin)
  url.hash = token
  return url.href
}

export function CocShareControls({ id, initialToken, onPreview }: {
  id?: number
  initialToken?: string | null
  onPreview: () => void
}) {
  const [token, setToken] = useState(initialToken)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const heading = useId()

  async function toggle() {
    setPending(true)
    setError('')
    setNotice('')
    try {
      const result = await api<{ token: string | null }>(`/characters/${id}/share`, 'PUT', { enabled: !token })
      setToken(result.token)
      if (!result.token) setNotice('已关闭分享，原链接已失效。')
    } catch (cause) {
      setError(describeError(cause))
    } finally {
      setPending(false)
    }
  }

  async function copy() {
    if (!token) return
    try {
      await navigator.clipboard.writeText(shareLink(token))
      setNotice('已复制分享链接。')
    } catch {
      setNotice('请选中链接后手动复制。')
    }
  }

  return <aside className="personal-card-panel" aria-labelledby={heading}>
    <h4 id={heading}>分享给其他玩家</h4>
    <p className="personal-card-share-status">{token ? '链接分享已开启' : '仅自己可见'}</p>
    <p className="muted">{id ? '已登录且持链接的玩家可查看已保存的人物卡。'
      : '保存角色卡后，即可预览访客页面并开启分享。'}</p>
    {token && <input aria-label="角色卡分享链接" readOnly value={shareLink(token)} onFocus={event => event.target.select()} />}
    {id && <div className="personal-card-actions">
      <button type="button" className="button subtle" onClick={onPreview}>预览访客页面</button>
      {token && <button type="button" className="button primary" onClick={() => void copy()}>复制链接</button>}
      <button type="button" className={`button ${token ? 'subtle' : 'primary'}`} disabled={pending}
        onClick={() => void toggle()}>{pending ? '处理中…' : token ? '关闭分享' : '开启链接分享'}</button>
    </div>}
    {notice && <p role="status">{notice}</p>}
    <ErrorText error={error} />
  </aside>
}

function savedFields(section: SheetSection, data: SheetValues, withDetail = false) {
  return section.fields.flatMap(field => {
    const value = data[field.key]
    const detail = withDetail && field.detail?.(data)
    return value?.trim() ? [{ label: field.label, value: detail ? `${value} · ${detail}` : field.options?.find(option => option.value === value)?.label ?? value }] : []
  })
}

export function CocCharacterReader({ card, collapsible = false, actions, headingRef, mode, navigation }: {
  card: SharedCard; collapsible?: boolean; actions?: ReactNode; headingRef?: Ref<HTMLHeadingElement>
  mode?: CocPreviewMode; navigation?: ReactNode
}) {
  const prefix = useId()
  const { name, data } = card
  const custom = readCocCustomSkills(data[customSkillsField])
  const [profile, attributes, resources, ...sections] = cocCharacterSheet.sections
  const [equipment, background] = sections.slice(-2)
  const preset = data[occupationPresetField]
  const catalog = useCocOccupations(Boolean(preset && preset !== 'custom'))
  const occupation = findCocOccupation(preset, catalog.occupations)
  const formula = !preset || preset === 'custom' ? readCocOccupationFormula(data[cocOccupationFormulaField])
    .filter(term => term.attribute && term.multiplier !== '')
    .map(term => `${cocOccupationFormulaAttributes.find(attribute => attribute.key === term.attribute)?.label ?? term.attribute} × ${term.multiplier}`)
    .join(' ＋ ') : ''
  const points = readCocSkillPoints(data)
  const totals = writeCocSkillPoints(data, points, false)
  const derived = calculateCocDerivedValues(totals)
  const recorded = readRecordedCocSkillParts(data[cocSkillPartsField])
  const groupsBySkill = cocProficiencies(data, points)
  const skills = cocSkillRows.flatMap(row => {
    const proficiency = groupsBySkill.get(row.key)
    if (proficiency && proficiency.source !== row.key) return []
    const fixed = proficiency?.fixed && cocSkillRows.find(skill => skill.key === proficiency.fixed)
    const specialty = row.specialty ? data[row.specialty]?.trim() : ''
    const total = Number(totals[row.key])
    if (!Number.isSafeInteger(total) || total < 0) return []
    const [job, growth] = points.parts[row.key]
    const unknownBreakdown = !Object.hasOwn(recorded, row.key) && (job > 0 || growth > 0)
    const career = isCocCareerSkill(row, occupation, data) || !unknownBreakdown && job > 0
    return [{ key: row.key, label: fixed ? fixed.label : isCocRifleRow(row, data) ? `射击：${rifleName}` : specialty ? `${row.label}：${specialty}` : row.specialty ? row.workbookLabel.replace(/[:：]$/, '') : row.label,
      career, base: points.bases[row.key] ?? getCocSkillBase(row, data), job: unknownBreakdown ? undefined : job,
      interest: points.interest[row.key] ?? 0, growth: unknownBreakdown ? undefined : growth, total }]
  })
  const skillRows = [...skills, ...custom.map(skill => ({
    key: `custom-${skill.id}`, label: skill.name, career: skill.career, base: skill.base,
    job: skill.occupation, interest: skill.interest, growth: skill.growth ?? 0, total: cocSkillTotal(skill),
  }))].sort((left, right) => Number(right.career) - Number(left.career))
  const jobSpent = skillRows.reduce((sum, row) => sum + (row.job ?? 0), 0)
  const interestSpent = skillRows.reduce((sum, row) => sum + row.interest, Number(data[presetInterestField]) || 0)
  const interestBudget = data[interestBudgetField] || derived.interestPoints
  const portrait = data.portrait?.length <= cocPortraitMaxLength && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(data.portrait)
  const profileFields = [
    ...savedFields(profile, { ...data, occupation: '', era: '', occupation_points: mode ? '' : data.occupation_points }),
    ...(occupation || formula ? [{ label: '职业点数公式', value: occupation && mode ? cocOccupationExpression(occupation, data) : occupation?.terms ?? formula }] : []),
    ...(occupation && cocOccupationAttributeChoices(occupation).includes(data[cocOccupationAttributeField])
      ? [{ label: '职业点公式选用的属性', value: data[cocOccupationAttributeField].toUpperCase() }] : []),
    ...(occupation ? [{ label: '职业信用评级范围', value: occupation.credit.join('–') }] : []),
    ...(data.occupation_notes?.trim() ? [{ label: '职业备注', value: data.occupation_notes }] : []),
  ]
  const records: CocDetailReaderGroup[] = [
    { title: '装备与资产', section: 'equipment', fields: savedFields(equipment, data) },
    { title: background.title, section: 'story', fields: savedFields(background, { ...data, key_connection: cocKeyConnection(data) }) },
    ...cocDetailReaderGroups(data),
  ]
  const groups: { title: string; fields: CocDetailReaderField[] }[] = [
    { title: '基础信息', fields: profileFields },
    { title: attributes.title, fields: [
      ...savedFields(attributes, data, true), ...savedFields(resources, data), ...cocCharacterSheet.metrics(totals).filter(metric => metric.value),
    ] },
    { title: '技能表', fields: data.additional_skills ? [{ label: '其他技能备注', value: data.additional_skills }] : [] },
    ...records,
  ].filter(group => group.fields.length > 0 || group.title === '技能表' && skillRows.length > 0)
  const packUsageCounts = { BORROWED: 0, DIRECT: 0 }
  for (const group of groups) for (const field of group.fields) {
    if (field.packUsage) packUsageCounts[field.packUsage] += 1
  }

  if (mode) {
    const equipmentFields = records[0].fields
    const summary = records.find(group => group.section === 'equipment' && group.title === '补充装备与资产')
    const financeLabels = new Set(['生活水平', '货币单位'])
    if (summary) equipmentFields.unshift(...summary.fields.filter(field => financeLabels.has(field.label)))
    if (summary) summary.fields = summary.fields.filter(field => !financeLabels.has(field.label))
    if (totals.credit_rating?.trim()) equipmentFields.unshift({ label: '信用评级', value: `${totals.credit_rating}%` })
    const previewSkills = [...skillRows].sort((left, right) => Number(right.career) - Number(left.career)
      || Number(cocReaderSkillAllocated(right)) - Number(cocReaderSkillAllocated(left)) || right.total - left.total)
    return <CocCharacterPreview mode={mode} name={name} values={totals} portrait={portrait ? data.portrait : undefined}
      navigation={navigation} actions={actions} headingRef={headingRef} profile={profileFields} skills={previewSkills}
      skillNotes={data.additional_skills} jobSpent={jobSpent} interestSpent={interestSpent} interestBudget={interestBudget}
      records={records.filter(group => group.fields.length)} packUsageCounts={packUsageCounts} />
  }

  return <article className="personal-card-library coc-reader">
    {(packUsageCounts.BORROWED > 0 || packUsageCounts.DIRECT > 0) && <div className="coc-pack-review-summary" aria-label="扩展包条目使用方式">
      <CocPackUsageBadge usage="BORROWED" /> <span>{packUsageCounts.BORROWED} 条</span>
      <CocPackUsageBadge usage="DIRECT" /> <span>{packUsageCounts.DIRECT} 条</span>
    </div>}
    {!collapsible && <header className="character-page-heading">
      <p className="muted">CoC 第七版调查员 · 只读</p>
      {portrait && <img className="coc-reader-portrait" src={data.portrait} alt="调查员画像" />}
      <h1 tabIndex={headingRef ? -1 : undefined} ref={headingRef}>{name}</h1>
      {(data.occupation || data.era) && <p>{[data.occupation, data.era].filter(Boolean).join(' · ')}</p>}
      {actions}
      <nav className="personal-card-actions coc-reader-nav" aria-label="角色卡分区">
        {groups.map((group, index) => <button className="button subtle" type="button" key={group.title} onClick={() => {
          const section = document.getElementById(`${prefix}-${index}`)
          section?.focus({ preventScroll: true })
          section?.scrollIntoView({ block: 'start' })
        }}>{group.title}</button>)}
      </nav>
    </header>}
    {groups.map((group, index) => {
      const content = <>
        {group.title === attributes.title && <CocAttributeRadar values={data} />}
        {group.title === '技能表' && <>
          <p className="coc-reader-point-summary">已记录职业点 {jobSpent} / {data.occupation_points || '—'}　兴趣点 {interestSpent} / {interestBudget ?? '—'}</p>
          <div className="coc-skill-scroll" tabIndex={0} role="region" aria-label="只读技能列表">
            <CocReadSkillTable skills={skillRows} />
          </div>
        </>}
        {group.fields.length > 0 && <CocReaderFields fields={group.fields} />}
      </>
      return collapsible
        ? <details className="transfer-section" key={group.title}>
            <summary>{group.title}</summary>
            <div>{content}</div>
          </details>
        : <section className="personal-card-panel" id={`${prefix}-${index}`}
            tabIndex={-1} key={group.title} aria-label={group.title}>
            <h2>{group.title}</h2>{content}
          </section>
    })}
  </article>
}

type SharedCardState = { kind: 'loading' } | { kind: 'unavailable' } | { kind: 'error'; message: string }
  | { kind: 'ready'; card: SharedCard }

export function SharedCocCharacter({ token }: { token: string }) {
  const validToken = tokenFormat.test(token)
  const [state, setState] = useState<SharedCardState>(() => ({ kind: validToken ? 'loading' : 'unavailable' }))
  const [attempt, setAttempt] = useState(0)

  useLayoutEffect(() => { window.scrollTo({ top: 0 }) }, [token])
  useEffect(() => {
    if (!validToken) return
    const request = new AbortController()
    api<SharedCard>('/characters/shared/read', 'POST', { token }, request.signal).then(result => {
      if (!request.signal.aborted) setState({ kind: 'ready', card: result })
    }, cause => {
      if (request.signal.aborted) return
      if (cause instanceof ApiError && cause.status === 404) setState({ kind: 'unavailable' })
      else setState({ kind: 'error', message: describeError(cause) })
    })
    return () => request.abort()
  }, [token, attempt, validToken])

  const title = state.kind === 'ready' ? state.card.name : '查看角色卡'
  useEffect(() => {
    const previous = document.title
    document.title = `${title} · TRPG Chat`
    return () => { document.title = previous }
  }, [title])

  const back = <a className="button subtle personal-card-back" href="/"><ArrowLeft size={16} aria-hidden="true" />返回营火</a>

  return <main className="character-page coc-shared-page">
    <div className="character-page-content">
      {state.kind === 'ready' ? <CocCharacterReader card={state.card} mode="shared" navigation={back} />
        : <>
          <div className="coc-preview-toolbar">{back}</div>
          <section className="coc-preview-panel coc-share-state" aria-labelledby="coc-share-heading">
            {state.kind === 'loading' ? <>
              <span className="loading-spinner" aria-hidden="true" />
              <h1 id="coc-share-heading" role="status">正在读取角色卡…</h1>
              <div className="coc-share-placeholder" aria-hidden="true"><i /><i /><i /></div>
            </> : <CircleAlert size={27} aria-hidden="true" />}
            {state.kind === 'unavailable' && <>
              <h1 id="coc-share-heading" role="status">分享链接不可用</h1>
              <p className="coc-preview-muted">链接可能已关闭或失效。可向分享者索取新的链接。</p>
            </>}
            {state.kind === 'error' && <>
              <h1 id="coc-share-heading">角色卡暂时无法读取</h1>
              <ErrorText error={state.message} />
              <button className="button subtle" type="button" onClick={() => {
                setState({ kind: 'loading' })
                setAttempt(current => current + 1)
              }}>重试</button>
            </>}
          </section>
        </>}
    </div>
  </main>
}
