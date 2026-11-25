import { useId } from 'react'
import { cocCharacterSheet } from './cocCharacterSheet'
import type { SheetValues } from './characterSheetTypes'

const axes = cocCharacterSheet.sections[1].fields.map(({ key, label }, index) => {
  const angle = index * Math.PI / 4
  return { key, label: label.split(' ')[0], x: Math.sin(angle), y: -Math.cos(angle) }
})
const center = { x: 95, y: 84 }
const radius = 57

function point(axis: typeof axes[number], distance: number) {
  return [center.x + axis.x * distance, center.y + axis.y * distance]
}

export function CocAttributeRadar({ values }: { values: SheetValues }) {
  const title = useId()
  const description = useId()
  const scores = axes.map(axis => Number(values[axis.key]) || 0)
  const scale = Math.max(100, Math.ceil(Math.max(...scores) / 25) * 25)
  const points = axes.map((axis, index) => point(axis, radius * Math.max(0, scores[index]) / scale).join(',')).join(' ')

  return <svg className="personal-card-radar" viewBox="0 0 190 169" role="img" aria-labelledby={title} aria-describedby={description}>
    <title id={title}>八维属性雷达图</title>
    <desc id={description}>中心为 0，外圈为 {scale}。{axes.map(({ key, label }) => `${label} ${values[key] || '未填写'}`).join('，')}。</desc>
    <g className="personal-card-radar-grid" aria-hidden="true">
      {[0.25, 0.5, 0.75, 1].map(level => <polygon key={level}
        points={axes.map(axis => point(axis, radius * level).join(',')).join(' ')} />)}
      {axes.map(axis => {
        const [x, y] = point(axis, radius)
        return <line key={axis.key} x1={center.x} y1={center.y} x2={x} y2={y} />
      })}
    </g>
    {scores.some(score => score > 0) && <polygon className="personal-card-radar-shape" points={points} aria-hidden="true" />}
    <g className="personal-card-radar-labels" aria-hidden="true">
      {axes.map(axis => {
        const [x, y] = point(axis, 76)
        return <text key={axis.key} x={x} y={Math.max(15, Math.min(158, y + 4))}>{axis.label}</text>
      })}
    </g>
  </svg>
}
