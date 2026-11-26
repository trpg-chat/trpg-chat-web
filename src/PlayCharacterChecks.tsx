import { useEffect, useState } from 'react'
import { api, describeError } from './api'
import { ErrorText } from './ui'

type Check = { id: string; label: string; kind: string; value: number; command: string }
type Preview = { checks: Check[] }

export function PlayCharacterChecks({ path, stateRevision, campaignRevision }: {
  path: string
  stateRevision: number
  campaignRevision: number
}) {
  const [checks, setChecks] = useState<Check[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const request = new AbortController()
    setChecks(null)
    setError('')
    api<Preview>(path, 'GET', undefined, request.signal)
      .then(next => { if (!request.signal.aborted) setChecks(next.checks) })
      .catch(cause => { if (!request.signal.aborted) setError(describeError(cause)) })
    return () => request.abort()
  }, [path, stateRevision, campaignRevision])

  const commandCounts = new Map<string, number>()
  for (const check of checks ?? []) commandCounts.set(check.command, (commandCounts.get(check.command) ?? 0) + 1)

  return <details className="play-character-checks">
    <summary>角色检定指令</summary>
    <p className="muted">把指令输入主聊天。检定使用已保存的角色卡和本场状态。</p>
    <ErrorText error={error} />
    {!checks && !error && <p role="status" className="muted">正在读取角色检定…</p>}
    {checks?.length === 0 && <p className="muted">请填写并保存角色卡上的技能或属性。</p>}
    {!!checks?.length && <dl>
      {checks.map(check => <div key={check.id}>
        <dt>{check.label} · {check.kind.startsWith('coc') || check.kind === 'percentile'
          ? `${check.value}%` : `${check.value >= 0 ? '+' : ''}${check.value}`}</dt>
        <dd><code>{(commandCounts.get(check.command) ?? 0) > 1 ? `/roll card ${check.id}` : check.command}</code></dd>
      </div>)}
    </dl>}
  </details>
}
