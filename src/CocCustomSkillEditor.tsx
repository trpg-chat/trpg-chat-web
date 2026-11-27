import { Field } from './ui'
import { cocSkillTotal, customSkillLimit, type CocCustomSkill } from './cocCustomSkills'
import { cocSkillPointLimit } from './cocSkillPoints'

const pointFields = [
  ['base', '基础值 %'], ['occupation', '职业加点'], ['interest', '兴趣加点'], ['growth', '成长加点'],
] as const

type PointField = typeof pointFields[number][0]
export type CocSkillDraft = Omit<CocCustomSkill, PointField> & Record<Exclude<PointField, 'growth'>, number | ''> & { growth?: number | '' }

export function skillFromDraft(draft: CocSkillDraft): CocCustomSkill {
  return {
    ...draft,
    name: draft.name.trim(),
    base: draft.base === '' ? 0 : draft.base,
    occupation: draft.occupation === '' ? 0 : draft.occupation,
    interest: draft.interest === '' ? 0 : draft.interest,
    growth: draft.growth || undefined,
  }
}

export function CocCustomSkillEditor({ drafts, update }: {
  drafts: CocSkillDraft[]
  update: (drafts: CocSkillDraft[]) => void
}) {
  function change(id: string, patch: Partial<CocSkillDraft>) {
    update(drafts.map(draft => draft.id === id ? { ...draft, ...patch } : draft))
  }

  function add() {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, '0')).join('')
    update([...drafts, { id, name: '', career: false, base: '', occupation: '', interest: '' }])
  }

  return <section className="personal-card-panel" aria-label="自定义技能">
    <h4>自定义技能</h4>
    <p className="muted">技能全值为基础值、职业加点、兴趣加点和成长加点之和，上限 {cocSkillPointLimit}%。</p>
    {drafts.map((draft, index) => {
      const total = cocSkillTotal(skillFromDraft(draft))
      return <fieldset className="personal-card-custom-skill" key={draft.id}>
        <legend>自定义技能 {index + 1}</legend>
        <div className="personal-card-actions personal-card-skill-heading">
          <Field label="技能名称">
            <input value={draft.name} maxLength={80} required onChange={event => change(draft.id, { name: event.target.value })} />
          </Field>
          <label className="checkbox-field">
            <input type="checkbox" checked={draft.career} onChange={event => change(draft.id,
              event.target.checked ? { career: true } : { career: false, occupation: '' })} /> 职业技能
          </label>
          <button type="button" className="button subtle" aria-label={`移除${draft.name || `自定义技能 ${index + 1}`}`}
            onClick={() => update(drafts.filter(skill => skill.id !== draft.id))}>移除</button>
        </div>
        <div className="personal-card-skill-points">
          {pointFields.map(([key, label]) => <Field label={label} key={key}>
            <input type="number" min={0} max={cocSkillPointLimit} value={draft[key] ?? ''} disabled={key === 'occupation' && !draft.career}
              onChange={event => change(draft.id, { [key]: event.target.value === '' ? '' : event.target.valueAsNumber })} />
          </Field>)}
          <dl className="personal-card-metrics"><div><dt>全值</dt><dd>{total}%
            {total > cocSkillPointLimit && <span className="coc-skill-limit" data-over="true">上限 {cocSkillPointLimit}%</span>}
          </dd></div>
            <div><dt>半值</dt><dd>{Math.floor(total / 2)}%</dd></div>
            <div><dt>五分之一</dt><dd>{Math.floor(total / 5)}%</dd></div></dl>
        </div>
      </fieldset>
    })}
    <button type="button" className="button subtle personal-card-back" disabled={drafts.length >= customSkillLimit}
      onClick={add}>添加自定义技能</button>
    {drafts.length >= customSkillLimit && <p className="muted">已达到 {customSkillLimit} 项上限。</p>}
  </section>
}
