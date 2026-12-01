import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { CocCharacterTutorial, cocTutorialTitle } from './CocCharacterTutorial'
import { Logo } from './ui'
import './Guide.css'

const chapters = {
  start: '注册和加入服务器',
  account: '用户设置与通知',
  chat: '聊天与掷骰',
  play: '参团与旁观',
  characters: '角色卡与场次检定',
  'coc-tutorial': cocTutorialTitle,
  host: '建服与开团',
  faq: '常见问题',
}

function chatUrl() {
  if (!document.referrer) return '/'
  const previous = new URL(document.referrer)
  return previous.origin === window.location.origin && previous.pathname === '/' ? `/${previous.search}` : '/'
}

export default function Guide() {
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
        <p>了解如何加入服务器、和同伴聊天掷骰、创建角色卡并参加跑团。</p>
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
        <section id="account" tabIndex={-1} aria-labelledby="guide-account">
          <h2 id="guide-account">{chapters.account}</h2>
          <p>登录后，从侧栏底部打开「用户设置」。在「个人资料」可修改昵称或头像链接。在「账号安全」输入当前密码和新密码，点「保存新密码」。修改成功后，所有设备都需要用新密码重新登录，之前发出的密码重置链接也会失效。</p>
          <p>如果顶部显示铃铛图标，点「通知」可查看全服公告和跑团邀请，也可以将它们标为已读。待回应的跑团邀请可在这里接受或拒绝。</p>
        </section>
        <section id="chat" tabIndex={-1} aria-labelledby="guide-chat">
          <h2 id="guide-chat">{chapters.chat}</h2>
          <p>在有发言权限的频道里，输入文字后点「发送」。电脑上可按 <kbd>Enter</kbd> 发送，按 <kbd>Shift</kbd> + <kbd>Enter</kbd> 换行。手机上用键盘回车换行，点输入框旁的发送按钮发消息。</p>
          <p>掷骰时，在聊天输入框输入 <code>/roll</code> 加骰式或检定指令，再像普通消息一样发送。输入 <code>/roll</code> 和空格可查看指令示例。</p>
          <dl className="guide-dice">
            <div><dt><code>/roll d20</code></dt><dd>掷一个 20 面骰</dd></div>
            <div><dt><code>/roll 2d6+3</code></dt><dd>掷两个 6 面骰，把点数相加后再加 3</dd></div>
            <div><dt><code>/roll coc 60 hard 1</code></dt><dd>CoC 第七版，技能 60、困难难度和一颗奖励骰</dd></div>
            <div><dt><code>/roll dnd attack 15 5 adv</code></dt><dd>D&D 2024，对护甲等级 15 进行有优势的攻击，调整值 +5</dd></div>
            <div><dt><code>/roll dnd damage 2d6+3 critical</code></dt><dd>D&D 重击伤害，将伤害骰数量加倍，固定加值保持不变</dd></div>
          </dl>
          <p>CoC 技能和属性检定可指定难度与奖惩骰。D&amp;D 指令支持检定、豁免、攻击、先攻、死亡豁免与伤害。结果由服务器掷骰并保存，普通消息仍可编辑，掷骰结果不能修改。</p>
          <p>跑团已指定规则并选好角色时，可直接输入检定名称，例如 <code>/roll 幸运</code>。具体设置见<a href="#characters">角色卡与场次检定</a>。</p>
          <p>从消息旁的「⋯」菜单可以回复或举报消息，也可以编辑自己的消息。要查阅置顶内容，在频道右上角的「频道操作」中选「查看频道置顶」。</p>
        </section>
        <section id="play" tabIndex={-1} aria-labelledby="guide-play">
          <h2 id="guide-play">{chapters.play}</h2>
          <ol>
            <li>进入服务器的跑团大厅，点团名打开跑团频道。收到玩家邀请时，可从顶部「通知」接受。已能进入跑团频道时，也可以打开「团务」，点「接受玩家邀请」。</li>
            <li>开放旁观的跑团允许有查看权限的成员以观众身份进入。想参团时，打开右上角「团务」，点「申请成为玩家」并等待审核。</li>
            <li>主持开始跑团后，主持、跑团管理员和玩家可以在主聊天发言和掷骰。</li>
          </ol>
          <p>频道面板会按设置和权限显示地图、资料、公告或弹幕等功能。</p>
          <p>点开跑团侧栏的地图即可全屏查看。「测距」可以量路线、画圆形或锥形等范围，结果仅自己可见。用「指示」点选位置，正在看地图的团员会短暂看到你的指示。</p>
          <p>可以上传 PNG 或 JPEG 底图，也可以按行列新建空白网格地图。在「设置」里选择无网格、底图自带网格或叠加网格。底图已经画好格线时，用「底图自带网格」校准边长和偏移。需要棋子对齐时，勾选「棋子吸附网格」。</p>
          <p>在「棋子」里添加棋子或上传 PNG 棋子图片。主持人可编辑状态、先攻和移动权。获分配的成员可拖动自己的棋子，也可选「移动」再点目的地。要按先攻行动，在「设置」启用回合追踪，再到「遭遇」开始或推进回合。</p>
          <p>用「标绘」可添加地点、路线和矩形遮罩。遮罩只覆盖地图视图，频道文件里仍可打开原图。</p>
          <p>桌面工具在地图左侧，手机工具在底部。点「选择」回到画布，或按 Esc 收起当前工具。地图左下角的「操作说明」可以查看快捷键。</p>
        </section>
        <section id="characters" tabIndex={-1} aria-labelledby="guide-characters">
          <h2 id="guide-characters">{chapters.characters}</h2>
          <h3>创建个人角色卡</h3>
          <ol>
            <li>打开侧栏底部的「账号操作」菜单，选择「我的角色卡」并点「创建角色卡」。可选择 CoC 第七版或 D&amp;D 2024 模板。个人角色卡默认仅自己可见。</li>
            <li>CoC 的属性、职业和技能点填写方法见<a href="#coc-tutorial">{cocTutorialTitle}</a>。D&amp;D 的「建卡助手」支持标准数组、27 点购和掷基础属性，还可预填职业、物种与背景。检查变更后点「应用预填」。</li>
            <li>核对卡面后点「保存角色卡」。</li>
          </ol>
          <h3>记录本场状态并检定</h3>
          <ol>
            <li>主持或跑团管理员开始新场次后，打开该频道的「团务」，在「场次角色状态」里选择本场使用的角色卡。</li>
            <li>填写当前生命、理智或剩余资源，点击「保存本场状态」。这些状态按场次记录，结束后可通过「查看场次」查阅历史。</li>
            <li>由主持或跑团管理员在「团务」指定 CoC 或 D&amp;D。保存本场状态后，从「我的当前检定角色」选一张符合规则的卡，展开「角色检定指令」即可查看可用名称。</li>
            <li>在主聊天输入指令并发送。CoC 的 <code>/roll 幸运</code> 读取本场幸运值，<code>/roll 侦查 hard 1</code> 进行有一颗奖励骰的困难侦查。D&amp;D 的 <code>/roll 察觉 15 adv</code> 读取角色的察觉加值，对难度 15 进行有优势的检定。</li>
          </ol>
          <p>CoC 理智与幸运检定通常只掷一次百分骰。恐怖事件可输入 <code>/roll 理智 0/1d6</code>，由守秘人核对损失并记录本游戏日累计值。普通对抗可输入 <code>/roll 侦查 对抗</code>；守秘人比较双方等级后勾选胜方符合成长条件且未使用奖励骰的技能。角色卡检定使用已保存的卡面和本场状态。修改数值后，请先保存再掷骰。已有的自定义角色卡仍可在「我的角色卡」中查看。</p>
        </section>
        <section id="coc-tutorial" tabIndex={-1} aria-labelledby="guide-coc-tutorial">
          <h2 id="guide-coc-tutorial">{chapters['coc-tutorial']}</h2>
          <CocCharacterTutorial />
          <p><a href="/?page=characters">打开我的角色卡</a></p>
        </section>
        <section id="host" tabIndex={-1} aria-labelledby="guide-host">
          <h2 id="guide-host">{chapters.host}</h2>
          <ol>
            <li>在服务器栏点「创建服务器」。打开服务器名称旁的菜单，选「邀请同伴」，生成链接并发给团友。</li>
            <li>从同一菜单选「创建频道」，将「频道类型」设为「跑团大厅」。进入大厅后点「创建跑团」，填写团名并设置是否允许旁观。已有跑团也可以通过「关联已有跑团」添加到大厅。</li>
            <li>进入跑团频道并打开「团务」，邀请服务器成员担任玩家或批准申请。准备好后点「开始跑团」。如果团务里有「场次角色状态」，可再点「开始新场次」，让玩家记录本次游戏的角色状态。</li>
          </ol>
          <p>有相应权限时，可在频道侧栏通过「配置面板」开启地图、资料等功能，也可在「服务器设置」中管理成员、角色和邀请。</p>
        </section>
        <section id="faq" tabIndex={-1} aria-labelledby="guide-faq">
          <h2 id="guide-faq">{chapters.faq}</h2>
          <h3>邀请无法使用怎么办？</h3>
          <p>检查链接或邀请码是否完整。如果已过期或被撤销，请向邀请人索取新链接。</p>
          <h3>为什么看不到频道或无法发言？</h3>
          <p>请服主或管理员核对你的角色与频道权限。如果跑团主聊天显示只读，可在「团务」中查看身份和开团状态。</p>
          <h3>忘记密码怎么办？</h3>
          <p>如果账号已填写邮箱，在登录页点「忘记密码？」，使用发送到该邮箱的链接重置密码。</p>
          <h3>为什么找不到角色卡或场次检定入口？</h3>
          <p>这些入口取决于当前站点和跑团是否支持相应功能。已看到「场次角色状态」时，请确认当前场次已开始、本团已指定规则，并且已保存本场状态和选择对应的检定角色。</p>
        </section>
      </div>
    </main>
  </>
}
