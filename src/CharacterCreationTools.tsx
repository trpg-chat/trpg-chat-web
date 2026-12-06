import { useRef, useState } from 'react'
import type { AbilityRoll, CareerPreset, CharacterCreation } from './characterCreationTypes'
import type { CharacterTemplate, SheetValues } from './characterSheetTypes'
import { Field } from './ui'
import { presetInterestField } from './cocCustomSkills'

const pointCosts = [0, 1, 2, 3, 4, 5, 7, 9]
const LEVEL_ONE_BASELINE = ['maxHitPoints', 'hitDice']
type AbilityMode = 'array' | 'point-buy' | 'roll'

function rollDie(sides: number) {
  const sample = new Uint32Array(1)
  const ceiling = 2 ** 32 - (2 ** 32 % sides)
  do {
    crypto.getRandomValues(sample)
  } while (sample[0] >= ceiling)
  return sample[0] % sides + 1
}

export function CharacterCreationTools({ creation, template, values, onApply, existing, selectedCareerId }: {
  creation: CharacterCreation
  template: CharacterTemplate
  values: SheetValues
  onApply: (patch: SheetValues) => void
  existing: boolean
  selectedCareerId?: string
}) {
  const [professionId, setProfessionId] = useState('')
  const [speciesId, setSpeciesId] = useState('')
  const [backgroundId, setBackgroundId] = useState('')
  const [skills, setSkills] = useState<string[]>([])
  const [mode, setMode] = useState<AbilityMode | ''>('')
  const [rolls, setRolls] = useState<AbilityRoll[]>([])
  const [assignment, setAssignment] = useState(creation.abilities.map((_, index) => index))
  const [bought, setBought] = useState(creation.abilities.map(() => 8))
  const [boostMode, setBoostMode] = useState<'split' | 'even'>('split')
  const [boosts, setBoosts] = useState<string[]>([])
  const [autoAllocateSkills, setAutoAllocateSkills] = useState(false)
  const [includeCombatBaseline, setIncludeCombatBaseline] = useState(!existing)
  const disclosure = useRef<HTMLDetailsElement>(null)

  const profession = creation.presets.find(item => item.id === (selectedCareerId ?? professionId))
  const species = creation.species?.find(item => item.id === speciesId)
  const background = creation.backgrounds?.find(item => item.id === backgroundId)
  const assignable = Boolean(creation.standardArray)
  const pool = mode === 'array' ? creation.standardArray?.map(String) : mode === 'roll' ? rolls.map(roll => roll.value) : undefined
  const poolReady = Boolean(pool?.length)
  const pointsSpent = bought.reduce((sum, score) => sum + pointCosts[score - 8], 0)
  const pointBuy = mode === 'point-buy'
  const generated = assignable
    ? creation.abilities.flatMap((field, index) => {
      const score = pointBuy ? String(bought[index]) : pool?.[assignment[index]]
      return score === undefined ? [] : [[field.key, score] as const]
    })
    : rolls.map(roll => [roll.key, roll.value] as const)
  const baseAbilities = Object.fromEntries(generated)
  const abilityPatch = { ...baseAbilities }
  const boostAmounts = boostMode === 'split' ? [2, 1] : [1, 1, 1]
  const chosenBoosts = boostAmounts.map((_, index) => boosts[index] ?? '')
  const abilityBoostsReady = Boolean(background && generated.length > 0 && chosenBoosts.every(Boolean)
    && new Set(chosenBoosts).size === boostAmounts.length)
  const incompleteBoosts = chosenBoosts.some(Boolean) && !abilityBoostsReady
  if (abilityBoostsReady) {
    chosenBoosts.forEach((key, index) => {
      abilityPatch[key] = String(Number(baseAbilities[key]) + boostAmounts[index])
    })
  }
  const withAbilities = { ...values, ...abilityPatch }
  const withSpecies = { ...withAbilities, ...species?.patch(withAbilities) }
  const backgroundPatch = background?.patch(withSpecies) ?? {}
  const withBackground = { ...withSpecies, ...backgroundPatch }
  const skillAllocation = existing || mode === 'roll' ? undefined : profession?.allocateSkills?.(withBackground)
  const allocatedSkills = autoAllocateSkills && skillAllocation && 'patch' in skillAllocation ? skillAllocation.patch : {}
  const proposed = { ...withBackground, ...profession?.patch(withBackground), ...allocatedSkills }
  if (assignable && !includeCombatBaseline) {
    for (const key of LEVEL_ONE_BASELINE) proposed[key] = values[key] ?? ''
  }
  for (const key of skills) {
    if (proposed[key] !== 'expertise') proposed[key] = 'proficient'
  }
  const fields = template.sections.flatMap(section => section.fields)
  const diff = fields.filter(field => proposed[field.key] !== (values[field.key] ?? ''))
  const patch = Object.fromEntries(diff.map(field => [field.key, proposed[field.key]]))
  if (Object.hasOwn(allocatedSkills, presetInterestField)) patch[presetInterestField] = allocatedSkills[presetInterestField]
  const skillCount = profession?.skillCount ?? 0
  const skillChoicesIncomplete = skills.length > 0 && skills.length !== skillCount
  const invalid = (pointBuy && pointsSpent > 27) || incompleteBoosts || skillChoicesIncomplete
  const boostOptions = creation.abilities.filter(ability => background?.abilityKeys.includes(ability.key))
  const recommended = profession?.recommendedAbilities
  const standardArray = creation.standardArray

  function assignRecommended() {
    if (!recommended || !standardArray) return
    if (pointBuy) {
      setBought(recommended)
    } else {
      setMode('array')
      setRolls([])
      setAssignment(recommended.map(score => standardArray.indexOf(score)))
    }
  }

  function recommendBoosts() {
    // Prefer the class's strongest eligible abilities when a recommendation exists.
    const ranked = creation.abilities.map(({ key }, index) => ({
      key, priority: recommended?.[index] ?? Number(baseAbilities[key]),
    })).filter(({ key }) => background?.abilityKeys.includes(key))
    setBoosts(ranked.sort((a, b) => b.priority - a.priority).slice(0, boostAmounts.length).map(({ key }) => key))
  }

  function chooseMode(next: AbilityMode) {
    setMode(next)
    setAutoAllocateSkills(false)
    setBoosts([])
    setAssignment(creation.abilities.map((_, index) => index))
    if (next !== 'roll') setRolls([])
  }

  function chooseBackground(id: string) {
    const grants = creation.backgrounds?.find(item => item.id === id)?.patch(values) ?? {}
    setBackgroundId(id)
    setSkills(current => current.filter(key => !Object.hasOwn(grants, key)))
    setBoosts([])
  }

  function apply() {
    if (invalid || !diff.length) return
    onApply(patch)
    setAutoAllocateSkills(false)
    setMode('')
    setRolls([])
    setBoosts([])
    if (disclosure.current) disclosure.current.open = false
  }

  return <details ref={disclosure} className="personal-card-creation">
    <summary>建卡助手</summary>
    <div className="personal-card-creation-content">
      {selectedCareerId === undefined && <div className="personal-card-fields personal-card-creation-controls">
        <PresetField label={creation.careerLabel} choices={creation.presets} value={professionId} onChange={value => {
          setProfessionId(value)
          setSkills([])
          setAutoAllocateSkills(false)
        }} />
        {creation.species && <PresetField label="选择物种" choices={creation.species} value={speciesId} onChange={setSpeciesId} />}
        {creation.backgrounds && <PresetField label="选择背景" choices={creation.backgrounds} value={backgroundId} onChange={chooseBackground} />}
      </div>}
      {[profession, species, background].map(preset => {
        if (!preset) return null
        const description = preset.description?.(proposed)
        return description && <p key={preset.id} className="muted">{description}</p>
      })}
      {!existing && profession?.allocateSkills && <fieldset className="personal-card-creation-group">
        <legend>自动分配技能点</legend>
        {mode === 'roll' ? <p className="muted">先应用基础属性并完成年龄调整，再分配技能点。</p>
          : skillAllocation && 'reason' in skillAllocation ? <p className="muted">{skillAllocation.reason}</p>
            : skillAllocation && <>
              <label className="checkbox-field">
                <input type="checkbox" checked={autoAllocateSkills} onChange={event => setAutoAllocateSkills(event.target.checked)} />
                采用推荐的职业和兴趣技能分配
              </label>
              <p className="muted">{skillAllocation.summary}。信用评级取职业下限，技能从基础值加点，可在卡面调整。</p>
            </>}
      </fieldset>}
      {!!skillCount && <fieldset className="personal-card-creation-group">
        <legend>职业技能熟练（已选 {skills.length} / {skillCount}）</legend>
        <div className="personal-card-skill-choices">
          {profession?.skills?.map(skill => {
            const coveredByBackground = Object.hasOwn(backgroundPatch, skill.key)
            const selected = skills.includes(skill.key)
            return <label className="checkbox-field" key={skill.key}>
              <input type="checkbox" checked={selected} disabled={coveredByBackground || (!selected && skills.length >= skillCount)}
                onChange={event => {
                  setSkills(current => event.target.checked ? [...current, skill.key] : current.filter(key => key !== skill.key))
                }} />{skill.label}{coveredByBackground && '（背景已熟练）'}
            </label>
          })}
        </div>
        {skillChoicesIncomplete && <p className="muted">选满职业要求的数量，或先留空，稍后在卡上填写。</p>}
      </fieldset>}
      <fieldset className="personal-card-creation-group">
        <legend>生成基础属性</legend>
        <div className="personal-card-creation-actions">
          {assignable && <>
            <button type="button" className="button subtle" aria-pressed={mode === 'array'} onClick={() => chooseMode('array')}>标准数组</button>
            <button type="button" className="button subtle" aria-pressed={pointBuy} onClick={() => {
              if (!pointBuy) setBought(creation.abilities.map(() => 8))
              chooseMode('point-buy')
            }}>27 点购</button>
          </>}
          {recommended && <button type="button" className="button subtle" onClick={assignRecommended}>
            {pointBuy ? '按职业分配 27 点' : '按职业分配标准数组'}
          </button>}
          {creation.rollAbilities && <button type="button" className="button subtle" aria-pressed={mode === 'roll'} onClick={() => {
            const generate = creation.rollAbilities
            if (!generate) return
            chooseMode('roll')
            setRolls(generate(rollDie))
          }}>{mode === 'roll' ? '重新掷基础属性' : '掷基础属性'}</button>}
          {mode && <button type="button" className="button subtle" onClick={() => {
            setMode('')
            setRolls([])
            setBoosts([])
          }}>保留卡面属性</button>}
        </div>
        {pointBuy && <>
          <p role="status" className={pointsSpent > 27 ? 'form-error' : 'muted'}>已用 {pointsSpent} / 27 点</p>
          <div className="personal-card-fields">
            {creation.abilities.map((ability, index) => <Field key={ability.key} label={ability.label}>
              <select aria-label={ability.label} value={bought[index]} onChange={event => {
                const score = Number(event.target.value)
                setBought(current => current.map((value, position) => position === index ? score : value))
              }}>
                {pointCosts.map((cost, score) => <option key={score} value={score + 8}>{score + 8}（{cost} 点）</option>)}
              </select>
            </Field>)}
          </div>
        </>}
        {assignable && poolReady && <div className="personal-card-fields">
          {creation.abilities.map((ability, index) => <Field key={ability.key} label={ability.label}>
            <select aria-label={ability.label} value={assignment[index]} onChange={event => {
              const next = Number(event.target.value)
              setAssignment(current => {
                const previous = current[index]
                return current.map((value, position) => position === index ? next : value === next ? previous : value)
              })
            }}>
              {pool?.map((score, position) => <option key={position} value={position}>
                {score}{rolls[position]?.dice?.length ? `（${rolls[position].dice?.join('、')}）` : ''}
              </option>)}
            </select>
          </Field>)}
        </div>}
        {!assignable && rolls.length > 0 && <>
          <p className="muted">这是年龄调整前的属性。完成属性和幸运的年龄调整后，可重新应用职业计算技能点。</p>
          <dl className="personal-card-metrics" aria-label="基础属性掷骰结果">
            {rolls.map(roll => <div key={roll.key}><dt>{roll.label}</dt><dd>{roll.value}</dd></div>)}
          </dl>
        </>}
        {background && generated.length > 0 && <>
          <div className="personal-card-creation-actions">
            <button type="button" className="button subtle" onClick={recommendBoosts}>自动分配背景属性加值</button>
          </div>
          <Field label="背景属性分配方式"><select aria-label="背景属性分配方式" value={boostMode} onChange={event => {
            setBoostMode(event.target.value === 'even' ? 'even' : 'split')
            setBoosts([])
          }}><option value="split">一项 +2，另一项 +1</option><option value="even">三项各 +1</option></select></Field>
          <div className="personal-card-fields">
            {boostAmounts.map((amount, index) => <Field key={index} label={boostMode === 'split' ? `背景属性 +${amount}` : `背景属性 ${index + 1}（+1）`}>
              <select aria-label={boostMode === 'split' ? `背景属性 +${amount}` : `背景属性 ${index + 1}（+1）`}
                value={chosenBoosts[index]} onChange={event => {
                const next = event.target.value
                setBoosts(chosenBoosts.map((value, position) => position === index ? next : value))
              }}>
                <option value="">手动填写</option>
                {boostOptions.map(ability => <option key={ability.key} value={ability.key}
                  disabled={chosenBoosts.some((key, position) => position !== index && key === ability.key)}>{ability.label}</option>)}
              </select>
            </Field>)}
          </div>
        </>}
        {incompleteBoosts && <p className="muted">为每项背景加值选择不同属性，或全部留空。</p>}
      </fieldset>
      {assignable && (profession || species) && Number(values.level) === 1 &&
        <label className="checkbox-field">
          <input type="checkbox" checked={includeCombatBaseline} onChange={event => setIncludeCombatBaseline(event.target.checked)} />
          更新 1 级生命值上限和生命骰总量
        </label>}
      {diff.length > 0 && <section aria-label="待应用的变更">
        <h4>待应用的变更</h4>
        <ul className="personal-card-creation-preview">{diff.map(field => {
          const display = (value: string) => field.options?.find(option => option.value === value)?.label ?? (value || '空白')
          return <li key={field.key}><span>{field.label}</span><span>{display(values[field.key] ?? '')} → <strong>{display(proposed[field.key])}</strong></span></li>
        })}</ul>
      </section>}
      <button type="button" className="button primary personal-card-back" disabled={invalid || !diff.length} onClick={apply}>应用预填</button>
    </div>
  </details>
}

function PresetField({ label, choices, value, onChange }: {
  label: string
  choices: CareerPreset[]
  value: string
  onChange: (value: string) => void
}) {
  return <Field label={label}><select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
    <option value="">保留手动填写</option>
    {choices.map(choice => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
  </select></Field>
}
