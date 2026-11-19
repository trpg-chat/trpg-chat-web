import { ArrowUp, Ellipsis, Flag, Hash, Pencil, Send, Trash2 } from 'lucide-react'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError, channelEvents, describeError, formatDay, formatTime, type Channel, type Message, type User } from './api'
import type { Dialog } from './Manage'
import { Avatar, ErrorText } from './ui'

const pageSize = 50

function mergeMessages(items: Message[], incoming: Message[]) {
  const messages = new Map(items.map(message => [message.id, message]))
  for (const message of incoming) {
    const previous = messages.get(message.id)
    if (previous?.deleted && !message.deleted) continue
    if (!message.deleted && previous?.editedAt && (!message.editedAt || Date.parse(previous.editedAt) > Date.parse(message.editedAt))) continue
    messages.set(message.id, message)
  }
  return [...messages.values()].sort((first, second) => first.id - second.id)
}

type Connection = 'connecting' | 'online' | 'offline'

export function Chat({
  channel, user, openDialog, changedMessage, reportStatus, refreshServer,
}: {
  channel: Channel
  user: User
  openDialog: (dialog: Dialog) => void
  changedMessage: Message | null
  reportStatus: (status: Connection) => void
  refreshServer: () => void
}) {
  const id = channel.id
  const [messages, setMessages] = useState<Message[]>([])
  const [hasOlder, setHasOlder] = useState(false)
  const [initial, setInitial] = useState(true)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [sendError, setSendError] = useState('')
  const [menu, setMenu] = useState<{ id: number; below: boolean } | null>(null)
  const latestId = useRef(0)
  const messageScroll = useRef<HTMLDivElement>(null)
  const pinnedToBottom = useRef(true)
  const scrollBeforePage = useRef<{ height: number; top: number } | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const lifecycle = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    lifecycle.current = controller
    const signal = controller.signal
    let stream: EventSource | null = null
    let streamReady = false
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined
    let syncTimer: ReturnType<typeof setTimeout> | undefined
    let attempts = 0
    let syncAttempts = 0
    let loaded = false
    let catchUpFrom: number | null = null
    let syncRunning = false
    let syncQueued = false

    function receive(batch: Message[]) {
      if (signal.aborted) return
      setMessages(current => mergeMessages(current, batch))
      latestId.current = Math.max(latestId.current, batch.at(-1)?.id ?? 0)
    }

    async function synchronize() {
      const cursor = catchUpFrom
      const liveStream = streamReady ? stream : null
      try {
        const batch = await api<Message[]>(`/channels/${id}/messages`, 'GET', undefined, signal)
        if (signal.aborted) return
        receive(batch)
        if (!loaded) setHasOlder(batch.length >= pageSize)
        const catchUpThrough = batch.at(-1)?.id ?? 0
        if (cursor !== null && batch[0]?.id > cursor) {
          let after = cursor
          while (!signal.aborted) {
            const missed = await api<Message[]>(`/channels/${id}/messages?after=${after}`, 'GET', undefined, signal)
            receive(missed)
            const next = missed.at(-1)?.id
            if (!next || next <= after || next >= catchUpThrough || missed.length < pageSize) break
            after = next
          }
        }
        loaded = true
        if (catchUpFrom === cursor) {
          catchUpFrom = liveStream === stream && streamReady ? null : latestId.current
        }
        syncAttempts = 0
        setLoadError('')
      } catch (error) {
        if (signal.aborted) return
        if (!(error instanceof ApiError) || error.status >= 500) {
          syncTimer = setTimeout(requestSync, Math.min(1000 * 2 ** syncAttempts++, 10000))
          if (loaded) return
        }
        setLoadError(describeError(error))
        if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
          reportStatus('offline')
          setInitial(false)
          controller.abort()
          stream?.close()
          clearTimeout(reconnectTimer)
          refreshServer()
        }
      } finally {
        if (!signal.aborted) setInitial(false)
      }
    }

    function requestSync() {
      if (signal.aborted) return
      if (syncRunning) {
        syncQueued = true
        return
      }
      clearTimeout(syncTimer)
      syncRunning = true
      void synchronize().finally(() => {
        syncRunning = false
        if (syncQueued) {
          syncQueued = false
          requestSync()
        }
      })
    }

    function connect(quiet = false) {
      if (signal.aborted) return
      if (!quiet) reportStatus('connecting')
      const source = channelEvents(id)
      stream = source
      source.addEventListener('ready', () => {
        if (signal.aborted || source !== stream) return
        streamReady = true
        attempts = 0
        reportStatus('online')
        requestSync()
      })
      source.addEventListener('message', event => {
        if (source !== stream) return
        try {
          const payload = JSON.parse(event.data)
          if (payload.type === 'message' && payload.message?.channelId === id) receive([payload.message])
        } catch {
          return
        }
      })
      function reconnect(planned = false) {
        if (signal.aborted || source !== stream) return
        // Use the same retry path for closing and reconnecting streams. PostgreSQL
        // history supplies any gap, including frames missed during Redis failover.
        const quietReconnect = planned && streamReady
        source.close()
        stream = null
        streamReady = false
        if (!quietReconnect) reportStatus('offline')
        if (loaded && catchUpFrom === null) catchUpFrom = latestId.current
        const delay = quietReconnect ? 0 : Math.min(1000 * 2 ** attempts++, 10000)
        reconnectTimer = setTimeout(() => connect(quietReconnect), delay)
        if (!quietReconnect) requestSync()
      }
      source.addEventListener('error', () => reconnect())
      source.addEventListener('access', () => reconnect())
      source.addEventListener('reconnect', () => reconnect(true))
    }

    requestSync()
    connect()
    return () => {
      controller.abort()
      clearTimeout(reconnectTimer)
      clearTimeout(syncTimer)
      stream?.close()
    }
  }, [id, refreshServer, reportStatus])

  useEffect(() => {
    if (!changedMessage || changedMessage.channelId !== id) return
    setMessages(items => mergeMessages(items, [changedMessage]))
  }, [changedMessage, id])

  useLayoutEffect(() => {
    const viewport = messageScroll.current
    if (!viewport) return
    const previous = scrollBeforePage.current
    if (previous) {
      viewport.scrollTop = viewport.scrollHeight - previous.height + previous.top
      scrollBeforePage.current = null
    } else if (pinnedToBottom.current) {
      viewport.scrollTop = viewport.scrollHeight
    }
  }, [messages])

  useLayoutEffect(() => {
    const input = textarea.current
    if (!input || CSS.supports('field-sizing: content')) return
    input.style.height = 'auto'
    input.style.height = `${input.scrollHeight}px`
  }, [draft])

  useEffect(() => {
    const viewport = messageScroll.current
    if (!viewport) return
    const resize = new ResizeObserver(() => {
      if (pinnedToBottom.current) viewport.scrollTop = viewport.scrollHeight
    })
    resize.observe(viewport)
    return () => resize.disconnect()
  }, [])

  useEffect(() => {
    if (menu === null) return
    const close = () => setMenu(null)
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [menu])

  async function loadOlder() {
    const firstId = messages[0]?.id
    if (!firstId || loadingOlder) return
    setLoadingOlder(true)
    setLoadError('')
    try {
      const batch = await api<Message[]>(`/channels/${id}/messages?before=${firstId}`, 'GET', undefined, lifecycle.current?.signal)
      const viewport = messageScroll.current
      if (viewport) scrollBeforePage.current = { height: viewport.scrollHeight, top: viewport.scrollTop }
      setHasOlder(batch.length >= pageSize)
      setMessages(items => mergeMessages(items, batch))
    } catch (error) {
      if (!lifecycle.current?.signal.aborted) setLoadError(describeError(error))
    } finally {
      setLoadingOlder(false)
    }
  }

  async function send(event?: FormEvent) {
    event?.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    setSendError('')
    setSending(true)
    try {
      const message = await api<Message>(`/channels/${id}/messages`, 'POST', { body })
      pinnedToBottom.current = true
      latestId.current = Math.max(latestId.current, message.id)
      setMessages(items => mergeMessages(items, [message]))
      setDraft(current => current === draft ? '' : current)
      textarea.current?.focus()
    } catch (error) {
      setSendError(describeError(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <div ref={messageScroll} className="message-scroll" onScroll={event => {
        const element = event.currentTarget
        pinnedToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100
      }}>
        <div className="message-list" aria-label="频道消息">
          {hasOlder && <button className="button subtle history" onClick={() => void loadOlder()} disabled={loadingOlder}><ArrowUp size={15} />{loadingOlder ? '加载中…' : '加载更早消息'}</button>}
          <ErrorText error={loadError} />
          {initial && <p className="muted loading-message">读取消息中…</p>}
          {!initial && !messages.length && !loadError && (
            <div className="channel-welcome">
              <span className="feature-icon"><Hash size={29} /></span>
              <h2>欢迎来到 {channel.name}</h2>
              <p>发送第一条消息，开启这里的聊天。</p>
            </div>
          )}
          {messages.map((message, index) => {
            const own = message.authorId === user.id
            const previous = messages[index - 1]
            const day = formatDay(message.createdAt)
            return (
              <Fragment key={message.id}>
                {(!previous || formatDay(previous.createdAt) !== day) && <div className="day-marker"><span>{day}</span></div>}
                <article className={`message ${menu?.id === message.id ? 'menu-open' : ''}`}>
                  <Avatar name={message.authorName} url={message.avatarUrl} />
                  <div className="message-content">
                    <div className="message-byline">
                      <strong>{message.authorName}</strong><time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                    </div>
                    <p className={message.deleted ? 'message-removed' : ''}>
                      {message.deleted ? '这条消息已删除' : message.body}
                      {message.editedAt && !message.deleted && <small>（已编辑）</small>}
                    </p>
                  </div>
                  {!message.deleted && (
                    <div className="message-actions" onPointerDown={event => event.stopPropagation()}>
                      <button className="icon-button" aria-label="消息操作" aria-expanded={menu?.id === message.id} onClick={event => {
                        const viewportTop = messageScroll.current?.getBoundingClientRect().top ?? 0
                        const below = event.currentTarget.getBoundingClientRect().top - viewportTop < 80
                        setMenu(current => current?.id === message.id ? null : { id: message.id, below })
                      }}><Ellipsis size={18} /></button>
                      {menu?.id === message.id && (
                        <div className={`drop-menu ${menu.below ? 'opens-below' : ''}`}>
                          {own ? <>
                            <button onClick={() => { setMenu(null); openDialog({ type: 'message', action: 'edit', message }) }}><Pencil size={15} /> 编辑消息</button>
                            <button className="text-danger" onClick={() => {
                              setMenu(null)
                              openDialog({ type: 'confirm', title: '删除消息', description: '删除后其他成员将无法阅读这条消息。', path: `/messages/${message.id}` })
                            }}><Trash2 size={15} /> 删除消息</button>
                          </> : <button onClick={() => { setMenu(null); openDialog({ type: 'message', action: 'report', message }) }}><Flag size={15} /> 举报消息</button>}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              </Fragment>
            )
          })}
        </div>
      </div>
      <form className="composer" onSubmit={event => void send(event)}>
        <ErrorText error={sendError} />
        <div className="composer-box">
          <textarea ref={textarea} aria-label="消息" placeholder={`发送消息到 #${channel.name}`} rows={1} value={draft} maxLength={4000} enterKeyHint="enter"
            onChange={event => setDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing
                  && event.nativeEvent.keyCode !== 229 && !window.matchMedia('(pointer: coarse)').matches) {
                event.preventDefault()
                void send()
              }
            }} />
          <button className="button send" aria-label="发送消息" title="发送消息" disabled={sending || !draft.trim()}
            onPointerDown={event => { if (document.activeElement === textarea.current) event.preventDefault() }}><Send size={18} /></button>
        </div>
        <p className="composer-hint">Enter 发送 · Shift + Enter 换行</p>
      </form>
    </>
  )
}
