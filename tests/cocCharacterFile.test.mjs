import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/cocCharacterFile.ts', import.meta.url))],
  bundle: true, write: false, format: 'esm', platform: 'node',
})
const { encodeCocCharacterFile, decodeCocCharacterFile } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
)

const data = {
  art_craft_specialty: '摄影', science_specialty: '数学', spot_hidden: '65',
  coc_interest_allocations: '{"spot_hidden":15}', coc_custom_skills: '[]', legacy_field: '旧卡原有字段',
}
const file = () => JSON.parse(encodeCocCharacterFile({ name: '调查员', revision: 4, data }))

test('uses a versioned CoC envelope and preserves base data and source revision', () => {
  const value = file()
  assert.equal(value.format, 'trpg-chat.coc-character')
  assert.equal(value.version, 1)
  const decoded = decodeCocCharacterFile(`\uFEFF${JSON.stringify(value)}`)
  assert.equal(decoded.sourceRevision, 4)
  assert.deepEqual({ ...decoded.character, data: { ...decoded.character.data } }, value.character)
  assert.deepEqual(value.character.data, data)
})

test('drops original identities, share state and session fields', () => {
  const value = file()
  const metadata = { id: '9', ownerId: '12', revision: '4', shareToken: 'old-token', hp_current: '2', session_id: '3' }
  Object.assign(value, metadata)
  Object.assign(value.character, metadata)
  Object.assign(value.character.data, metadata)
  const decoded = decodeCocCharacterFile(JSON.stringify(value))
  assert.deepEqual(Object.keys(decoded.character).sort(), ['data', 'name', 'system'])
  assert.deepEqual({ ...decoded.character.data }, data)
  const encoded = JSON.parse(encodeCocCharacterFile({ name: '调查员', revision: 4, data: { ...data, ...metadata } }))
  assert.deepEqual(encoded.character.data, data)
})

test('rejects broken, foreign or unknown-version files', () => {
  assert.throws(() => decodeCocCharacterFile('{broken'), /无法读取 JSON/)
  assert.throws(() => decodeCocCharacterFile(JSON.stringify({ name: '外部卡' })), /请选择从营火导出/)
  assert.throws(() => decodeCocCharacterFile(JSON.stringify({ ...file(), version: 2 })), /版本暂不支持/)
  const wrongSystem = file()
  wrongSystem.character.system = 'DND2024'
  assert.throws(() => decodeCocCharacterFile(JSON.stringify(wrongSystem)), /CoC 第七版/)
})

test('checks field shape, capacity and unsupported image sources before preview', () => {
  const value = file()
  const replace = (data) => JSON.stringify({ ...value, character: { ...value.character, data } })
  assert.throws(() => decodeCocCharacterFile(replace({ notes: [] })), /字段名称或内容类型无效/)
  assert.throws(() => decodeCocCharacterFile(replace({ notes: 'x'.repeat(4001) })), /最多 4000/)
  assert.throws(() => decodeCocCharacterFile(replace(Object.fromEntries(Array.from({length:257}, (_, index) => [`field-${index}`, ''])))), /最多可包含 256/)
  assert.throws(() => decodeCocCharacterFile(replace({ portrait: 'https://example.test/photo.jpg' })), /有效的 JPEG/)
  assert.throws(() => decodeCocCharacterFile(replace({ portrait: 'data:image/svg+xml,<svg/>' })), /有效的 JPEG/)
  assert.throws(() => decodeCocCharacterFile(replace({ portrait: 'data:image/jpeg;base64,//j/2Q==' })), /有效的 JPEG/)
})
