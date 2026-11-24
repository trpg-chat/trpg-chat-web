export type Role = 'OWNER' | 'ADMIN' | 'MEMBER'

export interface User {
  id: number
  email: string | null
  name: string
  avatarUrl: string | null
  platformAdmin: boolean
  personalCharacters?: boolean
}

export interface Server {
  id: number
  name: string
  iconUrl: string | null
  role: Role
}

export interface Category {
  id: number
  name: string
  position: number
}

export interface Channel {
  id: number
  name: string
  categoryId: number | null
  position: number
  privateChannel: boolean
  kind?: 'TEXT' | 'TABLETOP' | 'TICKET'
  permissions?: string[]
  lastReadMessageId?: number | null
  firstUnreadId?: number | null
}

export interface Member {
  id: number
  name: string
  avatarUrl: string | null
  role: Role
  online: boolean
}

export interface ServerDetails extends Server {
  permissions?: string[]
  categories: Category[]
  channels: Channel[]
  campaignLobbies?: { lobbyId: number; channelId: number }[]
  characterWorkshop?: boolean
  ruleDice?: boolean
  members: Member[]
}

export interface Invite {
  code: string
  expiresAt: string
}

export interface Message {
  id: number
  channelId: number
  authorId: number
  authorName: string
  avatarUrl: string | null
  body: string
  createdAt: string
  editedAt: string | null
  deleted: boolean
  replyToId?: number | null
  replyDeleted?: boolean | null
  replyAuthorName?: string | null
  diceFormula?: string | null
  diceRolls?: string | null
  diceTotal?: number | null
  diceRuleName?: string | null
  diceCheckName?: string | null
  diceOutcome?: string | null
}

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const configuredBase = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? ''

export const roleNames: Record<Role, string> = { OWNER: '服主', ADMIN: '管理员', MEMBER: '成员' }

export function hasPermission(scope: { permissions?: string[] }, permission: string, legacy = false) {
  return scope.permissions?.includes(permission) ?? legacy
}

export const apiUrl = (path: string) => `${configuredBase}/api${path}`

export function isUploadedServerIcon(url?: string | null) {
  return url?.startsWith('/api/servers/') ?? false
}

export function serverIconSrc(url: string | null) {
  return url && isUploadedServerIcon(url) ? apiUrl(url.slice('/api'.length)) : url
}

export const formatTime = (date: string) => new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
}).format(new Date(date))

export const formatDay = (date: string) => new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
}).format(new Date(date))

export const describeError = (error: unknown) => error instanceof Error ? error.message : '操作失败，请重试'

export async function api<T = void>(path: string, method = 'GET', body?: object, signal?: AbortSignal): Promise<T> {
  const multipart = body instanceof FormData
  const response = await fetch(apiUrl(path), {
    method,
    credentials: 'include',
    headers: body && !multipart ? { 'Content-Type': 'application/json' } : undefined,
    body: multipart ? body : body ? JSON.stringify(body) : undefined,
    signal,
  })

  if (response.status === 204) {
    return undefined as T
  }

  const data = await response.json().catch(() => undefined)
  if (!response.ok) {
    if (response.status === 401) {
      window.dispatchEvent(new Event('auth-expired'))
    }
    throw new ApiError(response.status, data?.message ?? '请求失败，请稍后重试')
  }

  return data as T
}

export function channelEvents(channelId: number) {
  const url = new URL(`${configuredBase}/events`, window.location.href)
  url.searchParams.set('channelId', String(channelId))
  return new EventSource(url, { withCredentials: true })
}

export function unreadEvents() {
  const url = new URL(`${configuredBase}/events`, window.location.href)
  url.searchParams.set('scope', 'unread')
  return new EventSource(url, { withCredentials: true })
}

export function inviteLink(code: string) {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('invite', code)
  return url.href
}

export function parseInvite(value: string) {
  const trimmed = value.trim()
  if (URL.canParse(trimmed)) {
    return new URL(trimmed).searchParams.get('invite') ?? ''
  }
  return trimmed
}

export async function joinInvite(value: string) {
  const code = parseInvite(value)
  if (!code) throw new Error('请输入有效的邀请链接或邀请码')
  try {
    return await api<Server>(`/invites/${encodeURIComponent(code)}/join`, 'POST')
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw new Error('邀请链接无效或已过期')
    throw error
  }
}
