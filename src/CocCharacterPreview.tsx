import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { CocAttributeRadar } from './CocAttributeRadar'
import type { CocDetailReaderField, CocDetailReaderGroup } from './CocCardDetails'
import { CocPackUsageBadge } from './CocPackUsage'
import { cocCardNumber, cocCharacterSheet } from './cocCharacterSheet'
import type { SheetValues } from './characterSheetTypes'
import './CocCharacterPreview.css'

export type CocPreviewMode = 'owner' | 'preview' | 'shared'

export interface CocReaderSkill {
  key: string
  label: string
  career: boolean
  base: number
  job?: number
  interest: number
  growth?: number
  total: number
}

interface PreviewProps {
  mode: CocPreviewMode
  name: string
  values: SheetValues
  portrait?: string
  navigation?: ReactNode
  actions?: ReactNode
  headingRef?: Ref<HTMLHeadingElement>
  profile: CocDetailReaderField[]
  skills: CocReaderSkill[]
  skillNotes?: string
  jobSpent: number
  interestSpent: number
  interestBudget?: number | string
  records: CocDetailReaderGroup[]
  packUsageCounts: { BORROWED: number; DIRECT: number }
}

const mobileSections = [
  ['overview', '概览'], ['skills', '技能'], ['equipment', '装备'], ['story', '经历'],
] as const
const desktopSections = [
  ['overview', '概览'], ['attributes', '基础属性'], ['skills', '技能表'], ['records', '装备与经历'],
] as const
const skillFilters = [['all', '全部'], ['career', '本职'], ['allocated', '已加点']] as const
const initialSkillCount = 6
const [, attributes, resources] = cocCharacterSheet.sections

export function cocReaderSkillAllocated(row: CocReaderSkill) {
  return (row.job ?? 0) > 0 || row.interest > 0 || (row.growth ?? 0) > 0
}

export function CocReaderFields({ fields, className = 'personal-card-reader-fields' }: {
  fields: CocDetailReaderField[]; className?: string
}) {
  return <dl className={className}>
    {fields.map((field, index) => <div key={`${field.label}-${index}`} data-long={
      field.label === '职业备注' || field.value.length > 44 || field.value.includes('\n')}>
      <dt>{field.label} {field.packUsage && <CocPackUsageBadge usage={field.packUsage} />}</dt><dd>{field.value}</dd>
    </div>)}
  </dl>
}

export function CocReadSkillTable({ skills }: { skills: CocReaderSkill[] }) {
  return <table className="coc-skill-table">
    <thead><tr>{['技能', '基础', '职业', '兴趣', '成长', '全值', '半值', '五分之一'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{skills.map(row => <tr key={row.key}>
      <th scope="row">{row.label}{row.career && <small>本职</small>}</th>
      <td>{row.base}</td><td>{row.job ?? '—'}</td><td>{row.interest}</td><td>{row.growth ?? '—'}</td>
      <td className="coc-skill-total">{row.total}</td><td>{Math.floor(row.total / 2)}</td><td>{Math.floor(row.total / 5)}</td>
    </tr>)}</tbody>
  </table>
}

function mobileSkillRow(row: CocReaderSkill) {
  const values = [['基础', row.base], ['职业', row.job], ['兴趣', row.interest], ['成长', row.growth]] as const
  return <details key={row.key} className="coc-preview-skill-row">
    <summary className="coc-preview-skill-grid">
      <span className="coc-preview-skill-name">{row.label}{row.career && <small>本职</small>}</span>
      <strong><span className="coc-preview-sr">全值 </span>{row.total}</strong>
      <span><span className="coc-preview-sr">半值 </span>{Math.floor(row.total / 2)}</span>
      <span><span className="coc-preview-sr">五分之一 </span>{Math.floor(row.total / 5)}</span>
      <ChevronDown size={16} aria-hidden="true" />
    </summary>
    <dl className="coc-preview-skill-breakdown">
      {values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}
    </dl>
  </details>
}

function CocPreviewSkills({ rows, jobSpent, jobBudget, interestSpent, interestBudget, notes, id }: {
  rows: CocReaderSkill[]; jobSpent: number; jobBudget?: string; interestSpent: number
  interestBudget?: number | string; notes?: string; id: string
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<(typeof skillFilters)[number][0]>('all')
  const [showAll, setShowAll] = useState(false)
  const needle = query.trim().normalize('NFKC').toLowerCase()
  const matching = rows.filter(row => (!needle || row.label.normalize('NFKC').toLowerCase().includes(needle))
    && (filter !== 'career' || row.career)
    && (filter !== 'allocated' || cocReaderSkillAllocated(row)))
  const visible = showAll ? matching : matching.slice(0, initialSkillCount)

  return <section id={id} data-preview-section="skills" className="coc-preview-panel" tabIndex={-1} aria-labelledby={id + '-title'}>
    <div className="coc-preview-section-heading">
      <h2 id={id + '-title'}>技能表</h2>
      <div className="coc-preview-skill-budgets">
        <span>职业点 {jobSpent} / {jobBudget?.trim() || '—'}</span>
        <span>兴趣点 {interestSpent} / {interestBudget ?? '—'}</span>
      </div>
    </div>
    {rows.length > 0 && <div className="coc-preview-skill-tools">
      <label className="coc-preview-skill-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" aria-label="搜索技能或专长" placeholder="搜索技能或专长" value={query}
          onChange={event => { setQuery(event.target.value); setShowAll(false) }} />
      </label>
      <div className="coc-preview-skill-filters" role="group" aria-label="筛选技能">
        {skillFilters.map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key}
          onClick={() => { setFilter(key); setShowAll(false) }}>{label}</button>)}
      </div>
    </div>}
    {visible.length > 0 ? <>
      <div id={`${id}-rows`}>
        <div className="coc-preview-desktop-skills"><CocReadSkillTable skills={visible} /></div>
        <div className="coc-preview-mobile-skills">
          <div className="coc-preview-skill-grid coc-preview-skill-labels" aria-hidden="true">
            <span>技能</span><span>全值</span><span>半值</span><span>五分之一</span>
          </div>
          {visible.map(mobileSkillRow)}
        </div>
      </div>
      {matching.length > initialSkillCount && <div className="coc-preview-more-skills">
        <button type="button" className="button subtle" aria-expanded={showAll} aria-controls={`${id}-rows`} onClick={() => {
          setShowAll(!showAll)
          if (showAll) {
            requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }))
          }
        }}>{showAll ? '收起技能' : '查看全部技能'}</button>
      </div>}
    </> : <p className="coc-preview-muted" role="status">{rows.length ? '没有匹配的技能。' : '没有已记录的技能。'}</p>}
    {notes?.trim() && <CocReaderFields className="coc-preview-fields" fields={[{ label: '其他技能备注', value: notes }]} />}
  </section>
}

function CocPreviewRecords({ id, section, title, groups }: {
  id: string; section: 'equipment' | 'story'; title: string; groups: CocDetailReaderGroup[]
}) {
  const summary = groups[0]?.title === title ? groups[0] : undefined
  const extra = summary ? groups.slice(1) : groups
  return <section className="coc-preview-panel" id={id} data-preview-section={section} aria-labelledby={id + '-title'}>
    <h2 id={id + '-title'}>{title}</h2>
    {summary && <CocReaderFields fields={summary.fields} className="coc-preview-fields coc-preview-record-fields" />}
    {extra.map(group => <details className="coc-preview-record" key={group.title}>
      <summary>{group.title}<ChevronDown size={16} aria-hidden="true" /></summary>
      <CocReaderFields fields={group.fields} className="coc-preview-fields coc-preview-record-fields" />
    </details>)}
    {!groups.length && <p className="coc-preview-muted">未记录</p>}
  </section>
}

export function CocCharacterPreview({ mode, name, values, portrait, navigation, actions, headingRef, profile, skills,
  skillNotes, jobSpent, interestSpent, interestBudget, records, packUsageCounts }: PreviewProps) {
  const id = useId()
  const tabs = useRef<HTMLDivElement>(null)
  const [mobileSection, setMobileSection] = useState<(typeof mobileSections)[number][0]>('overview')
  const [desktopSection, setDesktopSection] = useState<(typeof desktopSections)[number][0]>('overview')
  const [failedPortrait, setFailedPortrait] = useState<string>()
  const metrics = cocCharacterSheet.metrics(values)
  const metricValue = (label: string) => metrics.find(metric => metric.label === label)?.value || '—'
  const quickMetrics = [
    ['生命 HP', '生命上限 HP'], ['理智 SAN', '建卡初始理智 SAN'], ['魔法 MP', '魔法上限 MP'], ['移动 MOV', '移动率 MOV'],
  ]
  const secondary = [
    ...resources.fields.filter(field => values[field.key]?.trim()).map(field => ({ label: field.label, value: values[field.key] })),
    ...metrics.filter(metric => metric.value && !quickMetrics.some(([, label]) => metric.label === label)),
  ]
  const heroName = name.trim() || '未命名调查员'
  const identity = [values.occupation?.trim(), values.era?.trim()].filter(Boolean).join(' · ')

  function selectMobile(section: (typeof mobileSections)[number][0]) {
    const anchor = tabs.current
    setMobileSection(section)
    if (anchor && anchor.getBoundingClientRect().top < 0) {
      requestAnimationFrame(() => anchor.scrollIntoView({ block: 'start' }))
    }
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, current: number) {
    const last = mobileSections.length - 1
    const next = { ArrowLeft: current ? current - 1 : last, ArrowRight: current === last ? 0 : current + 1, Home: 0, End: last }[event.key]
    if (next === undefined) return
    event.preventDefault()
    selectMobile(mobileSections[next][0])
    document.getElementById(`${id}-tab-${mobileSections[next][0]}`)?.focus({ preventScroll: true })
  }

  return <article className="coc-preview" data-mobile-section={mobileSection}>
    <div className="coc-preview-toolbar">
      <nav className="coc-preview-toolbar-actions" aria-label="角色卡导航">{navigation}</nav>
      <p className="coc-preview-badge">{mode === 'preview' ? '访客预览' : '只读角色卡'}</p>
    </div>
    <header className="coc-preview-hero">
      <div className="coc-preview-identity">
        {portrait && portrait !== failedPortrait ? <img className="coc-preview-portrait" src={portrait} alt="调查员画像"
          onError={() => setFailedPortrait(portrait)} /> : <span className="coc-preview-portrait" aria-hidden="true">{Array.from(heroName)[0]}</span>}
        <div>
          <p className="coc-preview-rules">克苏鲁的呼唤 · 第七版</p>
          <h1 tabIndex={headingRef ? -1 : undefined} ref={headingRef}>{heroName}</h1>
          {identity && <p>{identity}</p>}
        </div>
      </div>
      {(mode === 'preview' || actions) && <div className="coc-preview-hero-footer">
        {mode === 'preview' && <p>预览的是上次保存的角色卡</p>}
        {actions}
      </div>}
    </header>
    <div className="coc-preview-tabs-anchor" ref={tabs} />
    <div className="coc-preview-mobile-nav" role="tablist" aria-label="角色卡分区">
      {mobileSections.map(([key, label], index) => <button key={key} id={`${id}-tab-${key}`} type="button" role="tab"
        aria-selected={mobileSection === key} aria-controls={`${id}-${key}`} tabIndex={mobileSection === key ? 0 : -1}
        onClick={() => selectMobile(key)} onKeyDown={event => handleTabKey(event, index)}>{label}</button>)}
    </div>
    <div className="coc-preview-layout">
      <nav className="coc-preview-desktop-nav" aria-label="角色卡分区">
        <p>角色卡分区</p>
        {desktopSections.map(([key, label]) => <button type="button" key={key} aria-current={desktopSection === key ? 'location' : undefined}
          onClick={() => {
            const target = document.getElementById(`${id}-${key}`)
            setDesktopSection(key)
            target?.focus({ preventScroll: true })
            target?.scrollIntoView({ block: 'start' })
          }}>{label}</button>)}
      </nav>
      <div className="coc-preview-sections">
        <div id={`${id}-overview`} data-preview-section="overview" className="coc-preview-overview" tabIndex={-1}>
          <dl className="coc-preview-metrics" aria-label="建卡关键数值">
            {quickMetrics.map(([label, full]) => <div key={label}><dt aria-label={full} title={full}>{label}</dt><dd>{metricValue(full)}</dd></div>)}
          </dl>
          {profile.length > 0 && <section className="coc-preview-panel" aria-labelledby={id + '-profile-title'}>
            <h2 id={id + '-profile-title'}>基础信息</h2>
            <CocReaderFields className="coc-preview-fields" fields={profile} />
          </section>}
          <section id={`${id}-attributes`} className="coc-preview-panel" tabIndex={-1} aria-labelledby={id + '-attributes-title'}>
            <div className="coc-preview-section-heading">
              <h2 id={id + '-attributes-title'}>基础属性</h2><span className="coc-preview-muted">全值 · 半值 / 五分之一</span>
            </div>
            <div className="coc-preview-attributes">
              <dl className="coc-preview-ability-values">
                {attributes.fields.map(field => {
                  const score = cocCardNumber(values[field.key], field.min, field.max)
                  return <div key={field.key}><dt>{field.label}</dt><dd>
                    <strong>{values[field.key]?.trim() || '—'}</strong>
                    {score === undefined ? values[field.key]?.trim() && <small>{field.detail?.(values)}</small>
                      : <small>{Math.floor(score / 2)} / {Math.floor(score / 5)}</small>}
                  </dd></div>
                })}
              </dl>
              <CocAttributeRadar values={values} />
              {secondary.length > 0 && <CocReaderFields className="coc-preview-secondary" fields={secondary} />}
            </div>
          </section>
        </div>
        <CocPreviewSkills id={`${id}-skills`} rows={skills} notes={skillNotes}
          jobSpent={jobSpent} jobBudget={values.occupation_points} interestSpent={interestSpent} interestBudget={interestBudget} />
        <div className="coc-preview-records" id={`${id}-records`} tabIndex={-1}>
          <CocPreviewRecords id={`${id}-equipment`} section="equipment" title="装备与资产" groups={records.filter(group => group.section === 'equipment')} />
          <CocPreviewRecords id={`${id}-story`} section="story" title="背景与经历" groups={records.filter(group => group.section === 'story')} />
        </div>
        {(packUsageCounts.BORROWED > 0 || packUsageCounts.DIRECT > 0) &&
          <div className="coc-pack-review-summary coc-preview-muted" aria-label="扩展包条目使用方式">
            <CocPackUsageBadge usage="BORROWED" /> <span>{packUsageCounts.BORROWED} 条</span>
            <CocPackUsageBadge usage="DIRECT" /> <span>{packUsageCounts.DIRECT} 条</span>
          </div>}
      </div>
    </div>
  </article>
}
