import { useEffect, useState } from 'react'
import { api, ApiError, describeError, type Message } from './api'
import { ActionForm, ErrorText, Field, formValue } from './ui'

const groups = {
  percentile: '场次检定',
  cocAbility: '属性检定',
  cocSkill: '技能检定',
  ability: '属性检定',
  skill: '技能检定',
  save: '豁免',
  initiative: '先攻',
  attack: '攻击',
  death: '死亡豁免',
}

type Check = { id: string; label: string; kind: keyof typeof groups; value: number }
type Preview = { cardRevision: number; stateRevision: number; checks: Check[] }

function valueLabel(check: Check) {
  if (check.kind.startsWith('coc') || check.kind === 'percentile') return `${check.value}%`
  return check.value >= 0 ? `+${check.value}` : String(check.value)
}

export function PlayCharacterChecks({ path, stateRevision, onMessage }: {
  path: string
  stateRevision: number
  onMessage: (message: Message) => void
}) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [checkId, setCheckId] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [error, setError] = useState('')
  const [reloadNotice, setReloadNotice] = useState('')
  const [result, setResult] = useState<Message | null>(null)

  useEffect(() => {
    const request = new AbortController()
    setPreview(null)
    setError('')
    void api<Preview>(path, 'GET', undefined, request.signal).then(data => {
      if (request.signal.aborted) return
      setPreview(data)
      setCheckId(previous => data.checks.some(check => check.id === previous) ? previous : data.checks[0]?.id ?? '')
    }).catch(cause => {
      if (!request.signal.aborted) setError(describeError(cause))
    })
    return () => request.abort()
  }, [path, refresh, stateRevision])

  const check = preview?.checks.find(item => item.id === checkId)
  const coc = check?.kind === 'percentile' || check?.kind.startsWith('coc')
  const targetLabel = check?.kind === 'attack' ? '目标 AC（可留空）' : '目标 DC（可留空）'

  return <section className="play-character-checks" aria-label="角色检定">
    {reloadNotice && <p role="status">{reloadNotice}</p>}
    {error && <>
      <ErrorText error={error} />
      <button type="button" className="button subtle" onClick={() => setRefresh(value => value + 1)}>重新读取检定</button>
    </>}
    {!preview && !error && <p role="status" className="muted">正在读取角色检定…</p>}
    {preview?.checks.length === 0 && <p className="muted">请填写并保存角色卡上的技能或属性后再检定。</p>}
    {preview && check && <ActionForm submitLabel="掷骰并发送" onDone={() => {}} onSubmit={async form => {
      setReloadNotice('')
      const target = formValue(form, 'target')
      try {
        const message = await api<Message>(path, 'POST', {
          cardRevision: preview.cardRevision, stateRevision: preview.stateRevision, checkId: check.id,
          ...(coc ? {
            difficulty: formValue(form, 'difficulty') || 'regular',
            bonusDice: Number(formValue(form, 'bonusDice')),
          } : {
            target: target === '' ? undefined : Number(target),
            advantage: formValue(form, 'advantage'),
            adjustment: Number(formValue(form, 'adjustment')),
          }),
        })
        onMessage(message)
        setResult(message)
      } catch (cause) {
        if (!(cause instanceof ApiError) || cause.status !== 409) throw cause
        setReloadNotice('数值已变更，正在重新读取。请核对后再掷骰。')
        setRefresh(value => value + 1)
      }
    }}>
      <Field label="选择检定"><select value={checkId} onChange={event => setCheckId(event.target.value)}>
        {Object.entries(groups).map(([kind, label]) => {
          const checks = preview.checks.filter(item => item.kind === kind)
          return checks.length > 0 && <optgroup key={kind} label={label}>{checks.map(item =>
            <option key={item.id} value={item.id}>{item.label} · {valueLabel(item)}</option>)}</optgroup>
        })}
      </select></Field>
      <div className="play-check-options" key={check.kind}>
        {coc && check.kind !== 'percentile' && <>
          <Field label="难度"><select name="difficulty"><option value="regular">常规</option><option value="hard">困难</option><option value="extreme">极难</option></select></Field>
          <Field label="奖励与惩罚骰"><select name="bonusDice"><option value="0">无</option><option value="1">一颗奖励骰</option><option value="2">两颗奖励骰</option><option value="-1">一颗惩罚骰</option><option value="-2">两颗惩罚骰</option></select></Field>
        </>}
        {!coc && <>
          {check.kind !== 'initiative' && check.kind !== 'death' && <Field label={targetLabel}>
            <input name="target" type="number" min={0} max={1000000} step={1} />
          </Field>}
          <Field label="优势与劣势"><select name="advantage"><option value="normal">普通</option><option value="adv">优势</option><option value="dis">劣势</option></select></Field>
          <Field label="临时调整值"><input name="adjustment" type="number" min={-1000} max={1000} step={1} defaultValue={0} /></Field>
        </>}
      </div>
    </ActionForm>}
    {result && <p role="status"><strong>{result.diceCheckName}</strong> · {result.diceTotal} · {result.diceOutcome}。已发送到主聊天。</p>}
  </section>
}
