import { useEffect, useId, useState } from 'react'
import { api, ApiError, describeError } from './api'
import { CocAttributeRadar } from './CocAttributeRadar'
import { cocDetailReaderGroups, cocPortraitMaxLength } from './CocCardDetails'
import { cocCharacterSheet } from './cocCharacterSheet'
import { cocSkillTotal, customSkillsField, readCocCustomSkills } from './cocCustomSkills'
import { cocSkillRows } from './cocSkillPoints'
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
    <p className="muted">{id ? '已登录且持链接的玩家可查看已保存的调查员资料、属性、技能、装备和背景。'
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

function savedFields(section: SheetSection, data: SheetValues) {
  const skills = section.title.endsWith('技能')
  return section.fields.flatMap(field => {
    const value = data[field.key]
    if (!value) return []
    const display = skills && field.kind === 'number' ? `${value}%` : value
    return [{ label: field.label, value: field.options?.find(option => option.value === value)?.label ?? display }]
  })
}

export function CocCharacterReader({ card }: { card: SharedCard }) {
  const prefix = useId()
  const { name, data } = card
  const custom = readCocCustomSkills(data[customSkillsField])
  const [profile, attributes, resources, ...sections] = cocCharacterSheet.sections
  const [equipment, background] = sections.slice(-2)
  const skills = cocSkillRows.flatMap(row => {
    const specialty = row.specialty ? data[row.specialty] : undefined
    const value = data[row.key]
    return value ? [{ label: specialty ? `${row.label}：${specialty}` : row.specialty ? row.workbookLabel.replace(/[:：]$/, '') : row.label, value: `${value}%` }] : []
  })
  const portrait = data.portrait?.length <= cocPortraitMaxLength && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(data.portrait)
  const groups = [
    { title: profile.title, fields: [
      ...savedFields(profile, { ...data, occupation: '', era: '' }),
      ...(data.occupation_notes ? [{ label: '职业备注', value: data.occupation_notes }] : []),
    ] },
    { title: attributes.title, fields: savedFields(attributes, data) },
    { title: resources.title, fields: [
      ...cocCharacterSheet.metrics(data).filter(metric => metric.value), ...savedFields(resources, data),
    ] },
    { title: '技能表', fields: [...skills, ...custom.map(skill => ({ label: skill.name, value: `${cocSkillTotal(skill)}%` })),
      ...(data.additional_skills ? [{ label: '其他技能备注', value: data.additional_skills }] : [])] },
    { title: equipment.title, fields: savedFields(equipment, data) },
    { title: background.title, fields: savedFields(background, data) },
    ...cocDetailReaderGroups(data),
  ].filter(group => group.fields.length > 0)

  return <article className="personal-card-library">
    <header className="character-page-heading">
      <p className="muted">CoC 第七版调查员 · 只读</p>
      {portrait && <img className="coc-reader-portrait" src={data.portrait} alt="调查员画像" />}
      <h1>{name}</h1>
      {(data.occupation || data.era) && <p>{[data.occupation, data.era].filter(Boolean).join(' · ')}</p>}
      <nav className="personal-card-actions coc-reader-nav" aria-label="角色卡分区">
        {groups.map((group, index) => <button className="button subtle" type="button" key={group.title} onClick={() => {
          const section = document.getElementById(`${prefix}-${index}`)
          section?.focus({ preventScroll: true })
          section?.scrollIntoView({ block: 'start' })
        }}>{group.title}</button>)}
      </nav>
    </header>
    {groups.map((group, index) => <section className="personal-card-panel" id={`${prefix}-${index}`}
      tabIndex={-1} key={group.title} aria-label={group.title}>
      <h2>{group.title}</h2>
      {group.title === attributes.title && <CocAttributeRadar values={data} />}
      <dl className="personal-card-reader-fields">
        {group.fields.map((field, fieldIndex) => <div key={`${field.label}-${fieldIndex}`}>
          <dt>{field.label}</dt><dd>{field.value}</dd>
        </div>)}
      </dl>
    </section>)}
  </article>
}

export function SharedCocCharacter({ token }: { token: string }) {
  const [card, setCard] = useState<SharedCard | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    if (!tokenFormat.test(token)) return
    const request = new AbortController()
    api<SharedCard>('/characters/shared/read', 'POST', { token }, request.signal).then(result => {
      if (!request.signal.aborted) setCard(result)
    }, cause => {
      if (request.signal.aborted) return
      if (cause instanceof ApiError && cause.status === 404) setUnavailable(true)
      else setError(describeError(cause))
    })
    return () => request.abort()
  }, [token, attempt])

  useEffect(() => {
    const title = document.title
    document.title = `${card?.name ?? '查看角色卡'} · TRPG Chat`
    return () => { document.title = title }
  }, [card])

  return <main className="character-page">
    <div className="character-page-content">
      <a className="button subtle personal-card-back" href="/">返回营火</a>
      {card ? <CocCharacterReader card={card} />
        : <header className="character-page-heading">
          <h1>查看角色卡</h1>
          {!tokenFormat.test(token) || unavailable ? <p role="status">角色卡分享链接无效或已关闭。</p>
            : error ? <><ErrorText error={error} /><button className="button subtle" type="button" onClick={() => {
              setError('')
              setAttempt(current => current + 1)
            }}>重试</button></> : <p role="status">正在读取角色卡…</p>}
        </header>}
    </div>
  </main>
}
