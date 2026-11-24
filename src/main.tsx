import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Guide } from './Guide'
import './styles.css'

const isGuide = /^\/help\/?$/.test(window.location.pathname)
if (isGuide) document.title = '使用说明 · TRPG Chat'

createRoot(document.getElementById('root')!).render(isGuide ? <Guide /> : <App />)
