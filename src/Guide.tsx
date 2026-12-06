import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { CocCharacterTutorial, cocTutorialTitle } from './CocCharacterTutorial'
import { Logo } from './ui'
import './Guide.css'

const chapters = {
  start: '登录与加入服务器',
  chat: '发消息与掷骰',
  play: '找团、报名与旁观',
  characters: '建卡与场次检定',
  'coc-tutorial': cocTutorialTitle,
  'coc-packs': 'CoC 扩展包',
  maps: '地图与棋子',
  host: '主持与开团',
  account: '账号设置与通知',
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
    if (section?.matches('.guide-chapters > section')) {
      section.scrollIntoView()
      section.focus({ preventScroll: true })
    }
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
    <main className="guide guide-manual">
      <div className="guide-intro">
        <h1>使用说明</h1>
        <p>第一次用营火，可以先加入同伴的服务器，进频道发条消息。想参加跑团，就从报名和准备角色卡开始。</p>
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
            <li>在登录页点「注册」，填写昵称、QQ 号和密码。建议填上邮箱，方便以后找回密码。注册后用 QQ 号或已填写的邮箱登录。</li>
            <li>收到邀请链接时，直接打开并按提示登录或注册。已经登录的话，也可以在服务器栏点「加入服务器」，粘贴链接或邀请码，再点「接受邀请」。</li>
            <li>在服务器栏选择服务器，然后在「章节目录」打开频道。手机上先点左上角「打开导航」，就能看到服务器和频道列表。</li>
          </ol>
          <p>没有服务器邀请也可以去公共跑团栏找团。<a href="#play">查看报名步骤</a></p>
          <h3>用桌面客户端连接</h3>
          <p>按电脑系统选安装包。连接同一站点时，可以用网页版的账号登录。需要换站点时，从客户端的「营火」菜单打开「服务器设置…」，填聊天站点的首页地址，再点「连接服务器」。<a href="/download/">下载桌面端</a></p>
        </section>
        <section id="chat" tabIndex={-1} aria-labelledby="guide-chat">
          <h2 id="guide-chat">{chapters.chat}</h2>
          <p>在有发言权限的频道里输入文字，点输入框旁的「发送消息」。电脑上按 <kbd>Enter</kbd> 发送，按 <kbd>Shift</kbd> + <kbd>Enter</kbd> 换行。手机键盘上的回车用于换行。</p>
          <p>点消息旁的「⋯」菜单可回复或举报，也可以编辑自己的普通消息。要查阅置顶内容，从频道右上角的「频道操作」选「查看频道置顶」。</p>
          <h3>发一条掷骰指令</h3>
          <p>掷骰时，在聊天输入框输入 <code>/roll</code> 加骰式或检定指令，再像普通消息一样发送。输入 <code>/roll</code> 和空格可查看指令示例。</p>
          <dl className="guide-dice">
            <div><dt><code>/roll d20</code></dt><dd>掷一个 20 面骰</dd></div>
            <div><dt><code>/roll 2d6+3</code></dt><dd>掷两个 6 面骰，把点数相加后再加 3</dd></div>
            <div><dt><code>/roll coc 60 hard 1</code></dt><dd>CoC（克苏鲁的呼唤）第七版，技能 60、困难难度和一颗奖励骰</dd></div>
            <div><dt><code>/roll dnd attack 15 5 adv</code></dt><dd>D&amp;D（龙与地下城）2024，对护甲等级 15 进行有优势的攻击，调整值 +5</dd></div>
            <div><dt><code>/roll dnd damage 2d6+3 critical</code></dt><dd>D&D 重击伤害，将伤害骰数量加倍，固定加值保持不变</dd></div>
          </dl>
          <p>服务器会掷骰并保存结果，结果不能编辑。启用规则指令的站点还支持 CoC 难度和奖惩骰，以及 D&amp;D 的检定、豁免、攻击、先攻、死亡豁免和伤害。</p>
          <p>想用角色卡的数值来掷骰，先完成<a href="#characters">场次角色设置</a>。</p>
        </section>
        <section id="play" tabIndex={-1} aria-labelledby="guide-play">
          <h2 id="guide-play">{chapters.play}</h2>
          <h3>在服务器里参团</h3>
          <ol>
            <li>进服务器的跑团大厅，点团名打开跑团频道。收到玩家邀请时，可从顶部「通知」回应。已经能进房间时，也可以在「入团申请」点「接受玩家邀请」。</li>
            <li>团开放旁观且你有查看权限时，可以先以观众身份进去。想参加就在「入团申请」点「申请成为玩家」，等主持审核。</li>
          </ol>
          <h3>在公共跑团栏找团</h3>
          <ol>
            <li>从服务器栏回到「首页」，打开「公共跑团栏」。手机上回到首页后，先点「打开导航」。在「找团」里选「查看详情」，先看规则、时间和招募要求。</li>
            <li>点「申请加入」或「提交人物卡报名」，按要求填写表单，再点「提交报名」。如果附了人物卡，主持看到的是提交当时的卡面版本。</li>
            <li>在「我报名的」看报名邀请、审核进度和主持反馈。通过后点「进入跑团房间」。只想旁观时，选开放旁观的团并点「进入旁观」。</li>
          </ol>
          <p>主持点「开始跑团」后，主持、跑团管理员和玩家可以在「主聊天」发言和掷骰。打开「跑团信息」可查看本团规则，「团务」用于处理角色和场次。</p>
        </section>
        <section id="characters" tabIndex={-1} aria-labelledby="guide-characters">
          <h2 id="guide-characters">{chapters.characters}</h2>
          <h3>创建个人角色卡</h3>
          <ol>
            <li>打开侧栏底部的「账号操作」，进入「我的角色卡」，点「创建角色卡」。按本团规则选择 CoC 第七版或 D&amp;D 2024。</li>
            <li>玩 CoC 时，可按<a href="#coc-tutorial">{cocTutorialTitle}</a>填写属性、职业和技能。玩 D&amp;D 时，打开「建卡助手」，选择标准数组、27 点购或掷基础属性，核对职业、物种和背景后点「应用预填」。</li>
            <li>核对后点「保存角色卡」。卡片默认仅自己可见。如果只留下了「本机草稿」，请在原来的浏览器点「继续填写」并保存。</li>
          </ol>
          <h3>分享、备份或导入 CoC 角色卡</h3>
          <p>要给团友看卡，打开已保存卡片的编辑页，在「分享给其他玩家」点「开启链接分享」并复制链接。登录后持链接的玩家可以只读查看，关闭分享后旧链接失效。</p>
          <p>要备份，从角色卡列表点卡名，打开「卡片操作」，依次点「导出文件」和「下载文件」。要恢复或导入别人给的营火人物卡 JSON，从新建 CoC 卡的编辑页点「从文件导入」，核对预览后点「导入为新卡」。文件只包含已保存的卡面，场次状态和分享链接留在原处。</p>
          <h3>记录本场状态并检定</h3>
          <ol>
            <li>进房间后打开「团务」。如果有「我的出场角色」，先选角色和「卡面版本」，点「确认出场角色」。以后要换人或换版本，可提交申请给主持。</li>
            <li>主持开始新场次后，在「场次角色状态」填写生命、理智等数值，点「保存本场状态」。如果本团还没选定出场角色，先在这里选本场使用的卡，再保存状态并设置「我的当前检定角色」。</li>
            <li>展开「角色检定指令」看可用名称，然后在「主聊天」发送指令。CoC 的 <code>/roll 幸运</code> 读取本场幸运值，<code>/roll 侦查 hard 1</code> 是带一颗奖励骰的困难侦查。D&amp;D 的 <code>/roll 察觉 15 adv</code> 使用角色的察觉加值，对难度 15 做有优势的检定。</li>
          </ol>
          <p>改动本场数值后，先保存再掷骰。场次结束后，从「查看场次」读取历史记录。若本团选定了卡面版本，检定会继续使用该版本，编辑卡库中的卡片后可另行申请换版本。</p>
          <p>CoC 恐怖事件可用 <code>/roll 理智 0/1d6</code>，按守秘人核对的结果记录当天累计损失。普通对抗可用 <code>/roll 侦查 对抗</code>，守秘人比较双方成功等级，再为符合成长条件的胜方技能做标记。</p>
        </section>
        <section id="coc-tutorial" tabIndex={-1} aria-labelledby="guide-coc-tutorial">
          <h2 id="guide-coc-tutorial">{chapters['coc-tutorial']}</h2>
          <CocCharacterTutorial />
          <p><a href="/?page=characters">打开我的角色卡</a></p>
        </section>
        <section id="coc-packs" tabIndex={-1} aria-labelledby="guide-coc-packs">
          <h2 id="guide-coc-packs">{chapters['coc-packs']}</h2>
          <ol>
            <li>在「我的角色卡」点「CoC 扩展包」，到「服务器官方」查看站点自带的资料。打开包后可以按名称查条目，也可以浏览「公开扩展包」或「分享给我的」。</li>
            <li>收到扩展包链接，登录后点「打开链接中的扩展包」。收到营火扩展包 JSON 文件，则在「我的扩展包」点「导入 JSON」，核对后确认导入。</li>
            <li>编辑 CoC 卡时，在「装备与资产」里打开武器、物品或法术明细，找到「从扩展包选用武器」「从扩展包选用物品」或「从扩展包选用法术」。选「直接使用」会保留只读的原版资料，选「借鉴后编辑」可以修改卡面副本。选用后点「保存角色卡」。</li>
          </ol>
          <p>导入含扩展包条目的角色卡时，导入账号需要能访问来源包，卡里的条目版本也要和来源匹配。</p>
        </section>
        <section id="maps" tabIndex={-1} aria-labelledby="guide-maps">
          <h2 id="guide-maps">{chapters.maps}</h2>
          <h3>看地图与移动棋子</h3>
          <p>在「跑团侧栏」点地图预览或「放大地图」。手机上先点房间上方的「侧栏」。「测距」可量路线和范围，结果只有自己看得到。有权限时可用「指示」标出位置，正在看地图的团员会短暂看到标记。</p>
          <p>要移动分配给自己的棋子，可以直接拖动，也可以选「移动」再点目的地。地图工具在电脑上的左侧、手机上的底部。地图内的「操作说明」可查看快捷键。</p>
          <h3>准备地图与遭遇</h3>
          <ol>
            <li>有配置跑团面板和上传文件权限时，在跑团侧栏的「地图」区域点「上传地图」选 PNG 或 JPEG，也可以点「新建网格地图」。在地图「设置」里可校准底图已有的格线或另加网格，也可开启棋子吸附。</li>
            <li>在「棋子」添加棋子并分配「棋子移动权」。要按先攻行动，可填棋子的「先攻」，到「设置」启用回合追踪，再在「遭遇」点「开始遭遇」和「下一位」。</li>
            <li>有管理权限时可以用「标绘」添加地点、路线或矩形遮罩。遮罩只覆盖地图视图，能打开频道文件的成员仍可看原图。</li>
          </ol>
        </section>
        <section id="host" tabIndex={-1} aria-labelledby="guide-host">
          <h2 id="guide-host">{chapters.host}</h2>
          <h3>建团和招募</h3>
          <ol>
            <li>开服务器团时，可以先在服务器栏点「创建服务器」。从服务器菜单选「邀请同伴」，生成链接发给团友。再用「创建频道」建一个「跑团大厅」，进入大厅点「创建跑团」或「关联已有跑团」。在房间的「入团申请」邀请服务器成员或批准申请。</li>
            <li>也可在「公共跑团栏」点「创建跑团」，填写要求后「发布招募」。只想邀请指定账号时，在「公开范围」选「私密 · 仅受邀账号可查看」，再点「创建私密团」。进房间后在「团务」点「邀请玩家」，按昵称发出报名邀请。在「我发起的」里可进入「查看与管理」，处理报名。</li>
            <li>进房间后，在「跑团信息」点「编辑跑团信息」确认规则和旁观设置。在「团务」点「配置频道工具」，可开启地图、资料或弹幕。</li>
          </ol>
          <h3>开始和结束一场游戏</h3>
          <p>人员和规则确认后，在「团务」点「开始跑团」。要记录本次游戏的角色状态，再点「开始新场次」。散场前请玩家先保存，然后点「结束当前场次」并确认，历史记录会变为只读。临时休息可用「暂停跑团」，进行中的场次会保留。</p>
        </section>
        <section id="account" tabIndex={-1} aria-labelledby="guide-account">
          <h2 id="guide-account">{chapters.account}</h2>
          <p>从导航底部打开「用户设置」。「个人资料」可修改昵称和头像链接。「账号安全」可用当前密码设置新密码。改密后，各设备都需要重新登录，之前发出的密码重置链接会失效。</p>
          <p>顶部有铃铛时，点「通知」查看全服公告或跑团邀请，也能接受、拒绝待回应的邀请。要向站点管理员留言，可从导航底部点「问题反馈」。</p>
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
          <p>入口取决于站点功能、你的团内身份和本团规则。请先确认自己是玩家、主持已开始新场次，以及本场已保存一张符合规则的角色卡状态。如果有「我的当前检定角色」，还需要在那里选中角色。</p>
        </section>
      </div>
    </main>
  </>
}
