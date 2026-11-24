import { useEffect, useState } from 'react'
import { api, describeError } from './api'
import { ActionForm, ErrorText, Field, Modal } from './ui'
import './DiceRoller.css'

export interface RuleCheck {
  key: string
  label: string
  formula: string
  comparison: 'NONE' | 'GTE' | 'LTE' | 'BANDS'
  bands?: { minimum: number; label: string }[]
}

interface DiceRule { id: number; name: string; revision: number; checks: RuleCheck[] }
type Mode = 'normal' | 'coc' | 'dnd' | 'fate' | 'custom'

export function DiceRoller({ serverId, ruleDice, close, roll }: {
  serverId?: number
  ruleDice?: boolean
  close: () => void
  roll: (command: string) => Promise<void>
}) {
  const [mode, setMode] = useState<Mode>('normal')
  const [rules, setRules] = useState<DiceRule[]>([])
  const [loading, setLoading] = useState(Boolean(ruleDice && serverId))
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [ruleId, setRuleId] = useState('')
  const [checkKey, setCheckKey] = useState('')
  const [dndKind, setDndKind] = useState('check')
  const rule = rules.find(item => String(item.id) === ruleId)
  const check = rule?.checks.find(item => item.key === checkKey)
  const needsTarget = check?.comparison === 'GTE' || check?.comparison === 'LTE'

  useEffect(() => {
    if (!ruleDice || !serverId) return
    const request = new AbortController()
    setLoading(true)
    setError('')
    api<DiceRule[]>(`/servers/${serverId}/dice-checks`, 'GET', undefined, request.signal).then(data => {
      if (request.signal.aborted) return
      const available = data.filter(item => item.checks?.length)
      setRules(available)
      setRuleId(String(available[0]?.id ?? ''))
      setCheckKey(available[0]?.checks[0]?.key ?? '')
    }).catch(cause => {
      if (!request.signal.aborted) setError(describeError(cause))
    }).finally(() => { if (!request.signal.aborted) setLoading(false) })
    return () => request.abort()
  }, [ruleDice, serverId, reload])

  return <Modal title="掷骰" onClose={close}>
    <ActionForm submitLabel="掷骰并发送" submitDisabled={mode === 'custom' && (loading || Boolean(error) || !check)} onDone={close} onSubmit={async form => {
      const value = (key: string) => String(form.get(key) ?? '').trim()
      let command = value('formula')
      if (mode === 'coc') command = `coc ${value('target')} ${value('difficulty')} ${value('bonus')}`
      if (mode === 'dnd') command = dndKind === 'damage'
        ? `dnd damage ${value('formula')}${form.get('critical') ? ' critical' : ''}`
        : `dnd ${dndKind} ${dndKind === 'death' || dndKind === 'initiative' ? '-' : value('target') || '-'} ${value('modifier')} ${value('advantage')}`
      if (mode === 'fate') command = `fate ${value('target')} ${value('modifier')}`
      if (mode === 'custom') {
        if (!rule || !check) throw new Error('请选择可用的规则和检定')
        command = `rule ${rule.id} ${check.key} ${needsTarget ? value('target') : '-'} ${value('modifier')} ${rule.revision}`
      }
      await roll(`/roll ${command}`)
    }}>
      <Field label="规则系统"><select value={mode} onChange={event => setMode(event.target.value as Mode)}>
        <option value="normal">普通掷骰</option>
        {ruleDice && <><option value="coc">克苏鲁的呼唤 CoC 7版</option><option value="dnd">龙与地下城 D&D 2024</option><option value="fate">命运 Fate Core</option><option value="custom">服务器自定义规则</option></>}
      </select></Field>
      <div key={mode} className="dice-fields">
        {mode === 'normal' && <>
          <Field label="骰式"><input name="formula" required maxLength={180} defaultValue="d20" placeholder="2d6+3" /></Field>
          <p className="muted">{ruleDice ? '支持加减乘除、括号与保留骰，例如 4d6kh3。' : '例如 d20、2d6+3。'}</p>
        </>}
        {mode === 'coc' && <>
          <Field label="技能值"><input name="target" type="number" min={0} max={999} step={1} required defaultValue={50} /></Field>
          <Field label="难度"><select name="difficulty"><option value="regular">常规成功</option><option value="hard">困难成功</option><option value="extreme">极难成功</option></select></Field>
          <Field label="奖励与惩罚骰"><select name="bonus"><option value="0">无</option><option value="1">一颗奖励骰</option><option value="2">两颗奖励骰</option><option value="-1">一颗惩罚骰</option><option value="-2">两颗惩罚骰</option></select></Field>
          <p className="muted">按技能值计算成功等级，奖励或惩罚骰取用十位骰。</p>
        </>}
        {mode === 'dnd' && <>
          <Field label="掷骰类型"><select value={dndKind} onChange={event => setDndKind(event.target.value)}>
            <option value="check">属性与技能检定</option><option value="save">豁免检定</option><option value="attack">攻击检定</option><option value="initiative">先攻</option><option value="death">死亡豁免</option><option value="damage">伤害</option>
          </select></Field>
          {dndKind === 'damage' ? <>
            <Field label="伤害骰式"><input name="formula" required maxLength={180} defaultValue="1d8+3" placeholder="1d8+2d6+3" /></Field>
            <p className="muted">支持多组伤害骰相加，例如 1d8+2d6+3。</p>
            <label className="checkbox-field"><input name="critical" type="checkbox" /> 重击，伤害骰数量加倍</label>
          </> : <>
            {dndKind !== 'death' && dndKind !== 'initiative' && <Field label={dndKind === 'attack' ? '目标护甲等级（可留空）' : '目标难度（可留空）'}><input name="target" type="number" step={1} min={0} max={1000000} /></Field>}
            <Modifier />
            <Field label="优势与劣势"><select name="advantage"><option value="normal">普通</option><option value="adv">优势，取较高值</option><option value="dis">劣势，取较低值</option></select></Field>
            <p className="muted">{dndKind === 'attack' ? '自然 20 自动命中，自然 1 自动失手。' : dndKind === 'death' ? '死亡豁免以 10 为目标，单次结果不会自动累计成功与失败次数。' : dndKind === 'initiative' ? '以 d20 加调整值计算先攻。' : '以 d20 加调整值计算，填写目标后会判定成功或失败。'}</p>
          </>}
        </>}
        {mode === 'fate' && <>
          <Field label="目标难度"><input name="target" type="number" step={1} min={-1000000} max={1000000} required defaultValue={0} /></Field>
          <Modifier />
          <p className="muted">掷四颗 Fate 骰并加上调整值，按与目标的差值判定失败、平手、成功或超凡成功。</p>
        </>}
        {mode === 'custom' && <>
          <button type="button" className="button subtle" disabled={loading} onClick={() => setReload(current => current + 1)}>刷新检定</button>
          {loading && <p role="status" className="muted">正在读取服务器检定…</p>}
          <ErrorText error={error} />
          {error && <button type="button" className="button subtle" onClick={() => setReload(current => current + 1)}>重试</button>}
          {!loading && !error && !rules.length && <p className="muted">服务器还没有可用检定。管理员可在「规则与人物卡」中为规则添加检定。</p>}
          {rules.length > 0 && <>
            <Field label="服务器规则"><select required value={ruleId} onChange={event => {
              setRuleId(event.target.value)
              setCheckKey(rules.find(item => String(item.id) === event.target.value)?.checks[0]?.key ?? '')
            }}>{rules.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
            <Field label="检定"><select required value={checkKey} onChange={event => setCheckKey(event.target.value)}>{rule?.checks.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></Field>
            {check && <div className="dice-check-description"><code>{check.formula}</code><p className="muted">{check.comparison === 'LTE' ? '结果不高于目标时成功。' : check.comparison === 'GTE' ? '结果不低于目标时成功。' : check.comparison === 'BANDS' ? '按结果档位判定。' : '只计算点数，不判定成败。'}</p>{check.comparison === 'BANDS' && <ul>{check.bands?.map(band => <li key={band.minimum}>{band.minimum} 及以上 · {band.label}</li>)}</ul>}</div>}
            {needsTarget && <Field label="目标值"><input name="target" type="number" step={1} min={-1000000000} max={1000000000} required /></Field>}
            <Modifier />
          </>}
        </>}
      </div>
      <p className="muted">结果将发送到当前频道，已有草稿与回复会保留。</p>
    </ActionForm>
  </Modal>
}

function Modifier() {
  return <Field label="调整值"><input name="modifier" type="number" step={1} min={-1000000} max={1000000} required defaultValue={0} /></Field>
}
