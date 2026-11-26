import { lazy, Suspense } from 'react'
import type { GovernanceProps } from './CampaignCharacterGovernancePanel'

const GovernancePanel = lazy(() => import('./CampaignCharacterGovernancePanel'))

export function CampaignCharacterGovernance(props: GovernanceProps) {
  return <Suspense fallback={<p className="muted" role="status">正在打开角色管理…</p>}>
    <GovernancePanel {...props} />
  </Suspense>
}
