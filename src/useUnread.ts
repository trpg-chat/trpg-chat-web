import { useEffect, useState } from 'react'
import { api, unreadEvents } from './api'

interface UnreadChannel {
  serverId: number
  channelId: number
  firstUnreadId: number
}

export function useUnread() {
  const [unread, setUnread] = useState<UnreadChannel[] | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const stream = unreadEvents()
    let pending = false
    let queued = false
    let timer: ReturnType<typeof setTimeout> | undefined

    function refresh() {
      if (controller.signal.aborted) return
      if (pending) {
        queued = true
        return
      }
      if (timer !== undefined) return
      timer = setTimeout(async () => {
        timer = undefined
        pending = true
        try {
          const next = await api<UnreadChannel[]>('/unread', 'GET', undefined, controller.signal)
          if (!controller.signal.aborted) setUnread(next)
        } catch {
          // A reconnect, focus, or periodic refresh will retry from the stored read positions.
        } finally {
          pending = false
          if (queued) {
            queued = false
            refresh()
          }
        }
      }, 100)
    }

    refresh()
    stream.addEventListener('ready', refresh)
    stream.addEventListener('message', refresh)
    window.addEventListener('focus', refresh)
    const interval = window.setInterval(refresh, 30000)
    return () => {
      controller.abort()
      stream.close()
      clearTimeout(timer)
      window.clearInterval(interval)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  return unread
}
