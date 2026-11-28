import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/cocSkillPoints.ts', import.meta.url))],
  bundle: true, format: 'esm', write: false,
})
const { readCocSkillPoints, writeCocSkillPoints } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
)

test('credit rating keeps occupation and interest allocations separate through save and reload', () => {
  for (const job of [0, 10]) {
    const card = { occupation_points: '40' }
    const points = readCocSkillPoints(card)
    points.parts.credit_rating = [job, 0]
    points.interest.credit_rating = 30
    const saved = writeCocSkillPoints(card, points)
    assert.equal(saved.credit_rating, String(job + 30))
    const restored = readCocSkillPoints(saved)
    assert.deepEqual(restored.parts.credit_rating, [job, 0])
    assert.equal(restored.interest.credit_rating, 30)
    assert.deepEqual(writeCocSkillPoints(saved, restored), saved)
  }
})

test('an old credit total keeps its allocation when personal interest is added later', () => {
  for (const [budget, parts] of [['40', [30, 0]], ['0', [0, 30]]]) {
    const card = { credit_rating: '30', occupation_points: budget }
    const points = readCocSkillPoints(card)
    assert.deepEqual(points.parts.credit_rating, parts)
    assert.equal(points.interest.credit_rating, undefined)
    points.interest.credit_rating = 5
    const saved = writeCocSkillPoints(card, points)
    assert.equal(saved.credit_rating, '35')
    assert.deepEqual(readCocSkillPoints(saved).parts.credit_rating, parts)
    assert.equal(readCocSkillPoints(saved).interest.credit_rating, 5)
  }
})
