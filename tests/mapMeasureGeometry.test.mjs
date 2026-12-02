import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/mapMeasureGeometry.ts', import.meta.url))],
  bundle: true, format: 'esm', write: false,
})
const { rayCorners, routeDistance, conePath } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
)

test('diagonal cost carries across turns and straight segments', () => {
  const path = [{ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 50 }, { x: 150, y: 0 }]
  assert.equal(routeDistance(path, 'equal', 50), 150)
  assert.equal(routeDistance(path, 'alternating', 50), 200)
  assert.equal(routeDistance(path, 'alternating'), Math.hypot(50, 50) * 2 + 50)
})

test('inserting an intermediate waypoint does not change a fractional diagonal cost', () => {
  const start = { x: 100, y: 100 }, mid = { x: 60, y: 60 }, end = { x: 25, y: 25 }
  assert.equal(routeDistance([start, end], 'alternating', 50), 100)
  assert.equal(routeDistance([start, mid, end], 'alternating', 50), 100)
})

test('ray boundaries use perpendicular offsets and have flat ends', () => {
  assert.deepEqual(rayCorners({ x: 1, y: 3 }, { x: 1, y: 9 }, 2),
    [{ x: 0, y: 3 }, { x: 0, y: 9 }, { x: 2, y: 9 }, { x: 2, y: 3 }])
  assert.deepEqual(rayCorners({ x: 0, y: 0 }, { x: 0, y: 0 }, 5), [])
  assert.equal(conePath({ x: 0, y: 0 }, { x: 0, y: 0 }, 60), '')
})
