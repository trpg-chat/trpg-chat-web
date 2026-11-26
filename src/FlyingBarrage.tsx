import { useEffect, useRef, useState } from 'react'

type BarrageLine = { id: number; authorName: string; body: string }

const laneCount = 3
const waitingLimit = 9
const emptyLanes: (BarrageLine | null)[] = Array.from({ length: laneCount }, () => null)
const emptyQueue = { lanes: emptyLanes, waiting: [] as BarrageLine[] }

function fillLanes(lanes: (BarrageLine | null)[], waiting: BarrageLine[]) {
  let next = 0
  return {
    lanes: lanes.map(line => line ?? waiting[next++] ?? null),
    waiting: waiting.slice(next, next + waitingLimit),
  }
}

export function FlyingBarrage({ messages, active }: { messages?: BarrageLine[]; active: boolean }) {
  const seenThrough = useRef<number | null>(null)
  const [queue, setQueue] = useState(emptyQueue)

  useEffect(() => {
    if (!messages) {
      setQueue(emptyQueue)
      return
    }

    const previous = seenThrough.current
    seenThrough.current = Math.max(previous ?? 0, messages.at(-1)?.id ?? 0)
    if (previous === null || !active || document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setQueue(emptyQueue)
      return
    }

    const liveIds = new Set(messages.map(line => line.id))
    const incoming = messages.filter(line => line.id > previous).slice(-waitingLimit)
    setQueue(current => {
      const lanes = current.lanes.map(line => line && liveIds.has(line.id) ? line : null)
      const waiting = current.waiting.filter(line => liveIds.has(line.id))
      if (!incoming.length && waiting.length === current.waiting.length && lanes.every((line, index) => line === current.lanes[index])) {
        return current
      }
      return fillLanes(lanes, [...waiting, ...incoming].slice(-waitingLimit))
    })
  }, [active, messages])

  function finish(lane: number, id: number) {
    setQueue(current => {
      if (current.lanes[lane]?.id !== id) return current
      return fillLanes(current.lanes.map((line, index) => index === lane ? null : line), current.waiting)
    })
  }

  if (!active || !messages || !queue.lanes.some(Boolean)) return null
  return <div className="flying-barrage" aria-hidden="true">
    {queue.lanes.map((line, lane) => <div className="flying-barrage-lane" key={lane}>
      {line && <div className="flying-barrage-line" key={line.id} onAnimationEnd={() => finish(lane, line.id)}>
        <strong>{line.authorName}</strong><span>{line.body}</span>
      </div>}
    </div>)}
  </div>
}
