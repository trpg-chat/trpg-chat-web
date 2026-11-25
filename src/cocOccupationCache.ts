import { useCallback, useEffect, useState } from 'react'
import { api, apiUrl, describeError } from './api'
import type { CocOccupationTemplate } from './cocOccupationLibrary'

const cacheDuration = 60 * 60 * 1000
const storageKey = `trpg.coc.occupations.v1:${apiUrl('/characters/coc/occupations')}`
interface CatalogResponse { version: string; occupations: readonly CocOccupationTemplate[] }
interface CachedCatalog extends CatalogResponse { fetchedAt: number }
let memory: CachedCatalog | undefined
let pending: Promise<readonly CocOccupationTemplate[]> | undefined

export interface CocOccupationCatalog {
  occupations: readonly CocOccupationTemplate[]
  loading: boolean
  error: string
  reload: () => void
}

function validCatalog(value: unknown): value is CatalogResponse {
  if (!value || typeof value !== 'object') return false
  const { version, occupations } = value as Partial<CatalogResponse>
  if (typeof version !== 'string' || !version || !Array.isArray(occupations) || !occupations.length || occupations.length > 2000) return false
  const ids = new Set<string>()
  return occupations.every(item => {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !/^cy23-row-\d+$/.test(item.id)
      || ids.has(item.id) || !Number.isSafeInteger(item.sourceRow)
      || !['name', 'terms', 'formula', 'skills', 'description'].every(key => typeof item[key] === 'string')
      || !Array.isArray(item.credit) || item.credit.length !== 2 || !item.credit.every(Number.isSafeInteger)
      || !Array.isArray(item.groups) || item.groups.length !== 5 || !item.groups.every((count: number) => Number.isSafeInteger(count) && count >= 0)
      || !item.marks || typeof item.marks !== 'object' || Array.isArray(item.marks)
      || !Object.values(item.marks).every(mark => typeof mark === 'string')) return false
    ids.add(item.id)
    return true
  })
}

function cachedCatalog(): CachedCatalog | undefined {
  if (memory) return memory
  try {
    const raw = sessionStorage.getItem(storageKey)
    if (!raw) return undefined
    const parsed: unknown = JSON.parse(raw)
    if (validCatalog(parsed) && 'fetchedAt' in parsed && typeof parsed.fetchedAt === 'number'
      && parsed.fetchedAt > 0 && parsed.fetchedAt <= Date.now()) memory = parsed as CachedCatalog
  } catch {
    // Private browsing or storage capacity does not prevent loading occupations.
  }
  return memory
}

/** First use fetches; repeated editors reuse one request and an hour-long cache. */
export function loadCocOccupations(force = false): Promise<readonly CocOccupationTemplate[]> {
  const cached = cachedCatalog()
  if (!force && cached && Date.now() - cached.fetchedAt < cacheDuration) return Promise.resolve(cached.occupations)
  if (pending) return pending
  pending = api<unknown>('/characters/coc/occupations').then(response => {
    if (!validCatalog(response)) throw new Error('职业资料格式无效，请重新加载')
    memory = { ...response, fetchedAt: Date.now() }
    try { sessionStorage.setItem(storageKey, JSON.stringify(memory)) } catch { /* Memory cache remains available. */ }
    return memory.occupations
  }).finally(() => { pending = undefined })
  return pending
}

export function useCocOccupations(enabled = true): CocOccupationCatalog {
  const [state, setState] = useState(() => ({ occupations: enabled ? cachedCatalog()?.occupations ?? [] : [], loading: enabled, error: '' }))
  const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    if (!enabled) return
    let active = true
    setState(previous => ({ ...previous, loading: true, error: '' }))
    loadCocOccupations(revision > 0).then(occupations => {
      if (active) setState({ occupations, loading: false, error: '' })
    }).catch(error => {
      if (active) setState(previous => ({ ...previous, loading: false, error: describeError(error) }))
    })
    return () => { active = false }
  }, [enabled, revision])
  return { ...state, reload }
}
