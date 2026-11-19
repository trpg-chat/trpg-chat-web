import { useEffect, useState } from 'react'
import { Megaphone, X } from 'lucide-react'
import { api } from './api'

type Announcement = { id: number; title: string; body: string }

export function Announcements({ userId }: { userId: number }) {
  const [items, setItems] = useState<Announcement[]>([])
  const [dismissed, setDismissed] = useState<Set<number>>(() => new Set())

  useEffect(() => {
    const controller = new AbortController()
    let inFlight = false
    async function refresh() {
      if (inFlight || controller.signal.aborted) return
      inFlight = true
      try {
        const current = await api<Announcement[]>('/announcements/current', 'GET', undefined, controller.signal)
        if (!controller.signal.aborted) setItems(current)
      } catch {
        // A transient failure during rollout should leave the last announcement visible.
      } finally {
        inFlight = false
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener('focus', refresh)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [userId])

  const visible = items.filter((item) => !dismissed.has(item.id))
  if (!visible.length) return null
  return <aside className="global-announcements" aria-label="全服通知" aria-live="polite">
    {visible.map((item) => <div key={item.id} className="global-announcement">
      <Megaphone size={17} aria-hidden="true" />
      <div><strong>{item.title}</strong><p>{item.body}</p></div>
      <button className="icon-button" aria-label={`关闭通知：${item.title}`}
        onClick={() => setDismissed((current) => new Set([...current, item.id]))}><X size={16} /></button>
    </div>)}
  </aside>
}
