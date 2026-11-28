import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'

const result = await build({ entryPoints: ['src/cocOccupationLibrary.ts'], bundle: true, write: false, format: 'esm', platform: 'node' })
const library = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`)
const backendCatalog = await readFile(new URL('../../../backend/src/main/resources/coc/occupations.json', import.meta.url), 'utf8')
  .then(raw => JSON.parse(raw).occupations, error => {
    if (error.code !== 'ENOENT') throw error
  })
const { calculateCocOccupationPoints: points, findCocOccupation: lookupOccupation, cocOccupationFormulaField: recipe,
  customCocOccupationPoints, hasIncompleteCocOccupationFormula, getCocOccupationChoiceGroups,
  getCocOccupationSkillStatus, getCocOccupationSpecialtyHint, cocOccupationLabelsMatch, searchCocOccupations } = library
const sample = [
  { id: 'cy23-row-4', sourceRow: 4, marks: { 侦察: '★' }, groups: [0, 0, 0, 0, 2] },
  { id: 'cy23-row-6', sourceRow: 6, marks: { 取悦: '☯', '技艺①': '★表演' }, groups: [0, 0, 2, 0, 0] },
  ...[11, 15, 17, 47, 91, 93, 116, 210].map(sourceRow => ({ id: `cy23-row-${sourceRow}`, sourceRow })),
]
const findCocOccupation = id => lookupOccupation(id, backendCatalog ?? sample)

test('all 229 workbook rows retain distinct stable identities, including duplicate names', { skip: !backendCatalog }, () => {
  const occupations = backendCatalog
  assert.equal(occupations.length, 229)
  assert.equal(new Set(occupations.map(item => item.id)).size, 229)
  assert.deepEqual(occupations.map(item => item.sourceRow), Array.from({ length: 229 }, (_, index) => index + 4))
  const artists = occupations.filter(item => item.name === '艺术家')
  assert.equal(artists.length, 2)
  assert.notEqual(artists[0].id, artists[1].id)
  for (const item of occupations) {
    assert.equal(item.groups.length, 5)
    assert.ok(item.credit[0] >= 0 && item.credit[1] <= 99 && item.credit[0] <= item.credit[1])
    assert.ok(item.name && item.skills && item.terms)
  }
})

test('every source formula computes exact totals, including MAX alternatives', () => {
  const values = { edu: '60', app: '40', str: '70', dex: '80', pow: '50' }
  const expected = {
    'EDU*4': 240, 'EDU*2+DEX*2': 280, 'EDU*2+APP*2': 200, 'EDU*2+STR*2': 260,
    'EDU*2+MAX(STR*2,DEX*2)': 280, 'EDU*2+MAX(APP*2,POW*2)': 220,
    'EDU*2+MAX(DEX*2,POW*2)': 280, 'EDU*2+MAX(DEX*2,APP*2)': 280,
    'EDU*2+MAX(DEX*2,APP*2,STR*2)': 280, 'EDU*2+MAX(POW*2,DEX*2)': 280,
    'EDU*2+MAX(EDU*2,APP*2)': 240, 'EDU*2+MAX(APP*2,DEX*2)': 280,
  }
  if (backendCatalog) {
    assert.equal(new Set(backendCatalog.map(item => item.formula)).size, 12)
    for (const item of backendCatalog) assert.equal(points(item, values), expected[item.formula], item.name)
  }
  for (const [formula, total] of Object.entries(expected)) assert.equal(points({ formula }, values), total, formula)
  assert.equal(points({ formula: 'EDU*2+MAX(DEX*2,APP*2,STR*2)' }, { ...values, str: '90' }), 300)
  assert.equal(points({ formula: 'EDU*2+MAX(DEX*2,APP*2)' }, { ...values, app: '' }), undefined)
  assert.equal(points({ formula: 'EDU*4;alert(1)' }, values), undefined)
  assert.equal(points({ formula: 'EDU*4' }, { edu: '-1' }), undefined)
})

test('occupation search matches name and edition keywords and normalizes fullwidth formulas', () => {
  const occupations = [
    { name: '艺术家', variant: '基础职业', terms: '教育×2＋外貌或意志×2', formula: 'EDU*2+MAX(APP*2,POW*2)' },
    { name: '艺术家', variant: '克苏鲁煤气灯', terms: '教育×2＋外貌或敏捷×2', formula: 'EDU*2+MAX(APP*2,DEX*2)' },
    { name: '会计师', terms: '教育×4', formula: 'EDU*4' },
  ]
  assert.deepEqual(searchCocOccupations(occupations, ' 艺术家 '), occupations.slice(0, 2))
  assert.deepEqual(searchCocOccupations(occupations, '艺 术 家'), occupations.slice(0, 2))
  assert.deepEqual(searchCocOccupations(occupations, '艺术家 煤气灯'), [occupations[1]])
  assert.deepEqual(searchCocOccupations(occupations, '煤气灯 艺术家'), [occupations[1]])
  assert.deepEqual(searchCocOccupations(occupations, '艺术家 · 克苏鲁煤气灯 · 教育×2＋外貌或敏捷×2'), [occupations[1]])
  assert.deepEqual(searchCocOccupations(occupations, '会计师·教育×4'), [occupations[2]])
  assert.deepEqual(searchCocOccupations(occupations, 'ｅｄｕ × ４'), [occupations[2]])
  assert.deepEqual(searchCocOccupations(occupations, '教育 × 4'), [occupations[2]])
  assert.deepEqual(searchCocOccupations(occupations, 'EDU * 2 + MAX ( APP * 2, DEX * 2 )'), [occupations[1]])
  assert.deepEqual(searchCocOccupations(occupations, 'EDU * 2 + MAX ( APP * 2, STR * 2 )'), [])
  assert.deepEqual(searchCocOccupations(occupations, ''), occupations)
})

test('every occupation can be found by its displayed option text', { skip: !backendCatalog }, () => {
  for (const occupation of backendCatalog) {
    const label = [occupation.name, occupation.variant, occupation.terms].filter(Boolean).join(' · ')
    assert.ok(searchCocOccupations(backendCatalog, label).includes(occupation), label)
  }
})

test('previous saved preset references resolve to original-era equivalents', () => {
  for (const id of ['antiquarian', 'artist-pow', 'artist-dex', 'athlete-str', 'drifter-app', 'zealot-pow', 'police-detective-dex', 'private-investigator-str']) {
    assert.ok(findCocOccupation(id), id)
    assert.ok(findCocOccupation(id).sourceRow < 208, id)
  }
  assert.equal(findCocOccupation('artist-pow').sourceRow, 15)
  assert.equal(findCocOccupation('cy23-row-210').sourceRow, 210)
  assert.equal(findCocOccupation('unrecognized'), undefined)
})

test('matrix choices and specialty hints remain separate from fixed eligibility', () => {
  const accountant = findCocOccupation('cy23-row-4')
  assert.deepEqual(getCocOccupationChoiceGroups(accountant).map(group => [group.id, group.count, group.mark]), [['group-4', 2, '']])
  assert.equal(getCocOccupationSkillStatus(accountant, '侦查'), 'fixed')
  assert.equal(getCocOccupationSkillStatus(accountant, '克苏鲁神话'), 'other')
  const actor = findCocOccupation('cy23-row-6')
  const social = getCocOccupationChoiceGroups(actor).find(group => group.mark === '☯')
  assert.equal(social.count, 2)
  assert.ok(social.candidateLabels.includes('取悦'))
  assert.equal(getCocOccupationSkillStatus(actor, '取悦'), 'choice')
  assert.equal(getCocOccupationSpecialtyHint(actor, '技艺①'), '表演')
  assert.ok(cocOccupationLabelsMatch('格斗：', '格斗：斗殴'))
  assert.ok(cocOccupationLabelsMatch('生存：', '生存'))
  assert.ok(cocOccupationLabelsMatch('电子学 Ω', '电子学'))
})

test('custom recipes preserve draft validity, missing readings, luck and legacy totals', () => {
  const custom = { edu: '60', luck_initial: '25', [recipe]: JSON.stringify([{ attribute: 'edu', multiplier: 2 }, { attribute: 'luck_initial', multiplier: 3 }]) }
  assert.equal(customCocOccupationPoints(custom), 195)
  assert.equal(hasIncompleteCocOccupationFormula(custom), false)
  assert.equal(customCocOccupationPoints({ ...custom, luck_initial: '' }), undefined)
  assert.equal(hasIncompleteCocOccupationFormula({ ...custom, luck_initial: '' }), false)
  assert.equal(customCocOccupationPoints({ occupation_points: '180' }), 180)
  for (const raw of ['', '[]', 'no JSON', '[{"attribute":"edu","multiplier":""}]', '[{"attribute":"bogus","multiplier":2}]', '[{"attribute":"edu","multiplier":-1}]']) {
    assert.equal(hasIncompleteCocOccupationFormula({ [recipe]: raw }), true, raw)
    assert.equal(customCocOccupationPoints({ edu: '60', occupation_points: '180', [recipe]: raw }), undefined, raw)
  }
})
