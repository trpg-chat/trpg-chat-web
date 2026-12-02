import { useState } from 'react'
import { cocLibraryKinds, cocRecordDefinitions, type CocLibraryEntry, type CocLibraryKind } from './cocCardRecords'
import { CocParameterEditor } from './CocParameterEditor'
import { cocRecordParameter, cocRollParametersField, isCocParameterField, updateCocRecordParameter } from './cocRollParameters'
import { cocRollSkillContext } from './cocRollSkillContext'
import { Field, formValue } from './ui'

const fields = (kind: CocLibraryKind) => cocRecordDefinitions[cocLibraryKinds[kind].record].fields
const rolls = cocRollSkillContext()

export function libraryEntryData(form: FormData, kind: CocLibraryKind) {
  return Object.fromEntries([...fields(kind).map(([key]) => key), cocRollParametersField].flatMap(key => {
    const value = formValue(form, key)
    return value ? [[key, value]] : []
  }))
}

export function CocLibraryEntryFields({ kind, entry, onNameChange }: {
  kind: CocLibraryKind; entry?: CocLibraryEntry; onNameChange?: (name: string) => void
}) {
  const [parameters, setParameters] = useState<Record<string, string>>(() => ({ ...entry?.data }))
  return <div className="coc-library-form">
    <input type="hidden" name={cocRollParametersField} value={parameters[cocRollParametersField] ?? ''} />
    {fields(kind).map(([key, title, long]) => isCocParameterField(key)
      ? <div key={key}>
        <input type="hidden" name={key} value={parameters[key] ?? ''} />
        <CocParameterEditor field={key} label={title} value={cocRecordParameter(parameters, key)} legacy={parameters[key]}
          context={rolls.context} skills={rolls.options} apply={parameter =>
            setParameters(current => updateCocRecordParameter(current, key, parameter, rolls.context))} />
      </div>
      : <Field key={key} label={key === 'name' ? `${cocLibraryKinds[kind].name}名称` : title}>
      {long ? <textarea name={key} rows={3} maxLength={4000} defaultValue={entry?.data[key]} />
        : <input name={key} maxLength={1000} required={key === 'name'} defaultValue={entry?.data[key]}
          onChange={key === 'name' && onNameChange ? event => onNameChange(event.target.value) : undefined} />}
      </Field>)}
  </div>
}

export function CocLibraryEntryDetails({ entry }: { entry: CocLibraryEntry }) {
  const details = fields(entry.kind).filter(([key]) => key !== 'name' && entry.data[key])
  if (!details.length) return null
  return <dl className="coc-library-entry-fields">
    {details.map(([key, label, long]) => <div key={key} className={long ? 'coc-library-long-field' : undefined}>
      <dt>{label}</dt><dd>{entry.data[key]}</dd>
    </div>)}
  </dl>
}
