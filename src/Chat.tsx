import { ArrowUp, Dices, Ellipsis, Flag, Hash, Pencil, Pin, PinOff, Reply, Send, Terminal, Trash2, X } from 'lucide-react'
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import './RoomChat.css'
import { api, ApiError, channelEvents, describeError, formatDay, formatTime, type Channel, type Message, type User } from './api'
import type { CampaignInfo } from './Campaign'
import type { Dialog } from './Manage'
import { Avatar, ErrorText } from './ui'
import { publishMapPing } from './MapPings'

const pageSize = 50
const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' })

function RoomDay({ date }: { date: string }) {
  const day = new Date(date)
  return <div className="room-date"><time dateTime={date} aria-label={`${formatDay(date)} ${weekday.format(day)}`}>
    <b>{day.getDate()}</b><span>{day.getFullYear()} / {String(day.getMonth() + 1).padStart(2, '0')}<small>{weekday.format(day)}</small></span>
  </time></div>
}

function RoomRoll({ message }: { message: Message }) {
  return <div className="room-roll"><div className="room-roll-main">
    <div className="room-roll-total"><strong>{message.diceTotal}</strong><small>总点数</small></div>
    <div className="room-roll-check"><b>{message.diceCheckName || message.diceRuleName || '掷骰'}</b>
      {message.diceOutcome && <p>{message.diceOutcome}</p>}
      {message.diceCheckName && message.diceRuleName && <small>{message.diceRuleName}</small>}
    </div>{/^(?:coc\b|d100\b)/i.test(message.diceFormula ?? '')
      ? <span className="room-roll-art" aria-hidden="true" />
      : <Dices className="room-roll-symbol" size={32} strokeWidth={1.3} aria-hidden="true" />}
  </div><div className="room-roll-details"><span>骰式 <code>{message.diceFormula}</code></span>
    {message.diceRolls && <span>逐骰结果 <code>{message.diceRolls.replaceAll(',', '、')}</code></span>}</div></div>
}

function slashSuggestions(draft: string, ruleDice: boolean, ruleSystem?: string | null) {
  const query = draft.trimStart().toLowerCase()
  if (/^\/\S*$/.test(query) && '/roll'.startsWith(query)) {
    return [{ label: '/roll', value: '/roll ', description: '发送骰式或检定指令' }]
  }
  if (!/^\/roll[ \t]+$/.test(query)) return []
  const examples = [
    { label: '/roll d20', value: '/roll d20', description: '掷一个 20 面骰' },
    { label: '/roll 2d6+3', value: '/roll 2d6+3', description: '掷两个 6 面骰，再加 3' },
  ]
  if (ruleDice) {
    examples.push(
      { label: '/roll coc 60 hard 1', value: '/roll coc 60 hard 1', description: 'CoC 困难检定，技能 60，一颗奖励骰' },
      { label: '/roll dnd check 15 3 adv', value: '/roll dnd check 15 3 adv', description: 'D&D 难度 15，调整值 +3，优势' },
    )
  }
  if (ruleSystem === 'COC7') examples.unshift({ label: '/roll 幸运', value: '/roll 幸运', description: '读取当前角色在本场保存的幸运值' })
  if (ruleSystem === 'DND2024') examples.unshift({ label: '/roll 察觉', value: '/roll 察觉', description: '读取当前角色的察觉加值' })
  return examples
}

function mergeMessages(items: Message[], incoming: Message[]) {
  const messages = new Map(items.map(message => [message.id, message]))
  for (const message of incoming) {
    const previous = messages.get(message.id)
    if (previous?.deleted && !message.deleted) continue
    if (!message.deleted && previous?.editedAt && (!message.editedAt || previous.editedAt.replace(/Z$/, '') > message.editedAt.replace(/Z$/, ''))) continue
    messages.set(message.id, previous?.replyDeleted ? { ...message, replyDeleted: true } : message)
  }
  return [...messages.values()].sort((first, second) => first.id - second.id)
}

type Connection = 'connecting' | 'online' | 'offline'

export function Chat({
  channel, user, canManage, canSend, ruleDice, campaign, onTabletopChange, openDialog, changedMessage, reportStatus, refreshServer, updateReadPosition, pinsOpen, setPinsOpen, visible = true,
}: {
  channel: Channel
  user: User
  canManage: boolean
  canSend: boolean
  ruleDice?: boolean
  campaign?: NonNullable<CampaignInfo>['campaign']
  onTabletopChange?: (campaignDetails: boolean) => void
  openDialog: (dialog: Dialog) => void
  changedMessage: Message | null
  reportStatus: (status: Connection) => void
  refreshServer: () => void
  updateReadPosition: (channelId: number, messageId: number) => void
  pinsOpen: boolean
  setPinsOpen: (open: boolean) => void
  visible?: boolean
}) {
  const id = channel.id
  const [messages, setMessages] = useState<Message[]>([])
  const [hasOlder, setHasOlder] = useState(false)
  const [initial, setInitial] = useState(true)
  const [synchronized, setSynchronized] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [draft, setDraft] = useState('')
  const [composerFocused, setComposerFocused] = useState(false)
  const [suggestionsDismissed, setSuggestionsDismissed] = useState(false)
  const [suggestionIndex, setSuggestionIndex] = useState(0)
  const suggestionListId = useId()
  const [sending, setSending] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [sendError, setSendError] = useState('')
  const [menu, setMenu] = useState<{ id: number; below: boolean } | null>(null)
  const [pins, setPins] = useState<Message[]>([])
  const [pinRevision, setPinRevision] = useState(0)
  const [pinError, setPinError] = useState('')
  const [pinPending, setPinPending] = useState(false)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [jumpTarget, setJumpTarget] = useState<number | null>(null)
  const [jumping, setJumping] = useState(false)
  const [highlight, setHighlight] = useState<number | null>(null)
  const firstUnread = useRef(channel.firstUnreadId ?? null)
  const [unreadReached, setUnreadReached] = useState(firstUnread.current === null)
  const [atBottom, setAtBottom] = useState(firstUnread.current === null)
  const [active, setActive] = useState(document.visibilityState === 'visible' && document.hasFocus())
  const confirmedRead = useRef(channel.lastReadMessageId ?? 0)
  const earliestId = useRef<number | null>(null)
  const messageScroll = useRef<HTMLDivElement>(null)
  const pinnedToBottom = useRef(firstUnread.current === null)
  const scrollBeforePage = useRef<{ height: number; top: number } | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const lifecycle = useRef<AbortController | null>(null)
  const suggestions = composerFocused && !suggestionsDismissed ? slashSuggestions(draft, Boolean(ruleDice), campaign?.ruleSystem) : []
  const activeSuggestion = suggestions[suggestionIndex]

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
      if (batch.length) earliestId.current = Math.min(earliestId.current ?? batch[0].id, batch[0].id)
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
          let after = cursor - 1
          while (!signal.aborted) {
            const missed = await api<Message[]>(`/channels/${id}/messages?after=${after}`, 'GET', undefined, signal)
            receive(missed)
            const next = missed.at(-1)?.id
            if (!next || next >= catchUpThrough || missed.length < pageSize) break
            after = next
          }
        }
        loaded = true
        if (catchUpFrom === cursor) {
          const ready = liveStream === stream && streamReady
          catchUpFrom = ready ? null : earliestId.current
          setSynchronized(ready)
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
        setPinRevision(current => current + 1)
        onTabletopChange?.(true)
        requestSync()
      })
      source.addEventListener('message', event => {
        if (source !== stream) return
        try {
          const payload = JSON.parse(event.data)
          if (payload.type === 'pins' && payload.channelId === id) setPinRevision(current => current + 1)
          if (payload.type === 'tabletop' && payload.channelId === id) {
            if (payload.ping) publishMapPing(payload.ping)
            else onTabletopChange?.(payload.campaignDetails === true)
          }
          if (payload.type === 'message' && payload.message?.channelId === id) {
            const message = payload.message as Message
            if (earliestId.current !== null && message.id < earliestId.current) {
              if (message.deleted) {
                setMessages(items => items.map(item => item.replyToId === message.id ? { ...item, replyDeleted: true } : item))
              }
              return
            }
            if (message.editedAt === null || earliestId.current !== null) receive([message])
          }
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
        setSynchronized(false)
        if (!quietReconnect) reportStatus('offline')
        if (loaded && catchUpFrom === null) catchUpFrom = earliestId.current
        const delay = quietReconnect ? 0 : Math.min(1000 * 2 ** attempts++, 10000)
        reconnectTimer = setTimeout(() => connect(quietReconnect), delay)
        if (!quietReconnect) requestSync()
      }
      source.addEventListener('error', () => reconnect())
      source.addEventListener('access', () => {
        if (signal.aborted || source !== stream) return
        setMessages([])
        setPins([])
        refreshServer()
        onTabletopChange?.(true)
        reconnect()
      })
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
  }, [id, onTabletopChange, refreshServer, reportStatus])

  useEffect(() => {
    const controller = new AbortController()
    api<Message[]>(`/channels/${id}/pins`, 'GET', undefined, controller.signal)
      .then(items => {
        if (controller.signal.aborted) return
        setPins(items)
        setPinError('')
      })
      .catch(error => {
        if (!controller.signal.aborted) setPinError(describeError(error))
      })
    return () => controller.abort()
  }, [id, pinRevision])

  useEffect(() => {
    if (!changedMessage || changedMessage.channelId !== id) return
    setMessages(items => earliestId.current !== null && changedMessage.id < earliestId.current
      ? items
      : mergeMessages(items, [changedMessage]))
  }, [changedMessage, id])

  useLayoutEffect(() => {
    const viewport = messageScroll.current
    if (!viewport || !visible) return
    const previous = scrollBeforePage.current
    if (previous) {
      viewport.scrollTop = viewport.scrollHeight - previous.height + previous.top
      scrollBeforePage.current = null
    }
    const targetId = jumpTarget ?? (!unreadReached ? firstUnread.current : null)
    const target = targetId === null ? null : viewport.querySelector<HTMLElement>(`[data-message-id="${targetId}"]`)
    if (target) {
      pinnedToBottom.current = false
      target.scrollIntoView({ block: jumpTarget ? 'center' : 'start' })
      if (targetId === firstUnread.current) setUnreadReached(true)
      if (jumpTarget) setJumpTarget(null)
    } else if (pinnedToBottom.current) {
      viewport.scrollTop = viewport.scrollHeight
    }
    setAtBottom(viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 4)
  }, [messages, jumpTarget, unreadReached, visible])

  useEffect(() => {
    const update = () => setActive(document.visibilityState === 'visible' && document.hasFocus())
    document.addEventListener('visibilitychange', update)
    window.addEventListener('focus', update)
    window.addEventListener('blur', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('focus', update)
      window.removeEventListener('blur', update)
    }
  }, [])

  const latest = messages.at(-1)?.id ?? 0
  useEffect(() => {
    if (!visible || !synchronized || initial || !active || !atBottom || !unreadReached || latest <= confirmedRead.current) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function markRead() {
      try {
        const result = await api<{ lastReadMessageId: number }>(
          `/channels/${id}/read`, 'PUT', { messageId: latest }, controller.signal)
        if (controller.signal.aborted) return
        confirmedRead.current = Math.max(confirmedRead.current, result.lastReadMessageId)
        updateReadPosition(id, confirmedRead.current)
      } catch (error) {
        if (!controller.signal.aborted && (!(error instanceof ApiError) || error.status >= 500)) {
          timer = setTimeout(markRead, 5000)
        }
      }
    }
    timer = setTimeout(markRead, 500)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [active, atBottom, id, initial, latest, synchronized, unreadReached, updateReadPosition, visible])

  useEffect(() => {
    if (!highlight) return
    const timer = setTimeout(() => setHighlight(null), 2500)
    return () => clearTimeout(timer)
  }, [highlight])

  useLayoutEffect(() => {
    const input = textarea.current
    if (!input || !visible || CSS.supports('field-sizing: content')) return
    input.style.height = 'auto'
    input.style.height = `${input.scrollHeight}px`
  }, [canSend, draft, visible])

  useEffect(() => {
    const viewport = messageScroll.current
    if (!viewport || !visible) return
    const resize = new ResizeObserver(() => {
      if (pinnedToBottom.current) viewport.scrollTop = viewport.scrollHeight
      setAtBottom(viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 4)
    })
    resize.observe(viewport)
    return () => resize.disconnect()
  }, [visible])

  useEffect(() => {
    if (menu === null) return
    const close = () => setMenu(null)
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [menu])

  async function loadOlder() {
    const firstId = messages[0]?.id
    if (!firstId || loadingOlder || jumping) return
    setLoadingOlder(true)
    setLoadError('')
    try {
      const batch = await api<Message[]>(`/channels/${id}/messages?before=${firstId}`, 'GET', undefined, lifecycle.current?.signal)
      const viewport = messageScroll.current
      if (viewport) scrollBeforePage.current = { height: viewport.scrollHeight, top: viewport.scrollTop }
      setHasOlder(batch.length >= pageSize)
      if (batch.length) earliestId.current = batch[0].id
      setMessages(items => mergeMessages(items, batch))
    } catch (error) {
      if (!lifecycle.current?.signal.aborted) setLoadError(describeError(error))
    } finally {
      setLoadingOlder(false)
    }
  }

  async function jumpToMessage(target: number) {
    if (jumping || loadingOlder) return
    setJumping(true)
    setLoadError('')
    try {
      let before = earliestId.current
      if (!messages.some(item => item.id === target)) {
        const signal = lifecycle.current?.signal
        const collected: Message[] = []
        while (before !== null && before > target && !signal?.aborted) {
          const batch = await api<Message[]>(`/channels/${id}/messages?before=${before}`, 'GET', undefined, signal)
          collected.push(...batch)
          setHasOlder(batch.length >= pageSize)
          if (!batch.length) break
          before = batch[0].id
        }
        if (signal?.aborted) return
        earliestId.current = before
        setMessages(items => mergeMessages(items, collected))
        if (!collected.some(item => item.id === target)) throw new Error('无法定位这条消息')
      }
      pinnedToBottom.current = false
      setHighlight(target)
      setJumpTarget(target)
    } catch (error) {
      if (!lifecycle.current?.signal.aborted) setLoadError(describeError(error))
    } finally {
      setJumping(false)
    }
  }

  async function togglePin(message: Message, pinned: boolean) {
    if (pinPending) return
    setMenu(null)
    setPinError('')
    setPinPending(true)
    try {
      await api(`/channels/${id}/pins/${message.id}`, pinned ? 'DELETE' : 'PUT')
      setPinRevision(current => current + 1)
    } catch (error) {
      setPinError(describeError(error))
      setPinsOpen(true)
    } finally {
      setPinPending(false)
    }
  }

  async function postMessage(body: string) {
    const message = await api<Message>(`/channels/${id}/messages`, 'POST', { body, replyToId: replyTo?.id })
    pinnedToBottom.current = true
    setMessages(items => mergeMessages(items, [message]))
  }

  async function send(event?: FormEvent) {
    event?.preventDefault()
    const body = draft.trim()
    if (!canSend || !body || sending) return
    setSendError('')
    setSending(true)
    try {
      await postMessage(body)
      setDraft(current => current === draft ? '' : current)
      setReplyTo(current => current?.id === replyTo?.id ? null : current)
      textarea.current?.focus()
    } catch (error) {
      setSendError(describeError(error))
    } finally {
      setSending(false)
    }
  }

  function updateDraft(value: string) {
    setDraft(value)
    setSuggestionsDismissed(false)
    setSuggestionIndex(0)
  }

  function insertSuggestion(value: string) {
    updateDraft(value)
    textarea.current?.focus()
  }

  function handleComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
    const sendKey = event.key === 'Enter' && !event.shiftKey && !window.matchMedia('(pointer: coarse)').matches
    if (activeSuggestion && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setSuggestionsDismissed(true)
        return
      }
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        const offset = event.key === 'ArrowUp' ? -1 : 1
        setSuggestionIndex(index => (index + offset + suggestions.length) % suggestions.length)
        return
      }
      if (event.key === 'Tab' || sendKey) {
        event.preventDefault()
        insertSuggestion(activeSuggestion.value)
        return
      }
    }
    if (sendKey) {
      event.preventDefault()
      void send()
    }
  }

  const authorRoles = new Map<number, string>()
  for (const person of campaign?.roster ?? []) {
    if (person.role === 'PLAYER') authorRoles.set(person.id, '玩家')
  }
  for (const person of campaign?.participants ?? []) {
    if (person.status === 'PLAYER') authorRoles.set(person.id, '玩家')
  }
  if (campaign?.myRole === 'PLAYER') authorRoles.set(user.id, '玩家')
  for (const person of campaign?.admins ?? []) authorRoles.set(person.id, '团务管理员')
  if (campaign?.host) authorRoles.set(campaign.host.id, '主持')
  const byId = new Map(messages.map(message => [message.id, message]))
  const pinnedIds = new Set(pins.map(message => message.id))
  return (
    <>
      {pinsOpen && (
        <section className="channel-pins" aria-label="频道置顶">
          <h2>频道置顶</h2>
          <div className="channel-pins-list">
            <ErrorText error={pinError} />
            {!pinError && !pins.length && <p className="muted">暂无置顶消息。</p>}
            {pins.map(message => <div key={message.id} className="channel-pin">
              <button className="message-reference" disabled={jumping || loadingOlder}
                onClick={() => {
                  setPinsOpen(false)
                  void jumpToMessage(message.id)
                }}>
                <span>{message.authorName} · {message.body}</span>
              </button>
              {canManage && <button className="icon-button" aria-label="取消置顶" disabled={pinPending}
                onClick={() => void togglePin(message, true)}><PinOff size={15} /></button>}
            </div>)}
          </div>
        </section>
      )}
      {!initial && !unreadReached && firstUnread.current !== null &&
        <button className="button subtle jump-unread" disabled={jumping || loadingOlder}
          onClick={() => void jumpToMessage(firstUnread.current!)}>{jumping ? '定位中…' : '跳到首条未读消息'}</button>}
      <div ref={messageScroll} className="message-scroll" onScroll={event => {
        const element = event.currentTarget
        const bottom = element.scrollHeight - element.scrollTop - element.clientHeight < 4
        pinnedToBottom.current = bottom
        setAtBottom(bottom)
      }}>
        <div className={`message-list${channel.kind === 'TABLETOP' ? ' room-record' : ''}`} aria-label="频道消息">
          {hasOlder && <button className="button subtle history" onClick={() => void loadOlder()} disabled={loadingOlder || jumping}><ArrowUp size={15} />{loadingOlder ? '加载中…' : '加载更早消息'}</button>}
          <ErrorText error={loadError} />
          {initial && <p className="muted loading-message">读取消息中…</p>}
          {!initial && !messages.length && !loadError && (
            <div className="channel-welcome">
              <span className="feature-icon">{channel.kind === 'TABLETOP' ? <Dices size={29} /> : <Hash size={29} />}</span>
              <h2>欢迎来到 {channel.name}</h2>
              <p>{canSend ? '发送第一条消息，开启这里的聊天。' : '此处还没有消息。'}</p>
            </div>
          )}
          {messages.map((message, index) => {
            const own = message.authorId === user.id
            const previous = messages[index - 1]
            const day = formatDay(message.createdAt)
            const newDay = !previous || formatDay(previous.createdAt) !== day
            const tabletop = channel.kind === 'TABLETOP'
            const followup = tabletop && !newDay && previous.authorId === message.authorId && !previous.deleted && !message.deleted
              && firstUnread.current !== message.id && Math.abs(Date.parse(message.createdAt) - Date.parse(previous.createdAt)) < 120000
            const original = message.replyToId ? byId.get(message.replyToId) : undefined
            return (
              <Fragment key={message.id}>
                {newDay && (tabletop ? <RoomDay date={message.createdAt} /> : <div className="day-marker"><span>{day}</span></div>)}
                {message.id === firstUnread.current && <div className="day-marker unread-marker"><span>未读消息</span></div>}
                <article data-message-id={message.id} className={`message ${tabletop && campaign?.host?.id === message.authorId ? 'room-host' : ''} ${followup ? 'room-followup' : ''} ${menu?.id === message.id ? 'menu-open' : ''} ${highlight === message.id ? 'message-highlight' : ''}`}>
                  {followup ? <time className="room-followup-time" dateTime={message.createdAt} aria-hidden="true">{formatTime(message.createdAt)}</time>
                    : <Avatar name={message.authorName} url={message.avatarUrl} />}
                  <div className="message-content">
                    <div className="message-byline">
                      <strong>{message.authorName}</strong>
                      {authorRoles.has(message.authorId) && <span className="author-role" title="当前跑团身份">{authorRoles.get(message.authorId)}</span>}
                      <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                    </div>
                    {!message.deleted && message.replyToId && (
                      <button className="message-reference" disabled={jumping || loadingOlder}
                        onClick={() => void jumpToMessage(message.replyToId!)}>
                        <Reply size={14} />
                        <span>{(original?.deleted || message.replyDeleted) ? '原消息已删除' : original
                          ? `${original.authorName} · ${original.body}` : `查看 ${message.replyAuthorName ?? ''} 的原消息`}</span>
                      </button>
                    )}
                    {!message.deleted && message.diceFormula ? tabletop ? <RoomRoll message={message} /> : (
                      <div className="dice-roll">
                        <div className="dice-roll-summary">
                          <span className="dice-roll-label"><Dices size={16} aria-hidden="true" /> {message.diceRuleName ?? '掷骰'}{message.diceCheckName ? ` · ${message.diceCheckName}` : ''}</span>
                          <code>{message.diceFormula}</code>
                          <strong>{message.diceTotal}</strong>
                        </div>
                        {message.diceOutcome && <p className="dice-outcome">{message.diceOutcome}</p>}
                        <small>逐骰结果 {message.diceRolls?.replaceAll(',', '、')}</small>
                      </div>
                    ) : <p className={message.deleted ? 'message-removed' : ''}>
                      {message.deleted ? '这条消息已删除' : message.body}
                      {message.editedAt && !message.deleted && <small>（已编辑）</small>}
                    </p>}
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
                          {canSend && <button onClick={() => {
                            setMenu(null)
                            setReplyTo(message)
                            textarea.current?.focus()
                          }}><Reply size={15} /> 回复消息</button>}
                          {canManage && <button disabled={pinPending} onClick={() => void togglePin(message, pinnedIds.has(message.id))}>
                            {pinnedIds.has(message.id) ? <><PinOff size={15} /> 取消置顶</> : <><Pin size={15} /> 置顶消息</>}
                          </button>}
                          {own && canSend && !message.diceFormula && <button onClick={() => {
                            setMenu(null)
                            openDialog({ type: 'message', action: 'edit', message })
                          }}><Pencil size={15} /> 编辑消息</button>}
                          {(own || (canManage && channel.permissions)) &&
                            <button className="text-danger" onClick={() => {
                              setMenu(null)
                              openDialog({ type: 'confirm', title: '删除消息', description: '删除后其他成员将无法阅读这条消息。', path: `/messages/${message.id}` })
                            }}><Trash2 size={15} /> 删除消息</button>}
                          {!own && <button onClick={() => {
                            setMenu(null)
                            openDialog({ type: 'message', action: 'report', message })
                          }}><Flag size={15} /> 举报消息</button>}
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
      {canSend ? <form className="composer" onSubmit={event => void send(event)}>
        <ErrorText error={sendError} />
        {replyTo && <div className="reply-draft">
          <Reply size={15} /><span>回复 {replyTo.authorName} · {replyTo.body}</span>
          <button type="button" className="icon-button" aria-label="取消回复" onClick={() => setReplyTo(null)}><X size={16} /></button>
        </div>}
        <div className="composer-box">
          {channel.kind === 'TABLETOP' && <button type="button" className="icon-button room-quick-roll" aria-label="快捷掷骰" title="快捷掷骰" disabled={!!draft.trim() && !draft.trim().startsWith('/roll')}
            onClick={() => insertSuggestion(draft.trim() ? draft : '/roll ')}><Dices size={19} /></button>}
          {activeSuggestion && <div className="slash-menu" id={suggestionListId} role="listbox" aria-label="聊天指令">
            {suggestions.map((suggestion, index) => <div key={suggestion.value} id={`${suggestionListId}-${index}`}
              className="slash-option" role="option" aria-selected={index === suggestionIndex}
              onPointerDown={event => event.preventDefault()} onPointerMove={() => setSuggestionIndex(index)}
              onClick={() => insertSuggestion(suggestion.value)}>
              <Terminal size={17} aria-hidden="true" />
              <span><code>{suggestion.label}</code><small>{suggestion.description}</small></span>
            </div>)}
          </div>}
          <textarea ref={textarea} aria-label="消息" placeholder={`发送消息到 #${channel.name}`} rows={1} value={draft} maxLength={4000} enterKeyHint="enter"
            aria-autocomplete="list" aria-controls={activeSuggestion ? suggestionListId : undefined}
            aria-activedescendant={activeSuggestion ? `${suggestionListId}-${suggestionIndex}` : undefined}
            onChange={event => updateDraft(event.target.value)} onKeyDown={handleComposerKey}
            onFocus={() => {
              setComposerFocused(true)
              setSuggestionsDismissed(false)
            }}
            onBlur={() => setComposerFocused(false)} />
          <button className="button send" aria-label="发送消息" title="发送消息" disabled={sending || !draft.trim()}
            onPointerDown={event => { if (document.activeElement === textarea.current) event.preventDefault() }}><Send size={17} /><span>发送</span></button>
        </div>
        <p className="composer-hint"><kbd>/roll</kbd> 查看指令 <span>·</span> <kbd>Enter</kbd> 发送 <span>·</span> <kbd>Shift + Enter</kbd> 换行</p>
      </form> : <div className="composer channel-read-only">
        <p role="status">{channel.kind === 'TABLETOP' ? '主聊天当前只读，可在「团务」查看你的身份和开团状态。' : '你可以阅读此频道的消息。'}</p>
      </div>}
    </>
  )
}
