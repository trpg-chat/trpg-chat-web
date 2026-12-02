import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const result = await build({
  stdin: {
    contents: "export * from './cocRollParameters'; export * from './cocRollSkillContext'",
    resolveDir: fileURLToPath(new URL('../src/', import.meta.url)),
  },
  bundle: true, format: 'esm', write: false,
})
const { cocRecordParameter, cocRollSkillContext, inferCocWeaponChance, parseLegacyCocParameter, resolveCocCheck,
  updateCocRecordParameter } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`)

test('official weapon ranges, shot order and mixed damage dice retain their parameters', () => {
  assert.deepEqual(parseLegacyCocParameter('range', '10/20/50 码'), [10, 20, 50].map(value => ({ mode: 'fixed', value, unit: '码' })))
  assert.deepEqual(parseLegacyCocParameter('attacks', '1（最多 3）或全自动'), [
    { mode: 'fixed', value: 1 }, { mode: 'fixed', value: 3, unit: '最多' }, { mode: 'fixed', value: 0, unit: '全自动' },
  ])
  assert.deepEqual(parseLegacyCocParameter('damage', '1D8+1D6+3+1/2DB'), [{
    mode: 'dice', dice: [{ count: 1, sides: 8 }, { count: 1, sides: 6 }], modifier: 3, db: 0.5,
  }])
  assert.equal(parseLegacyCocParameter('damage', '1D6+燃烧'), undefined)
})

test('editable parameters round-trip with the old display field, without consuming conditional notes', () => {
  const original = { id: 'card-row', name: 'Test', chance: '由守秘人决定', notes: '额外规则' }
  assert.equal(cocRecordParameter(original, 'chance'), undefined)
  const formula = parseLegacyCocParameter('chance', 'DEX/2')
  const updated = updateCocRecordParameter(original, 'chance', formula, {})
  assert.equal(updated.chance, 'DEX ÷ 2')
  assert.equal(updated.notes, original.notes)
  assert.deepEqual(cocRecordParameter(JSON.parse(JSON.stringify(updated)), 'chance'), formula)
  assert.deepEqual(resolveCocCheck(formula, cocRollSkillContext({ dex: '73' }).context), { regular: 36, hard: 18, extreme: 7 })
  assert.equal(resolveCocCheck(formula, cocRollSkillContext({}).context), undefined)
  const sum = parseLegacyCocParameter('chance', 'DEX/2+EDU*2')
  assert.deepEqual(resolveCocCheck(sum, cocRollSkillContext({ dex: '73', edu: '60' }).context),
    { regular: 156, hard: 78, extreme: 31 })
})

test('official skill links use the current card total and preserve zero instead of the base value', () => {
  for (const [handgun, regular] of [['61', 61], ['0', 0]]) {
    const { context, options } = cocRollSkillContext({ firearms_handgun: handgun })
    const parameter = inferCocWeaponChance('射击（手枪）', options)
    assert.equal(resolveCocCheck(parameter, context).regular, regular)
  }
  const { context, options } = cocRollSkillContext({
    firearms_other_two: '72', firearms_other_two_specialty: '步枪 / 霰弹枪',
  })
  assert.equal(resolveCocCheck(inferCocWeaponChance('射击（步枪/霰弹枪）', options), context).regular, 72)
})
