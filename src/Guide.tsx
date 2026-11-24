import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { Logo } from './ui'
import './Guide.css'

const chapters = {
  start: '注册和加入服务器',
  chat: '聊天与掷骰',
  play: '参团与旁观',
  host: '建服与开团',
  faq: '常见问题',
}

function chatUrl() {
  if (!document.referrer) return '/'
  const previous = new URL(document.referrer)
  return previous.origin === window.location.origin && previous.pathname === '/' ? `/${previous.search}` : '/'
}

export function Guide() {
  useEffect(() => {
    const section = document.getElementById(window.location.hash.slice(1))
    if (section?.matches('.guide-chapters > section')) section.focus()
  }, [])

  return <>
    <header className="guide-header">
      <div className="guide-header-inner">
        <Logo />
        <a className="button subtle guide-return" href={chatUrl()}>
          <ArrowLeft size={17} aria-hidden="true" />返回聊天端
        </a>
      </div>
    </header>
    <main className="guide">
      <div className="guide-intro">
        <h1>使用说明</h1>
        <p>从加入同伴的服务器，到在频道里聊天、掷骰和开团。</p>
        <a className="button subtle guide-wiki-link" href="/wiki/">规则 Wiki</a>
      </div>
      <nav className="guide-index" aria-label="说明目录">
        <h2>目录</h2>
        <ul>{Object.entries(chapters).map(([id, title]) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}</ul>
      </nav>
      <div className="guide-chapters">
        <section id="start" tabIndex={-1} aria-labelledby="guide-start">
          <h2 id="guide-start">{chapters.start}</h2>
          <ol>
            <li>在登录页点「注册」，填写昵称、QQ 号和密码。邮箱可选填，用于找回密码。注册后可用 QQ 号或已填写的邮箱登录。</li>
            <li>打开同伴发来的邀请链接，按提示登录或注册。也可以登录后在服务器栏点「加入服务器」，粘贴邀请链接或邀请码。</li>
            <li>选择服务器，再从「章节目录」打开频道。手机上先点左上角「打开导航」，即可切换服务器和频道。</li>
          </ol>
        </section>
        <section id="chat" tabIndex={-1} aria-labelledby="guide-chat">
          <h2 id="guide-chat">{chapters.chat}</h2>
          <p>在有发言权限的频道里，输入文字后点「发送」。电脑上可按 <kbd>Enter</kbd> 发送，按 <kbd>Shift</kbd> + <kbd>Enter</kbd> 换行。手机上用键盘回车换行，点输入框旁的发送按钮发消息。</p>
          <p>掷骰时，在输入框输入骰式并发送，也可以点输入框旁的骰子按钮，或选择 <code>/roll</code> 指令打开掷骰面板。面板发送结果时会保留原有草稿与回复。</p>
          <dl className="guide-dice">
            <div><dt><code>/roll d20</code></dt><dd>掷一个 20 面骰</dd></div>
            <div><dt><code>/roll 2d6+3</code></dt><dd>掷两个 6 面骰，把点数相加后再加 3</dd></div>
            <div><dt><code>/roll coc 60 hard 1</code></dt><dd>CoC 7版，技能 60、困难难度和一颗奖励骰</dd></div>
            <div><dt><code>/roll dnd attack 15 5 adv</code></dt><dd>D&D 2024，对护甲等级 15 进行有优势的攻击，调整值 +5</dd></div>
            <div><dt><code>/roll dnd damage 2d6+3 critical</code></dt><dd>D&D 重击伤害，将伤害骰数量加倍，固定加值保持不变</dd></div>
            <div><dt><code>/roll fate 2 3</code></dt><dd>Fate Core，目标难度 2，技能调整值 +3</dd></div>
          </dl>
          <p>支持规则掷骰的服务器还可选择 CoC、D&D、Fate 或服务器自定义检定。CoC 可设置难度与奖惩骰；D&D 支持检定、豁免、攻击、先攻、死亡豁免与伤害。结果由服务器掷骰并保存，普通消息仍可编辑，掷骰结果不能修改。</p>
          <p>管理员可从服务器菜单打开「规则与人物卡」，在创建或编辑规则时添加检定，设置骰式和成功条件。骰式中的 <code>modifier</code> 使用掷骰时填写的调整值，<code>4d6kh3</code> 表示四颗六面骰保留最高三颗。还可按结果档位设置部分成功、完全成功等结果。人物卡字段供填写与查阅，不会自动代入掷骰。旧版服务器只显示普通掷骰。</p>
          <p>从消息旁的「⋯」菜单可以回复或举报消息，也可以编辑自己的消息。要查阅置顶内容，在频道右上角的「频道操作」中选「查看频道置顶」。</p>
        </section>
        <section id="play" tabIndex={-1} aria-labelledby="guide-play">
          <h2 id="guide-play">{chapters.play}</h2>
          <ol>
            <li>进入服务器的跑团大厅，点团名打开跑团频道。收到玩家邀请时，可在「跑团玩家邀请」中接受并进入跑团。</li>
            <li>开放旁观的跑团允许有查看权限的成员以观众身份进入。想参团时，打开右上角「团务」，点「申请成为玩家」并等待审核。</li>
            <li>筹备和场外讨论使用「侧聊」。主持开始跑团后，主持、跑团管理员和玩家可以在主聊天发言和掷骰。</li>
          </ol>
          <p>频道面板会按设置和权限显示地图、资料、公告、侧聊或弹幕等功能。</p>
        </section>
        <section id="host" tabIndex={-1} aria-labelledby="guide-host">
          <h2 id="guide-host">{chapters.host}</h2>
          <ol>
            <li>在服务器栏点「创建服务器」。打开服务器名称旁的菜单，选「邀请同伴」，生成链接并发给团友。</li>
            <li>从同一菜单选「创建频道」，将「频道类型」设为「跑团大厅」。进入大厅后点「创建跑团」，填写团名并设置是否允许旁观。已有跑团也可以通过「关联已有跑团」添加到大厅。</li>
            <li>进入跑团频道并打开「团务」，邀请服务器成员担任玩家或批准申请。准备好后点「开始跑团」。</li>
          </ol>
          <p>有相应权限时，可在频道侧栏通过「配置面板」开启地图、资料等功能，也可在「服务器设置」中管理成员、角色和邀请。</p>
        </section>
        <section id="faq" tabIndex={-1} aria-labelledby="guide-faq">
          <h2 id="guide-faq">{chapters.faq}</h2>
          <h3>邀请无法使用怎么办？</h3>
          <p>检查链接或邀请码是否完整。如果已过期或被撤销，请向邀请人索取新链接。</p>
          <h3>为什么看不到频道或无法发言？</h3>
          <p>请服主或管理员核对你的角色与频道权限。如果跑团主聊天显示只读，可先用「侧聊」，并在「团务」中查看身份和开团状态。</p>
          <h3>忘记密码怎么办？</h3>
          <p>如果账号已填写邮箱，在登录页点「忘记密码？」，使用发送到该邮箱的链接重置密码。</p>
        </section>
      </div>
    </main>
  </>
}
