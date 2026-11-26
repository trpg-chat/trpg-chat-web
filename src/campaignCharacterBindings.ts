import { api, ApiError } from './api'
import type { PlaySystem } from './characterPlayState'
import type { SheetValues } from './characterSheetTypes'

export type CardOption = { characterId: number; name: string; system: string; revision: number }
export type Binding = {
  userId: number
  userName: string
  characterId: number
  name: string
  system: string
  revision: number
  characterLocked: boolean
  versionLocked: boolean
  data?: SheetValues
}
export type Change = {
  id: number
  userId: number
  userName: string
  characterId: number
  name: string
  revision: number
  system: PlaySystem
  fromCharacterId: number
  fromName: string
  fromRevision: number
  reason: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED'
}
export type Governance = { bindings: Binding[]; requests: Change[]; canReview: boolean; canBind: boolean }

export async function readCharacterGovernance(channelId: number, signal: AbortSignal) {
  try {
    return await api<Governance>(`/channels/${channelId}/campaign/character-bindings`, 'GET', undefined, signal)
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 404) return null
    throw cause
  }
}
