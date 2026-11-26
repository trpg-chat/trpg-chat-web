import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'

const result = await build({ entryPoints: ['src/cocOccupationCache.ts'], bundle: true, write: false, format: 'esm', platform: 'node', define: { 'import.meta.env': '{}' } })
let version = 0
const freshModule = () => import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}#${++version}`)
const payload = { version: 'cy23.3plus-test', occupations: [{ id: 'cy23-row-4', sourceRow: 4, name: '会计师', credit: [30, 70], terms: '教育×4', formula: 'EDU*4', skills: '会计', description: '', marks: { 会计: '★' }, groups: [0, 0, 0, 0, 2] }] }
const storage = () => {
  const entries = new Map()
  return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), entries }
}

test('lazy loader deduplicates requests and reuses memory and session cache', async () => {
  globalThis.sessionStorage = storage()
  let calls = 0
  let release
  globalThis.fetch = async (url, options) => {
    calls++
    assert.equal(url, '/api/characters/coc/occupations')
    assert.equal(options.credentials, 'include')
    return new Promise(resolve => { release = () => resolve({ ok: true, status: 200, json: async () => payload }) })
  }
  const first = await freshModule()
  assert.equal(calls, 0, 'module import must not fetch occupations')
  const a = first.loadCocOccupations(), b = first.loadCocOccupations()
  assert.equal(a, b)
  assert.equal(calls, 1)
  release()
  assert.deepEqual(await a, payload.occupations)
  await first.loadCocOccupations()
  assert.equal(calls, 1)
  assert.equal(sessionStorage.entries.size, 1)
  const remounted = await freshModule()
  assert.deepEqual(await remounted.loadCocOccupations(), payload.occupations)
  assert.equal(calls, 1, 'fresh tab-session cache must avoid another request')
})

test('expired cache refetches, invalid payload rejects, and a retry is allowed', async () => {
  globalThis.sessionStorage = storage()
  sessionStorage.setItem('trpg.coc.occupations.v1:/api/characters/coc/occupations', JSON.stringify({ ...payload, fetchedAt: Date.now() - 3_600_001 }))
  let calls = 0
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ++calls === 1 ? { version: 'broken', occupations: [] } : payload })
  const cache = await freshModule()
  await assert.rejects(cache.loadCocOccupations(), /职业资料格式无效/)
  assert.deepEqual(await cache.loadCocOccupations(), payload.occupations)
  assert.equal(calls, 2)
})

test('unavailable session storage still permits network and memory caching', async () => {
  globalThis.sessionStorage = { getItem() { throw new Error('disabled') }, setItem() { throw new Error('full') } }
  let calls = 0
  globalThis.fetch = async () => { calls++; return { ok: true, status: 200, json: async () => payload } }
  const cache = await freshModule()
  await cache.loadCocOccupations()
  await cache.loadCocOccupations()
  assert.equal(calls, 1)
})
