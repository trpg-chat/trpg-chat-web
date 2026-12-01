type Point = { x: number; y: number }

// Work in original image pixels so alignment is independent of pan, fit and zoom.
export function snapTokenPosition(point: Point, image: { width: number; height: number },
  grid: { cellSize: number; offsetX: number; offsetY: number }, sizeCells = 1): Point {
  function axis(value: number, extent: number, offset: number) {
    const half = grid.cellSize * sizeCells / 2
    const first = offset + half
    const low = Math.ceil((half - first) / grid.cellSize)
    const high = Math.floor((extent - half - first) / grid.cellSize)
    if (high < low) return 0.5
    const index = Math.round((value * extent - first) / grid.cellSize)
    return (first + Math.max(low, Math.min(high, index)) * grid.cellSize) / extent
  }
  return { x: axis(point.x, image.width, grid.offsetX), y: axis(point.y, image.height, grid.offsetY) }
}
