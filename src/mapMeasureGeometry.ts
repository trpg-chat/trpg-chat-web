type Point = { x: number; y: number }
export type DistanceRule = 'straight' | 'equal' | 'alternating'

/** Coordinates and the returned distance are in original-image pixels. */
export function routeDistance(points: Point[], rule: DistanceRule, cellSize?: number) {
  let distance = 0
  let diagonal = 0
  for (let i = 1; i < points.length; i++) {
    const dx = Math.abs(points[i].x - points[i - 1].x)
    const dy = Math.abs(points[i].y - points[i - 1].y)
    if (rule === 'straight' || !cellSize) {
      distance += Math.hypot(dx, dy)
    } else {
      distance += Math.max(dx, dy)
      diagonal += Math.min(dx, dy)
    }
  }
  if (rule === 'alternating' && cellSize) {
    // Every second diagonal costs one extra cell, including fractional movement.
    const cells = diagonal / cellSize
    const extra = Math.floor(cells / 2) + Math.max(0, cells % 2 - 1)
    distance += extra * cellSize
  }
  return distance
}

export function conePath(origin: Point, end: Point, degrees: number) {
  const radius = Math.hypot(end.x - origin.x, end.y - origin.y)
  if (!radius) return ''
  const direction = Math.atan2(end.y - origin.y, end.x - origin.x)
  const halfAngle = degrees * Math.PI / 360
  function edge(angle: number) {
    return `${origin.x + radius * Math.cos(angle)} ${origin.y + radius * Math.sin(angle)}`
  }
  return `M ${origin.x} ${origin.y} L ${edge(direction - halfAngle)} A ${radius} ${radius} 0 0 1 ${edge(direction + halfAngle)} Z`
}

export function rayCorners(origin: Point, end: Point, width: number) {
  const dx = end.x - origin.x
  const dy = end.y - origin.y
  const length = Math.hypot(dx, dy)
  if (!length) return []
  const ox = -dy / length * width / 2
  const oy = dx / length * width / 2
  return [
    { x: origin.x + ox, y: origin.y + oy }, { x: end.x + ox, y: end.y + oy },
    { x: end.x - ox, y: end.y - oy }, { x: origin.x - ox, y: origin.y - oy },
  ]
}
