import { BookOpen } from 'lucide-react'
import { useRef, useState } from 'react'
import { Modal } from './ui'
import './CocCharacterTutorial.css'

export const cocTutorialTitle = 'CoC 车卡教程'

const sections = {
  profile: {
    area: '基础信息',
    heading: '创建调查员',
    paragraphs: ['先与守秘人确认模组时代和年龄规则，再填写角色名称、时代和年龄。称谓、出生地和居住地可以按调查员设定补充，肖像为可选。'],
  },
  attributes: {
    area: '基础属性',
    heading: '填写基础属性',
    paragraphs: [
      '先填年龄，再点「掷骰生成属性」。15–19 岁的调查员从力量和体型合计减 5 点，教育减 5，幸运掷两组取高。20–39 岁进行一次教育增强检定。40–89 岁按年龄段扣减外貌，自行分配力量、体质、敏捷的扣减，并进行相应次数的教育增强检定。',
      '每次教育增强检定用 D100 与当时的 EDU 比较。超过 EDU 时增加 D10 点，最高 99。确认采用后，卡面会计算半值、五分之一值和衍生值。低于 15 岁或 90 岁及以上时，请与守秘人商定属性、幸运和移动率，再手动填写。',
    ],
  },
  career: {
    area: '职业资料',
    heading: '选择职业并查看点数',
    paragraphs: ['在「职业模板」中输入职业名、资料版本或点数公式，选择对应模板，也可以直接输入自定义职业。公式允许多种属性时，默认取最高值，也可以指定其中一项。填齐公式所需的属性后，卡面会计算职业技能点总额。自定义职业可按与 KP 约定的公式填写属性和倍率。'],
  },
  skills: {
    area: '技能表',
    heading: '分配技能点',
    paragraphs: [
      '有职业选修项时，先打开「配置职业选修技能」选好技能。自定义职业可用「配置本职技能」。填写每行可用的职业点和兴趣点，并查看剩余点数。个人兴趣点总额按智力 INT × 2 计算。新建角色时，通常把「成长」留空。',
      '信用评级从 0 起，达到职业建议下限的点数也计入职业点总额。例如记者的建议范围为 9–30，至少花 9 个职业点，可以继续投入职业点。本编辑器达到下限后也允许记录兴趣点。若守秘人允许超出建议范围，请勾选「守秘人已同意范围例外」。',
      '标准新卡的克苏鲁神话为 0。调查员经历神话事件后，可与守秘人确认新增长的神话点数。理智上限会随之变为 99 减去克苏鲁神话。',
      '例如侦查基础值是 25。如果本职业允许在侦查上加 20 个职业点，再加 10 个兴趣点，全值是 55，半值是 27，五分之一值是 11。',
    ],
  },
  details: {
    area: '装备与资产',
    heading: '补充经历并保存',
    paragraphs: [
      '填写符合时代的装备、现金与日常开销。在「背景与经历」写下调查员为什么涉入事件。',
      '核对后点「保存角色卡」。卡片默认仅自己可见。需要给团友查看时，从列表打开已保存卡片，再预览访客页面或开启链接分享。',
    ],
  },
}

type Topic = keyof typeof sections

function TutorialParagraphs({ paragraphs }: { paragraphs: readonly string[] }) {
  return paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)
}

export function CocCharacterTutorial() {
  return <div className="coc-tutorial">
    <p>开始前，先和守秘人（KP）确认模组时代、属性生成方式，以及本团采用的年龄和车卡规则。在「账号操作 → 我的角色卡」点「创建角色卡」，选择「CoC 第七版调查员角色卡」。</p>
    <ol>
      {Object.values(sections).map(section => <li key={section.area}>
        <h3>{section.heading}</h3>
        <TutorialParagraphs paragraphs={section.paragraphs} />
      </li>)}
    </ol>
  </div>
}

export function CocTutorialButton({ topic }: { topic?: Topic } = {}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const section = topic ? sections[topic] : undefined
  const title = section ? section.area + '教程' : cocTutorialTitle

  function closeTutorial() {
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }

  return <>
    <button ref={trigger} type="button" className="button subtle coc-tutorial-trigger" aria-haspopup="dialog"
      aria-label={section ? title : undefined} onClick={() => setOpen(true)}>
      <BookOpen size={16} aria-hidden="true" />{section ? '教程' : cocTutorialTitle}
    </button>
    {open && <Modal title={title} className="coc-tutorial-modal" onClose={closeTutorial}>
      {section ? <div className="coc-tutorial"><TutorialParagraphs paragraphs={section.paragraphs} /></div> : <CocCharacterTutorial />}
    </Modal>}
  </>
}
