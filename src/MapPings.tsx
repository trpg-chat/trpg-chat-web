import { useEffect, useState } from 'react'
import './MapPings.css'

export type MapPing = {
  id: string
  fileId: number
  authorId: number
  authorName: string
  x: number
  y: number
  expiresAt: number
}

const events = new EventTarget()

export function publishMapPing(ping: MapPing) {
  if (!ping || typeof ping.id !== 'string' || typeof ping.authorName !== 'string'
    || !Number.isSafeInteger(ping.fileId) || !Number.isSafeInteger(ping.authorId)
    || !Number.isFinite(ping.x) || !Number.isFinite(ping.y) || ping.x < 0 || ping.x > 1 || ping.y < 0 || ping.y > 1
    || !Number.isFinite(ping.expiresAt) || ping.expiresAt <= Date.now()) return
  events.dispatchEvent(new CustomEvent('ping', { detail: ping }))
}

export function MapPingLayer({ fileId, zoom }: { fileId: number; zoom: number }) {
  const [pings, setPings] = useState<Array<MapPing & { hideAt: number }>>([])
  useEffect(() => {
    function receive(event: Event) {
      const ping = (event as CustomEvent<MapPing>).detail
      if (ping.fileId !== fileId) return
      setPings(current => {
        const previous = current.find(item => item.authorId === ping.authorId && item.fileId === ping.fileId)
        if (previous && (ping.id === previous.id || previous.expiresAt > ping.expiresAt)) return current
        return [...current.filter(item => item !== previous && item.fileId === fileId),
          { ...ping, hideAt: Math.min(ping.expiresAt, Date.now() + 6000) }]
      })
    }
    events.addEventListener('ping', receive)
    return () => events.removeEventListener('ping', receive)
  }, [fileId])

  useEffect(() => {
    if (!pings.length) return
    const next = Math.min(...pings.map(ping => ping.hideAt))
    const timer = window.setTimeout(() => setPings(current => current.filter(ping => ping.hideAt > Date.now())),
      Math.max(0, next - Date.now()))
    return () => window.clearTimeout(timer)
  }, [pings])

  return <div className="map-pings" aria-live="polite">
    {pings.filter(ping => ping.fileId === fileId).map(ping => <span key={ping.id} className="map-ping"
      data-near-right={ping.x > 0.7} data-near-top={ping.y < 0.12}
      style={{ left: `${ping.x * 100}%`, top: `${ping.y * 100}%`, transform: `translate(-50%, -50%) scale(${1 / zoom})` }}>
      <span className="map-ping-name" title={ping.authorName}>{ping.authorName}<span className="map-ping-description">的地图指示</span></span>
    </span>)}
  </div>
}
