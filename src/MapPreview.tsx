import { useState } from 'react'
import type { MapSceneLayers } from './MapViewer'
import { AnnotationLayer } from './MapAnnotations'
import { MapGridLines } from './MapGridLines'

export function MapPreview({ url, name, layers, canManage }: {
  url: string; name: string; layers?: MapSceneLayers | null; canManage: boolean
}) {
  const [image, setImage] = useState<{ width: number; height: number } | null>(null)
  return <span className="tabletop-map-picture">
    <img src={url} alt={name} onLoad={event => setImage({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
    {layers && image && <>
      <svg className="tabletop-preview-tokens" viewBox={`0 0 ${image.width} ${image.height}`} aria-hidden="true">
        {layers.grid.visible && <MapGridLines grid={layers.grid} />}
        {layers.tokens.map(token => {
          const size = layers.grid.cellSize * (token.sizeCells ?? 1)
          const x = token.x * image.width, y = token.y * image.height
          return token.imageUrl ? <image key={token.id} href={token.imageUrl} x={x - size / 2} y={y - size / 2} width={size} height={size} />
            : <circle key={token.id} data-color={token.color} cx={x} cy={y} r={size * .35} />
        })}
      </svg>
      <AnnotationLayer annotations={layers.annotations ?? []} image={image} scale={240 / image.width} canManage={canManage} />
    </>}
  </span>
}
