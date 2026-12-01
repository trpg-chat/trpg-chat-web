import { useId } from 'react'

export function MapGridLines({ grid }: { grid: { cellSize: number; offsetX: number; offsetY: number } }) {
  const pattern = useId()
  const path = `M ${grid.cellSize} 0 H 0 V ${grid.cellSize}`
  return <>
    <defs><pattern id={pattern} patternUnits="userSpaceOnUse" x={grid.offsetX} y={grid.offsetY}
      width={grid.cellSize} height={grid.cellSize}>
      <path d={path} fill="none" stroke="#111827" strokeOpacity="0.75" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      <path d={path} fill="none" stroke="white" strokeOpacity="0.65" strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </pattern></defs>
    <rect width="100%" height="100%" fill={`url(#${pattern})`} />
  </>
}
