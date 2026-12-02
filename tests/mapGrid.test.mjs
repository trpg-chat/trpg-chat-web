import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'

const bundle = await build({ entryPoints: ['src/mapGrid.ts'], bundle: true, write: false, format: 'esm' })
const { snapTokenPosition } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`)
const image = { width: 400, height: 280 }
const grid = { cellSize: 40, offsetX: 10, offsetY: 8 }

test('offset grids align odd footprints to centers and even ones to intersections', () => {
  const point = { x: 0.28, y: 0.37 }
  assert.deepEqual(snapTokenPosition(point, image, grid), { x: 110 / 400, y: 108 / 280 })
  assert.deepEqual(snapTokenPosition(point, image, grid, 2), { x: 130 / 400, y: 88 / 280 })
})

test('snapping keeps the entire token on the map and handles undersized images', () => {
  assert.deepEqual(snapTokenPosition({ x: 1, y: 0 }, image, grid, 3), { x: 310 / 400, y: 68 / 280 })
  assert.deepEqual(snapTokenPosition({ x: 0, y: 1 }, { width: 10, height: 12 }, grid), { x: 0.5, y: 0.5 })
})
