import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

const Guide = lazy(() => import('./Guide'))
const Wiki = lazy(() => import('./wiki/Wiki'))
const path = window.location.pathname
const isGuide = /^\/help\/?$/.test(path)
const wikiRoute = /^\/wiki(?:\/(dnd|coc))?\/?$/.exec(path)

if (wikiRoute) document.title = '规则 Wiki · TRPG Chat'
if (isGuide) document.title = '使用说明 · TRPG Chat'

const root = createRoot(document.getElementById('root')!)
if (wikiRoute) {
  root.render(<Suspense fallback={<main className="boot-screen" role="status">正在加载规则 Wiki…</main>}>
    <Wiki handbook={wikiRoute[1]} />
  </Suspense>)
} else if (isGuide) {
  root.render(<Suspense fallback={<main className="boot-screen" role="status">正在加载使用说明…</main>}>
    <Guide />
  </Suspense>)
} else {
  root.render(<App />)
}
