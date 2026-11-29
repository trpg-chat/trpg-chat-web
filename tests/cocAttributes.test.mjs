import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'

async function load(file) {
  const bundle = await build({ entryPoints: [`src/${file}.ts`], bundle: true, write: false, format: 'esm' })
  return import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`)
}

const { cocAgeRule, rollCocInvestigator, allocateCocAgeDeduction } = await load('cocCharacterCreation')
const { calculateCocDerivedValues, cocCharacterSheet } = await load('cocCharacterSheet')
const { initialPlayState, playFields, carryPlayState } = await load('characterPlayState')
const { calculateCocOccupationPoints } = await load('cocOccupationLibrary')

test('age table at both ends of every band', () => {
  for (const [youngest, oldest, deduction, appearance, educationChecks] of [
    [15, 19, 5, 0, 0], [20, 39, 0, 0, 1], [40, 49, 5, 5, 2], [50, 59, 10, 10, 3],
    [60, 69, 20, 15, 4], [70, 79, 40, 20, 4], [80, 89, 80, 25, 4],
  ]) {
    for (const age of [youngest, oldest]) {
      const rule = cocAgeRule(age)
      assert.deepEqual([rule.deduction, rule.appearance, rule.educationChecks], [deduction, appearance, educationChecks])
    }
  }
  for (const age of [14, 90, NaN]) assert.equal(rollCocInvestigator(age, () => assert.fail()), undefined)
})

test('a teenager rolls luck twice and allocates exactly five points without reapplying prior deductions', () => {
  let rolls = 0
  const roll = rollCocInvestigator(18, sides => {
    assert.equal(sides, 6)
    return ++rolls > 24 ? 6 : 1
  })
  assert.deepEqual(roll.luck, [15, 90])
  assert.deepEqual([roll.values.luck_initial, roll.values.edu], ['90', '35'])
  assert.equal(allocateCocAgeDeduction(roll, { str: '2', siz: '2' }), undefined)
  assert.equal(allocateCocAgeDeduction(roll, { str: '6', siz: '-1' }), undefined)
  const final = allocateCocAgeDeduction(roll, { str: '3', siz: '2' })
  assert.deepEqual([final.str, final.siz], ['12', '38'])
  assert.equal(allocateCocAgeDeduction(roll, { siz: '5' }).str, '15')
})

test('EDU checks compare against the updated score, ties do not improve and EDU caps at 99', () => {
  const checks = [90, 91, 99, 100]
  const sidesSeen = []
  const roll = rollCocInvestigator(80, sides => {
    sidesSeen.push(sides)
    return sides === 6 ? 6 : sides === 100 ? checks.shift() : 10
  })
  assert.deepEqual(roll.checks.map(check => check.before), [90, 90, 99, 99])
  assert.equal(sidesSeen.filter(sides => sides === 10).length, 2)
  assert.equal(roll.values.edu, '99')
  assert.equal(roll.values.app, '65')
  assert.equal(allocateCocAgeDeduction(roll, { str: '40', con: '30', dex: '10' }).dex, '80')
})

test('legacy numeric readings, thresholds, sanity and session state use the same card values', () => {
  const sheet = { pow: '1e2', cthulhu_mythos: '31', age: '40', str: '65', siz: '60', dex: '77', con: '35', int: '60' }
  const derived = calculateCocDerivedValues(sheet)
  assert.equal(derived.hpMax, 9)
  assert.equal(derived.mpMax, 20)
  assert.equal(derived.move, 8)
  assert.equal(derived.interestPoints, 120)
  assert.equal(derived.sanityInitial, 68)
  assert.equal(derived.sanityMax, 68)
  assert.equal(calculateCocDerivedValues({ pow: '100' }).sanityInitial, 99)
  assert.equal(calculateCocDerivedValues({ pow: '1200' }).sanityInitial, undefined)
  const dex = cocCharacterSheet.sections[1].fields.find(field => field.key === 'dex')
  assert.equal(dex.detail(sheet), '困难 38 · 极难 15')
  assert.equal(dex.detail({ dex: '1e2' }), '困难 50 · 极难 20')
  assert.match(dex.detail({ dex: '1200' }), /无法用于团内检定/)
  assert.match(dex.detail({ dex: '34.000000000000000001' }), /无法用于团内检定/)
  const initial = initialPlayState('COC7', sheet)
  assert.equal(initial.san_current, '68')
  assert.equal(initial.san_session_start, '68')
  assert.equal(playFields('COC7', sheet).find(field => field.key === 'san_current').max, 68)
  const next = carryPlayState('COC7', { san_current: '82', san_session_start: '90', hp_current: '2', luck_current: '11' },
    sheet, { ...initial, hp_current: '7' }, initial)
  assert.deepEqual([next.san_current, next.san_session_start, next.hp_current, next.luck_current], ['68', '68', '7', '11'])
})

test('explicit occupation attribute choices may use the lower available score', () => {
  const formula = { formula: 'EDU*2+MAX(DEX*2,APP*2)' }
  const values = { edu: '60', dex: '70', app: '35' }
  assert.equal(calculateCocOccupationPoints(formula, values), 260)
  assert.equal(calculateCocOccupationPoints(formula, { ...values, coc_occupation_attribute: 'app' }), 190)
  assert.equal(calculateCocOccupationPoints(formula, { ...values, dex: '', coc_occupation_attribute: 'app' }), 190)
  assert.equal(calculateCocOccupationPoints(formula, { ...values, dex: '1200' }), undefined)
})
