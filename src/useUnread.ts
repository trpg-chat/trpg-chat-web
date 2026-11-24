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
    const notifyInbox = () => window.dispatchEvent(new Event('notifications-changed'))
    stream.addEventListener('ready', () => {
      refresh()
      notifyInbox()
    })
    stream.addEventListener('message', event => {
      try {
        const type = JSON.parse(event.data).type
        if (type === 'notifications') {
          notifyInbox()
          return
        }
        if (type === 'permissions') {
          permissionListener.current()
          notifyInbox()
        }
      } catch {
        // The scheduled refresh also updates unread counts.
      }
      refresh()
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
