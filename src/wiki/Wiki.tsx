import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { Logo } from '../ui'
import { cocChapters } from './coc'
import { dndChapters } from './dnd'
import '../Guide.css'
import './Wiki.css'

const handbooks = [
  {
    slug: 'dnd',
    title: 'D&D 龙与地下城',
    edition: '第五版（2024 修订版）',
    description: '从创建冒险者、进行 d20 检定，到战斗、施法和主持冒险。另附 2014 版规则对照。',
    chapters: dndChapters,
  },
  {
    slug: 'coc',
    title: 'CoC 克苏鲁的呼唤',
    edition: '第七版',
    description: '从创建调查员、进行百分骰检定，到理智、追逐和主持调查。',
    chapters: cocChapters,
  },
]

export default function Wiki({ handbook }: { handbook?: string }) {
  const book = handbooks.find(({ slug }) => slug === handbook)

  useEffect(() => {
    if (!book) return
    document.title = `${book.title} ${book.edition} · 规则 Wiki · TRPG Chat`
    const section = document.getElementById(window.location.hash.slice(1))
    if (section?.matches('.wiki-article > section')) {
      section.scrollIntoView()
      section.focus({ preventScroll: true })
    }
  }, [book])

  return <>
    <header className="guide-header">
      <div className="guide-header-inner">
        <Logo />
        <a className="button subtle guide-return" href={book ? '/wiki/' : '/help/'}>
          <ArrowLeft size={17} aria-hidden="true" />{book ? '返回规则 Wiki' : '返回使用说明'}
        </a>
      </div>
    </header>
    {book ? <main className="guide wiki-handbook">
      <div className="guide-intro">
        <h1>{book.title}</h1>
        <p>{book.edition}</p>
      </div>
      <nav className="guide-index" aria-label="手册目录">
        <h2>目录</h2>
        <ul>{book.chapters.map(({ id, title }) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}</ul>
      </nav>
      <article className="guide-chapters wiki-article">
        {book.chapters.map(({ id, title, content }) => <section key={id} id={id} tabIndex={-1} aria-labelledby={`heading-${id}`}>
          <h2 id={`heading-${id}`}>{title}</h2>
          {content}
        </section>)}
      </article>
    </main> : <main className="guide">
      <div className="guide-intro">
        <h1>规则 Wiki</h1>
        <p>请按团务约定的规则版本选择手册。后续将陆续补充更多版本。</p>
      </div>
      <nav className="wiki-books" aria-label="规则手册">
        {handbooks.map(({ slug, title, edition, description }) => <a key={slug} href={`/wiki/${slug}/`}>
          <h2>{title}</h2>
          <p className="wiki-edition">{edition}</p>
          <p>{description}</p>
        </a>)}
      </nav>
    </main>}
  </>
}
