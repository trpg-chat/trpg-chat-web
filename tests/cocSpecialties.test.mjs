import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const result = await build({
  stdin: {
    contents: "export * from './cocSpecialties'; export * from './cocSkillPoints'",
    resolveDir: fileURLToPath(new URL('../src/', import.meta.url)),
  },
  bundle: true, format: 'esm', write: false,
})
const { cocSpecialtyOptions, cocSkillRows } = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`
)

test('each named specialty slot has distinct editable suggestions, including numbered rows', () => {
  for (const row of cocSkillRows.filter(row => row.specialty)) {
    const choices = cocSpecialtyOptions(row.key)
    assert.ok(choices.length > 1, row.key)
    assert.equal(choices.length, new Set(choices).size)
  }
  assert.deepEqual(cocSpecialtyOptions('art_craft_three'), cocSpecialtyOptions('art_craft'))
  assert.deepEqual(cocSpecialtyOptions('language_own'), cocSpecialtyOptions('language_other_two'))
})

test('occupation hints prioritize known suggestions without altering the shared list', () => {
  assert.equal(cocSpecialtyOptions('science_two', '生物')[0], '生物学')
  assert.equal(cocSpecialtyOptions('art_craft', '摄影')[0], '摄影')
  assert.deepEqual(cocSpecialtyOptions('art_craft', '自定义提示'), cocSpecialtyOptions('art_craft'))
  assert.equal(cocSpecialtyOptions('science')[0], '数学')
})
