import { calculateCocDerivedValues, cocCharacterSheet } from './cocCharacterSheet'
import { interestBudgetField } from './cocCustomSkills'
import type { SheetValues } from './characterSheetTypes'
import { Field } from './ui'

export const cocInterestSkills = cocCharacterSheet.sections.filter(section => section.title.endsWith('技能'))
  .flatMap(section => section.fields).filter(field => field.kind === 'number' && !['cthulhu_mythos', 'credit_rating'].includes(field.key))

export function cocInterestBase(key: string, values: SheetValues) {
  const derived = calculateCocDerivedValues(values)
  if (key === 'dodge') return derived.dodgeBase ?? 0
  if (key === 'language_own') return derived.ownLanguageBase ?? 0
  return Number(cocInterestSkills.find(field => field.key === key)?.defaultValue ?? 0)
}

const quickSkills = ['spot_hidden', 'library_use']

export function CocInterestEditor({ values, allocations, remaining, updateValue, allocate }: {
  values: SheetValues
  allocations: Record<string, number>
  remaining: number | undefined
  updateValue: (key: string, value: string) => void
  allocate: (key: string, value: number) => void
}) {
  const additionalCount = Object.keys(allocations).filter(key => !quickSkills.includes(key)).length
  const budget = values[interestBudgetField] ?? ''
  const remainder = remaining === undefined ? '—' : remaining < 0 ? `超出 ${-remaining}` : remaining

  function skillField(key: string, label: string) {
    return <Field key={key} label={label}>
      <input aria-label={`${label}兴趣点`} type="number" min={0} max={999} step={1} value={allocations[key] ?? ''}
        onChange={event => {
          const points = event.target.valueAsNumber
          if (Number.isInteger(points) && points >= 0 && points <= 999) allocate(key, points)
          else if (!event.target.value) allocate(key, 0)
        }} />
    </Field>
  }

  return <fieldset className="personal-card-fields personal-card-interest-editor">
    <legend>个人兴趣点</legend>
    <Field label="总额"><input aria-label="个人兴趣点总额" type="number" min={0} step={1} value={budget}
      placeholder={String(calculateCocDerivedValues(values).interestPoints ?? '—')}
      onChange={event => updateValue(interestBudgetField, event.target.value)} /></Field>
    {quickSkills.map(key => {
      const skill = cocInterestSkills.find(field => field.key === key)!
      return skillField(key, skill.label)
    })}
    <div className="personal-card-interest-balance"><span>剩余</span>
      <output className={remaining !== undefined && remaining < 0 ? 'personal-card-over-budget' : undefined}>{remainder}</output>
    </div>
    <details className="personal-card-creation personal-card-interest-more personal-card-long-field">
      <summary>更多技能{additionalCount > 0 && ` · ${additionalCount} 项已分配`}</summary>
      <div className="personal-card-fields personal-card-interest-extra">
        {cocInterestSkills.filter(field => !quickSkills.includes(field.key)).map(field => skillField(field.key, field.label))}
      </div>
    </details>
  </fieldset>
}
