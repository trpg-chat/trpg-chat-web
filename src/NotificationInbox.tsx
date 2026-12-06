import { Bell } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, describeError } from './api'
import { ErrorText, Modal } from './ui'
import './NotificationInbox.css'

type Notice = {
  kind: 'INVITATION' | 'ANNOUNCEMENT'
  id: number
  title: string
  body: string
  occurredAt: string
  serverId: number | null
  channelId: number | null
  read: boolean
}
type InboxPage = { items: Notice[]; unread: number; hasMore: boolean }

export function NotificationInbox({ openChannel, refreshServer }: {
  openChannel: (server: number, channel: number) => void
  refreshServer: () => void
}) {
  const [visible, setVisible] = useState(false)
  const [page, setPage] = useState(0)
  const [inbox, setInbox] = useState<InboxPage>()
  const [revision, setRevision] = useState(0)
  const [pending, setPending] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let queued = false
    let pending = false
    async function refresh() {
      if (controller.signal.aborted) return
      if (pending) {
        queued = true
        return
      }
      pending = true
      try {
        const data = await api<InboxPage>(`/notifications?page=${page}`, 'GET', undefined, controller.signal)
        if (!controller.signal.aborted) {
          setInbox(data)
          setLoadError('')
        }
      } catch (cause) {
        if (!controller.signal.aborted) setLoadError(describeError(cause))
      } finally {
        pending = false
        if (queued) {
          queued = false
          void refresh()
        }
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    window.addEventListener('notifications-changed', refresh)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('notifications-changed', refresh)
    }
  }, [page, revision])

  async function apply(item: Notice, accept?: boolean) {
    setPending(true)
    setActionError('')
    try {
      if (accept === undefined) {
        await api(`/notifications/${item.kind}/${item.id}/read`, 'PUT')
      } else if (item.channelId !== null && item.serverId !== null) {
        await api(`/channels/${item.channelId}/campaign/invitations/respond`, 'POST', { accept })
        if (accept) {
          openChannel(item.serverId, item.channelId)
          setVisible(false)
        } else {
          refreshServer()
        }
      }
    } catch (cause) {
      setActionError(describeError(cause))
    } finally {
      setRevision(value => value + 1)
      setPending(false)
    }
  }

  const unread = inbox?.unread ?? 0
  return <>
    <button className="icon-button inbox-trigger" aria-label={unread ? `通知，${unread} 条未读` : '通知'} title="通知"
      onClick={() => {
        setPage(0)
        setVisible(true)
        setActionError('')
        setRevision(value => value + 1)
      }}>
      <Bell size={19} />
      {unread > 0 && <span className="inbox-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {visible && <Modal title="通知" onClose={() => setVisible(false)}>
      <ErrorText error={loadError || actionError} />
      {loadError && <button className="button subtle" onClick={() => setRevision(value => value + 1)}>重试</button>}
      {!inbox && !loadError && <p className="muted" role="status">正在加载通知…</p>}
      {inbox?.items.length === 0 && <p className="muted">暂无通知</p>}
      <ul className="inbox-list">
        {inbox?.items.map(item => <li key={`${item.kind}-${item.id}`}>
          <div className="inbox-heading">
            <strong>{item.title}</strong>
            {!item.read && <span className="muted">未读</span>}
          </div>
          <small className="muted">{item.kind === 'INVITATION' ? '跑团邀请' : '全服公告'} · {new Date(item.occurredAt).toLocaleString('zh-CN')}</small>
          <p>{item.body}</p>
          <div className="inbox-actions">
            {item.kind === 'INVITATION' && <>
              <button className="button primary" disabled={pending} onClick={() => void apply(item, true)}>接受邀请</button>
              <button className="button subtle" disabled={pending} onClick={() => void apply(item, false)}>拒绝</button>
            </>}
            {!item.read && <button className="button subtle" disabled={pending} onClick={() => void apply(item)}>标为已读</button>}
          </div>
        </li>)}
      </ul>
      {(page > 0 || inbox?.hasMore) && <nav className="inbox-actions" aria-label="通知分页">
        <button className="button subtle" disabled={page === 0} onClick={() => setPage(value => value - 1)}>上一页</button>
        <button className="button subtle" disabled={!inbox?.hasMore} onClick={() => setPage(value => value + 1)}>下一页</button>
      </nav>}
    </Modal>}
  </>
}
