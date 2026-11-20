import { useEffect, useRef, useState } from 'react'
import { api, unreadEvents } from './api'

interface UnreadChannel {
  serverId: number
  channelId: number
  firstUnreadId: number
}

export function useUnread(onPermissionsChanged: () => void) {
  const [unread, setUnread] = useState<UnreadChannel[] | null>(null)
  const permissionListener = useRef(onPermissionsChanged)

  useEffect(() => { permissionListener.current = onPermissionsChanged }, [onPermissionsChanged])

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
    stream.addEventListener('message', event => {
      refresh()
      try {
        if (JSON.parse(event.data).type === 'permissions') permissionListener.current()
      } catch {
        // Ignore malformed notices. The scheduled refresh still updates unread counts.
      }
    })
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
