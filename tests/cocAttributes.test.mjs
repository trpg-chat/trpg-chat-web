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
  assert.equal(calculateCocDerivedValues({ pow: '65', cthulhu_mythos: '100' }).sanityInitial, 0)
  assert.equal(calculateCocDerivedValues({ pow: '1200' }).sanityInitial, undefined)
  const dex = cocCharacterSheet.sections[1].fields.find(field => field.key === 'dex')
  assert.equal(dex.detail(sheet), '困难 38 · 极难 15')
  assert.equal(dex.detail({ dex: '1e2' }), '困难 50 · 极难 20')
  assert.match(dex.detail({ dex: '1200' }), /无法用于团内检定/)
  assert.match(dex.detail({ dex: '34.000000000000000001' }), /无法用于团内检定/)
  const initial = initialPlayState('COC7', sheet)
  assert.equal(initial.san_current, '68')
  assert.equal(initial.san_day_start, '68')
  assert.equal(initial.san_day_loss, '0')
  assert.equal(playFields('COC7', sheet).find(field => field.key === 'san_current').max, 68)
  const next = carryPlayState('COC7', { san_current: '82', san_session_start: '90', hp_current: '2', luck_current: '11' },
    sheet, { ...initial, hp_current: '7' }, initial)
  assert.deepEqual([next.san_current, next.san_day_start, next.san_day_loss, next.hp_current, next.luck_current], ['68', '90', '', '7', '11'])
  const returned = carryPlayState('COC7', { hp_current: '14', mp_current: '32', san_day_start: '75', san_day_loss: '9', credit_rating_current: '99' }, sheet, initial, initial)
  assert.deepEqual([returned.hp_current, returned.mp_current, returned.san_day_start, returned.san_day_loss, returned.credit_rating_current], ['9', '32', '75', '9', '99'])
})

test('Table II references keep the two periods, spending levels and card currency independent', async () => {
  const { financeFields } = await load('cocFinances')
  for (const [credit, classic, modern] of [
    [0, ['0.5', '0', '0.5'], ['10', '0', '10']],
    [9, ['9', '90', '2'], ['180', '1,800', '40']],
    [49, ['98', '2,450', '10'], ['1,960', '49,000', '200']],
    [89, ['445', '44,500', '50'], ['8,900', '890,000', '1,000']],
    [98, ['1,960', '196,000', '250'], ['39,200', '3,920,000', '5,000']],
    [99, ['50,000', '5,000,000+', '5,000'], ['1,000,000', '100,000,000+', '100,000']],
  ]) {
    for (const [era, expected] of [['1920s', classic], ['现代', modern]]) {
      const result = financeFields({ era, credit_rating: String(credit) })
      assert.deepEqual([result.referenceCash, result.referenceAssets, result.referenceSpending], expected.map(value => value + ' 美元'))
    }
  }
  const card = Object.freeze({ era: '现代', currency: '人民币', credit_rating: '25', cash: '120', asset_home: '15', spending_level: '40' })
  assert.equal(financeFields(card).referenceCash, '1,000 美元')
  assert.equal(financeFields(card).remaining, undefined)
  const converted = financeFields({ ...card, exchange_rate: '7' })
  assert.equal(converted.referenceCash, '7,000 人民币')
  assert.equal(converted.referenceSpending, '1,400 人民币')
  assert.equal(converted.remaining, '174,985 人民币')
})

test('explicit occupation attribute choices may use the lower available score', () => {
  const formula = { formula: 'EDU*2+MAX(DEX*2,APP*2)' }
  const values = { edu: '60', dex: '70', app: '35' }
  assert.equal(calculateCocOccupationPoints(formula, values), 260)
  assert.equal(calculateCocOccupationPoints(formula, { ...values, coc_occupation_attribute: 'app' }), 190)
  assert.equal(calculateCocOccupationPoints(formula, { ...values, dex: '', coc_occupation_attribute: 'app' }), 190)
  assert.equal(calculateCocOccupationPoints(formula, { ...values, dex: '1200' }), undefined)
})
