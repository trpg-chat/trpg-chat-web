import { useLayoutEffect, useRef, useState } from 'react'
import { apiUrl } from './api'
import type { SheetValues } from './characterSheetTypes'
import type { CocSkillDraft } from './CocCustomSkillEditor'
import type { CocSkillPoints } from './cocSkillPoints'

export type DraftSystem = 'COC7' | 'DND2024'

export interface DraftContent {
  name: string
  values: SheetValues
  section?: number
  coc?: { points: CocSkillPoints; skills: CocSkillDraft[]; choiceText?: SheetValues; drawer?: DrawerDraft }
}

export interface DrawerDraft { field: string; text: string }

export interface DrawerDraftControl {
  current?: DrawerDraft
  update: (field: string, text?: string) => void
}

interface StoredDraft {
  version: 1
  revision: string
  content: DraftContent
}

export interface DraftSession {
  userId: number
  system: DraftSystem
  initial?: StoredDraft
  onDiscard: () => void
}

export const draftSystems: readonly DraftSystem[] = ['COC7', 'DND2024']

function storageKey(userId: number, system: DraftSystem) {
  return ['trpg.character-draft', apiUrl('/characters'), userId, system].join(':')
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function strings(value: unknown): value is SheetValues {
  return record(value) && Object.values(value).every(item => typeof item === 'string')
}

function cocContent(value: unknown): boolean {
  if (!record(value) || !record(value.points) || !Array.isArray(value.skills)) return false
  const { parts, bases, interest } = value.points
  const number = (item: unknown) => Number.isSafeInteger(item)
  const draftNumber = (item: unknown) => item === '' || number(item)
  return record(parts) && Object.values(parts).every(item => Array.isArray(item) && item.length === 2 && item.every(number))
    && record(bases) && Object.values(bases).every(number)
    && record(interest) && Object.values(interest).every(number)
    && value.skills.every(skill => record(skill) && typeof skill.id === 'string' && typeof skill.name === 'string'
      && typeof skill.career === 'boolean' && [skill.base, skill.occupation, skill.interest].every(draftNumber)
      && (skill.growth === undefined || draftNumber(skill.growth)))
    && (value.choiceText === undefined || strings(value.choiceText))
    && (value.drawer === undefined || record(value.drawer) && typeof value.drawer.field === 'string' && typeof value.drawer.text === 'string')
}

function readStoredDraft(key: string): StoredDraft | undefined {
  const raw = localStorage.getItem(key)
  if (!raw) return
  let saved: unknown
  try { saved = JSON.parse(raw) }
  catch { return undefined }
  if (!record(saved) || saved.version !== 1 || typeof saved.revision !== 'string' || !record(saved.content)) return
  const { name, values, section, coc } = saved.content
  if (typeof name === 'string' && strings(values) && (section === undefined || Number.isSafeInteger(section))
    && (coc === undefined || cocContent(coc))) return saved as unknown as StoredDraft
}

export function readCharacterDraft(userId: number, system: DraftSystem) {
  try { return readStoredDraft(storageKey(userId, system)) }
  catch { return undefined }
}

export function draftSystemFromUrl(): DraftSystem | undefined {
  const value = new URLSearchParams(window.location.search).get('draft')
  return draftSystems.find(system => system === value)
}

export function setCharacterDraftUrl(system?: DraftSystem) {
  const url = new URL(window.location.href)
  if (system) {
    url.searchParams.set('draft', system)
    url.searchParams.delete('character')
  } else url.searchParams.delete('draft')
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url)
}

function removeDraft(key: string, revision: string | undefined) {
  if (revision && readStoredDraft(key)?.revision === revision) localStorage.removeItem(key)
}

type Status = 'empty' | 'restored' | 'saved' | 'failed' | 'remove-failed' | 'conflict'

const descriptions: Record<Status, string> = {
  empty: '开始填写后，草稿会自动保存在此浏览器。',
  restored: '已恢复本机草稿。继续填写时会自动保存。',
  saved: '本机草稿已保存。',
  failed: '无法保存本机草稿。请先正式保存角色卡，再刷新或离开。',
  'remove-failed': '无法删除本机草稿，请重试。',
  conflict: '此草稿已在另一个标签页更新。当前修改暂留在本页，可正式保存为角色卡，或重新打开本机草稿。',
}

export function useCharacterCardDraft(session: DraftSession | undefined, content: DraftContent, changed: boolean) {
  const key = session && storageKey(session.userId, session.system)
  const revision = useRef(session?.initial?.revision)
  const lastContent = useRef(session?.initial && JSON.stringify(session.initial.content))
  const signature = key && JSON.stringify(content)
  const [status, setStatus] = useState<Status>(session?.initial ? 'restored' : 'empty')

  useLayoutEffect(() => {
    if (!key || signature === lastContent.current) return
    try {
      if (readStoredDraft(key)?.revision !== revision.current) {
        setStatus('conflict')
        return
      }
      if (changed) {
        const nextRevision = Array.from(crypto.getRandomValues(new Uint32Array(4)), word => word.toString(16).padStart(8, '0')).join('')
        localStorage.setItem(key, JSON.stringify({ version: 1, revision: nextRevision, content }))
        revision.current = nextRevision
        setStatus('saved')
      } else if (revision.current) {
        removeDraft(key, revision.current)
        revision.current = undefined
        setStatus('empty')
      }
      lastContent.current = signature
    } catch { setStatus('failed') }
  }, [changed, content, key, signature])

  async function save<T>(request: () => Promise<T>) {
    const submittedRevision = revision.current
    const result = await request()
    if (key && revision.current === submittedRevision) {
      try { removeDraft(key, submittedRevision) }
      catch { setStatus('remove-failed') }
    }
    return result
  }

  function discard() {
    if (!session || !key || !window.confirm('放弃这张未完成的角色卡并删除本机草稿？')) return
    try {
      removeDraft(key, revision.current)
      session.onDiscard()
    } catch { setStatus('remove-failed') }
  }

  const message = session && <p role="status"
    className={status.endsWith('failed') || status === 'conflict' ? 'form-error' : 'muted'}>{descriptions[status]}</p>
  const discardButton = session && <button type="button" className="button subtle" onClick={discard}>放弃草稿</button>

  return {
    save, message, discardButton,
    notice: session && <div className="character-draft-notice">{message}{discardButton}</div>,
  }
}
