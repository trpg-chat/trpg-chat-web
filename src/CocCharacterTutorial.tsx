import { BookOpen } from 'lucide-react'
import { useRef, useState } from 'react'
import { Modal } from './ui'
import './CocCharacterTutorial.css'

export const cocTutorialTitle = 'CoC 车卡教程'

export function CocCharacterTutorial() {
  return <div className="coc-tutorial">
    <p>跟着这五步创建 CoC 第七版调查员。开始前，先和守秘人（KP）确认模组时代、属性生成方式，以及本团采用的年龄和车卡规则。</p>
    <ol>
      <li>
        <h3>创建调查员</h3>
        <p>打开「账号操作 → 我的角色卡」，点「创建角色卡」，选择「CoC 第七版调查员角色卡」。在「基础信息」填写角色名称、时代和年龄，再补充称谓、出生地和居住地。</p>
      </li>
      <li>
        <h3>填写基础属性</h3>
        <p>手动填入和 KP 确认的八项属性与起始幸运，或点「掷骰生成属性」。生成后按本团年龄规则调整属性。属性填写后，卡面会显示生命、理智、魔法值等初始值。填写年龄和相关属性后，还会显示移动率。</p>
      </li>
      <li>
        <h3>选择职业并查看点数</h3>
        <p>在「职业模板」按名称或点数公式查找并选择职业，也可以直接输入自定义职业名称。填齐公式用到的属性，页面会计算职业技能点总额。选择「自定义职业」时，按和 KP 约定的公式填写属性与倍率。个人兴趣点总额随智力自动计算，等于 INT × 2。</p>
      </li>
      <li>
        <h3>分配技能点</h3>
        <p>打开「技能表」。职业有选修项时先打开「配置职业选修技能」。自定义职业可用「配置本职技能」。按技能行的可填写列分配职业点和兴趣点，留意表上的剩余点数。信用评级从 0 起。先用职业点达到职业模板下限，再用职业点或兴趣点提高，建卡全值须在职业范围内。职业下限为 0 时可以留 0。自定义职业的范围请与守秘人约定。</p>
        <p>例如，侦查基础值为 25。如果本职业允许在侦查上加 20 个职业点，再加 10 个兴趣点，全值是 55，半值是 27，五分之一值是 11。新建角色时，通常把「成长」留空。</p>
      </li>
      <li>
        <h3>补充经历并保存</h3>
        <p>到「装备与资产」填写和时代相符的装备、现金与日常开销，并在「背景与经历」写下调查员为何涉入事件。核对卡面后点「保存角色卡」。卡片默认仅自己可见。需要给团友查看时，从列表重新打开卡片，可预览访客页面或开启链接分享。</p>
      </li>
    </ol>
  </div>
}

export function CocTutorialButton() {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  function closeTutorial() {
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }

  return <>
    <button ref={trigger} type="button" className="button subtle coc-tutorial-trigger" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <BookOpen size={16} aria-hidden="true" />{cocTutorialTitle}
    </button>
    {open && <Modal title={cocTutorialTitle} className="coc-tutorial-modal" onClose={closeTutorial}>
      <CocCharacterTutorial />
    </Modal>}
  </>
}
