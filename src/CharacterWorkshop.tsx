import { useEffect, useRef, useState } from 'react'
import { api, describeError } from './api'
import { ActionForm, ErrorText, Field, formValue, Modal } from './ui'
import type { RuleCheck } from './DiceRoller'
import './CharacterWorkshop.css'

interface RuleField {
  label: string
  type: 'TEXT' | 'NUMBER'
}

interface Rule {
  id: number
  name: string
  description: string
  fields: RuleField[]
  checks?: RuleCheck[]
  copyAllowed: boolean
  sourceServerName: string | null
  revision: number
}

interface Sheet {
  id: number
  name: string
  ruleName: string
  fields: RuleField[]
  values: string[]
  revision: number
}

interface CopySource {
  id: number
  name: string
  description: string
  serverName: string
}

interface Workshop {
  rules: Rule[]
  sheets: Sheet[]
  copySources: CopySource[]
  canManage: boolean
}

type Page =
  | { kind: 'list' }
  | { kind: 'rule'; rule?: Rule }
  | { kind: 'copy' }
  | { kind: 'sheet'; sheet?: Sheet }

export function CharacterWorkshop({ serverId, ruleDice, close }: { serverId: number; ruleDice?: boolean; close: () => void }) {
  const path = `/servers/${serverId}/character-workshop`
  const [data, setData] = useState<Workshop | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [page, setPage] = useState<Page>({ kind: 'list' })
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const request = new AbortController()
    api<Workshop>(path, 'GET', undefined, request.signal).then(workshop => {
      if (!request.signal.aborted) setData(workshop)
    }).catch(cause => {
      if (!request.signal.aborted) setError(describeError(cause))
    })
    return () => request.abort()
  }, [path, revision])

  function returnToList(message = '') {
    setData(null)
    setError('')
    setNotice(message)
    setPage({ kind: 'list' })
    setRevision(current => current + 1)
  }

  return <Modal title="规则与人物卡" onClose={close}>
    <div className="character-workshop">
      {page.kind !== 'list' && <button type="button" className="button subtle" onClick={() => returnToList()}>返回列表</button>}
      {page.kind === 'rule' && <RuleForm path={path} rule={page.rule} ruleDice={ruleDice} done={() => returnToList('规则已保存')} />}
      {page.kind === 'copy' && data && <CopyForm path={path} sources={data.copySources} done={() => returnToList('规则已复制到当前服务器')} />}
      {page.kind === 'sheet' && data && <SheetForm path={path} rules={data.rules} sheet={page.sheet} done={() => returnToList('人物卡已保存')} />}
      {page.kind === 'list' && <>
        {notice && <p role="status">{notice}</p>}
        <ErrorText error={error} />
        {error && <button type="button" className="button subtle" onClick={() => returnToList()}>重试</button>}
        {!data && !error && !notice && <p className="muted" role="status">正在读取规则与人物卡…</p>}
        {data && <>
          <section>
            <h3>我的人物卡</h3>
            <div className="workshop-actions">
              <button type="button" className="button primary" disabled={!data.rules.length} onClick={() => setPage({ kind: 'sheet' })}>创建人物卡</button>
            </div>
            {!data.rules.length && <p className="muted">服务器添加规则后即可创建人物卡。</p>}
            {data.rules.length > 0 && !data.sheets.length && <p className="muted">你还没有人物卡。</p>}
            {data.sheets.map(sheet => <div className="workshop-item" key={sheet.id}>
              <div><strong>{sheet.name}</strong><p className="muted">{sheet.ruleName}</p></div>
              <button type="button" className="button subtle" aria-label={`编辑人物卡 ${sheet.name}`} onClick={() => setPage({ kind: 'sheet', sheet })}>编辑</button>
            </div>)}
          </section>
          <section>
            <h3>服务器规则</h3>
            {data.canManage && <div className="workshop-actions">
              <button type="button" className="button primary" onClick={() => setPage({ kind: 'rule' })}>创建规则</button>
              <button type="button" className="button subtle" onClick={() => setPage({ kind: 'copy' })}>从其他服务器复制</button>
            </div>}
            {!data.rules.length && <p className="muted">服务器还没有规则。</p>}
            {data.rules.map(rule => <div className="workshop-item" key={rule.id}>
              <details>
                <summary>{rule.name}</summary>
                {rule.sourceServerName && <p className="muted">复制自 {rule.sourceServerName}</p>}
                {rule.description && <p className="workshop-description">{rule.description}</p>}
                <ul>{rule.fields.map(field => <li key={field.label}>{field.label}（{field.type === 'NUMBER' ? '数字' : '文本'}）</li>)}</ul>
                {ruleDice && Boolean(rule.checks?.length) && <div className="workshop-check-summary"><h4>掷骰检定</h4>{rule.checks?.map(check => <div key={check.key}>
                  <strong>{check.label}</strong> <code>{check.key}</code>
                  <p><code>{check.formula}</code> · {check.comparison === 'GTE' ? '不低于目标时成功' : check.comparison === 'LTE' ? '不高于目标时成功' : check.comparison === 'BANDS' ? '按结果档位判定' : '只计算点数'}</p>
                  {check.comparison === 'BANDS' && <ul>{check.bands?.map(band => <li key={band.minimum}>{band.minimum} 及以上 · {band.label}</li>)}</ul>}
                </div>)}</div>}
              </details>
              {data.canManage && <button type="button" className="button subtle" aria-label={`编辑规则 ${rule.name}`} onClick={() => setPage({ kind: 'rule', rule })}>编辑</button>}
            </div>)}
          </section>
        </>}
      </>}
    </div>
  </Modal>
}

function RuleForm({ path, rule, ruleDice, done }: { path: string; rule?: Rule; ruleDice?: boolean; done: () => void }) {
  const [fields, setFields] = useState<(RuleField & { key: number })[]>(() => {
    const initial: RuleField[] = rule?.fields ?? (ruleDice ? [] : [{ label: '', type: 'TEXT' }])
    return initial.map((field, key) => ({ ...field, key }))
  })
  const nextKey = useRef(fields.length)
  const [checks, setChecks] = useState<(RuleCheck & { editorId: number })[]>(() => (rule?.checks ?? []).map((check, editorId) => ({ ...check, editorId })))
  const nextCheck = useRef(checks.length)

  function changeCheck(editorId: number, change: Partial<RuleCheck>) {
    setChecks(current => current.map(check => check.editorId === editorId ? { ...check, ...change } : check))
  }

  function changeField(key: number, change: Partial<RuleField>) {
    setFields(current => current.map(field => field.key === key ? { ...field, ...change } : field))
  }

  return <ActionForm submitLabel={rule ? '保存规则' : '创建规则'} onDone={done} onSubmit={async form => {
    if (ruleDice && new Set(checks.map(check => check.key)).size !== checks.length) throw new Error('检定标识不能重复')
    if (ruleDice && checks.some(check => check.comparison === 'BANDS' && new Set(check.bands?.map(band => band.minimum)).size !== check.bands?.length)) throw new Error('同一检定的结果档位下限不能重复')
    await api(rule ? `${path}/rules/${rule.id}` : `${path}/rules`, rule ? 'PUT' : 'POST', {
      name: formValue(form, 'name'),
      description: formValue(form, 'description'),
      copyAllowed: form.get('copyAllowed') === 'on',
      fields: fields.map(({ label, type }) => ({ label, type })),
      ...(ruleDice ? { checks: checks.map(({ key, label, formula, comparison, bands }) => ({ key, label, formula, comparison, ...(comparison === 'BANDS' ? { bands } : {}) })) } : {}),
      revision: rule?.revision,
    })
  }}>
    <Field label="规则名称"><input name="name" required maxLength={80} defaultValue={rule?.name} /></Field>
    <Field label="规则说明"><textarea name="description" rows={4} maxLength={4000} defaultValue={rule?.description} /></Field>
    <fieldset className="workshop-fields">
      <legend>人物卡字段</legend>
      {ruleDice && <p className="muted">人物卡字段可选。只需要掷骰时，可以直接添加下方的检定。</p>}
      {fields.map(({ key, label, type }, index) => <div className="workshop-field-row" key={key}>
        <Field label={`字段 ${index + 1} 名称`}><input value={label} onChange={event => changeField(key, { label: event.target.value })} required maxLength={40} /></Field>
        <Field label={`字段 ${index + 1} 类型`}><select value={type} onChange={event => changeField(key, { type: event.target.value === 'NUMBER' ? 'NUMBER' : 'TEXT' })}>
          <option value="TEXT">文本</option>
          <option value="NUMBER">数字</option>
        </select></Field>
        <button type="button" className="button subtle" aria-label={`移除字段 ${index + 1}`} disabled={!ruleDice && fields.length === 1}
          onClick={() => setFields(current => current.filter(field => field.key !== key))}>移除</button>
      </div>)}
      <button type="button" className="button subtle" disabled={fields.length >= 24} onClick={() => {
        const key = nextKey.current++
        setFields(current => [...current, { key, label: '', type: 'TEXT' }])
      }}>添加字段</button>
    </fieldset>
    {ruleDice && <fieldset className="workshop-fields workshop-checks">
      <legend>掷骰检定</legend>
      <p className="muted">每套规则最多添加 16 种检定。成员可在聊天的掷骰面板选择这些检定，输入目标值和调整值后发送。</p>
      <p className="muted">骰式支持加减乘除、括号、调整值 modifier，以及 khN 保留最高 N 颗、klN 保留最低 N 颗。例如 d20+modifier、4d6kh3 或 (2d6+modifier)*2。人物卡字段不会自动代入，请将对应数值填入调整值。</p>
      {checks.map((check, index) => <fieldset className="workshop-check" key={check.editorId}>
        <legend>检定 {index + 1}</legend>
        <Field label="检定名称"><input value={check.label} required maxLength={40} onChange={event => changeCheck(check.editorId, { label: event.target.value })} placeholder="技能检定" /></Field>
        <Field label="检定标识"><input value={check.key} required pattern={'[a-z][a-z0-9_\\-]{0,23}'} maxLength={24} title="以小写英文字母开头，只能包含小写字母、数字、下划线或短横线" onChange={event => changeCheck(check.editorId, { key: event.target.value })} placeholder="skill" autoCapitalize="none" spellCheck={false} /></Field>
        <p className="muted">标识用于掷骰指令，以小写英文字母开头，最多 24 位。修改标识后请更新之前保存的指令。</p>
        <Field label="计算骰式"><input value={check.formula} required maxLength={180} onChange={event => changeCheck(check.editorId, { formula: event.target.value })} placeholder="d20+modifier" autoCapitalize="none" spellCheck={false} /></Field>
        <Field label="结果判定"><select value={check.comparison} onChange={event => changeCheck(check.editorId, {
          comparison: event.target.value as RuleCheck['comparison'],
          ...(event.target.value === 'BANDS' && !check.bands?.length ? { bands: [{ minimum: 7, label: '部分成功' }, { minimum: 10, label: '完全成功' }] } : {}),
        })}>
          <option value="NONE">只计算点数</option><option value="GTE">结果不低于目标时成功</option><option value="LTE">结果不高于目标时成功</option><option value="BANDS">按结果档位判定</option>
        </select></Field>
        {check.comparison === 'BANDS' && <div className="workshop-bands">
          <p className="muted">命中多个档位时，使用下限最高的一档。低于所有档位时显示未达到最低结果档。</p>
          {check.bands?.map((band, bandIndex) => <div className="workshop-band-row" key={bandIndex}>
            <Field label={`档位 ${bandIndex + 1} 下限`}><input type="number" required step={1} min={-1000000000} max={1000000000} value={Number.isNaN(band.minimum) ? '' : band.minimum} onChange={event => changeCheck(check.editorId, { bands: check.bands?.map((item, position) => position === bandIndex ? { ...item, minimum: event.target.value === '' ? NaN : Number(event.target.value) } : item) })} /></Field>
            <Field label={`档位 ${bandIndex + 1} 名称`}><input required maxLength={40} value={band.label} onChange={event => changeCheck(check.editorId, { bands: check.bands?.map((item, position) => position === bandIndex ? { ...item, label: event.target.value } : item) })} /></Field>
            <button type="button" className="button subtle" disabled={(check.bands?.length ?? 0) <= 1} aria-label={`移除检定 ${index + 1} 的档位 ${bandIndex + 1}`} onClick={() => changeCheck(check.editorId, { bands: check.bands?.filter((_, position) => position !== bandIndex) })}>移除</button>
          </div>)}
          <button type="button" className="button subtle" disabled={(check.bands?.length ?? 0) >= 8} onClick={() => changeCheck(check.editorId, { bands: [...(check.bands ?? []), { minimum: 0, label: '' }] })}>添加档位</button>
        </div>}
        <button type="button" className="button subtle" aria-label={`移除检定 ${index + 1}`} onClick={() => setChecks(current => current.filter(item => item.editorId !== check.editorId))}>移除检定</button>
      </fieldset>)}
      <button type="button" className="button subtle" disabled={checks.length >= 16} onClick={() => {
        const editorId = nextCheck.current++
        setChecks(current => [...current, { editorId, key: '', label: '', formula: 'd20+modifier', comparison: 'GTE' }])
      }}>添加检定</button>
    </fieldset>}
    <label className="checkbox-field">
      <input name="copyAllowed" type="checkbox" defaultChecked={rule?.copyAllowed} /> 允许本服务器成员将这套规则复制到他们管理的其他服务器
    </label>
  </ActionForm>
}

function CopyForm({ path, sources, done }: { path: string; sources: CopySource[]; done: () => void }) {
  const [sourceId, setSourceId] = useState(sources[0]?.id)
  const source = sources.find(item => item.id === sourceId)
  if (!source) return <p className="muted">你加入的其他服务器暂无开放复制的规则。</p>

  return <ActionForm submitLabel="复制规则" onDone={done} onSubmit={async () => {
    await api(`${path}/rules/copy`, 'POST', { sourceRuleId: source.id })
  }}>
    <Field label="来源规则">
      <select value={source.id} onChange={event => setSourceId(Number(event.target.value))}>
        {sources.map(item => <option value={item.id} key={item.id}>{item.serverName} · {item.name}</option>)}
      </select>
    </Field>
    {source.description && <p className="workshop-description">{source.description}</p>}
    <p className="muted">副本可在当前服务器独立编辑，保留复制时的规则说明、字段和掷骰检定。</p>
  </ActionForm>
}

function SheetForm({ path, rules, sheet, done }: { path: string; rules: Rule[]; sheet?: Sheet; done: () => void }) {
  const [ruleId, setRuleId] = useState(rules[0]?.id)
  const rule = rules.find(item => item.id === ruleId)
  const fields = sheet?.fields ?? rule?.fields ?? []
  return <ActionForm submitLabel={sheet ? '保存人物卡' : '创建人物卡'} onDone={done} onSubmit={async form => {
    await api(sheet ? `${path}/sheets/${sheet.id}` : `${path}/sheets`, sheet ? 'PUT' : 'POST', {
      ruleId: sheet ? undefined : rule?.id,
      revision: sheet?.revision ?? rule?.revision,
      name: formValue(form, 'name'),
      values: fields.map((_, index) => formValue(form, `value-${index}`)),
    })
  }}>
    {sheet ? <p className="muted">{sheet.ruleName}</p> : <Field label="使用规则">
      <select value={ruleId} onChange={event => setRuleId(Number(event.target.value))}>
        {rules.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select>
    </Field>}
    <Field label="人物名称"><input name="name" required maxLength={80} defaultValue={sheet?.name} /></Field>
    {fields.map((field, index) => <Field label={field.label} key={`${sheet?.id ?? rule?.id}-${field.label}`}>
      {field.type === 'NUMBER'
        ? <input name={`value-${index}`} inputMode="decimal" maxLength={30} defaultValue={sheet?.values[index]} />
        : <textarea name={`value-${index}`} rows={2} maxLength={1000} defaultValue={sheet?.values[index]} />}
    </Field>)}
  </ActionForm>
}
