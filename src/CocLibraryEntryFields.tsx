import { cocLibraryKinds, cocRecordDefinitions, type CocLibraryEntry, type CocLibraryKind } from './cocCardRecords'
import { Field, formValue } from './ui'

const fields = (kind: CocLibraryKind) => cocRecordDefinitions[cocLibraryKinds[kind].record].fields

export function libraryEntryData(form: FormData, kind: CocLibraryKind) {
  return Object.fromEntries(fields(kind).flatMap(([key]) => {
    const value = formValue(form, key)
    return value ? [[key, value]] : []
  }))
}

export function CocLibraryEntryFields({ kind, entry, onNameChange }: {
  kind: CocLibraryKind; entry?: CocLibraryEntry; onNameChange?: (name: string) => void
}) {
  return <div className="coc-library-form">{fields(kind).map(([key, title, long]) =>
    <Field key={key} label={key === 'name' ? `${cocLibraryKinds[kind].name}名称` : title}>
      {long ? <textarea name={key} rows={3} maxLength={4000} defaultValue={entry?.data[key]} />
        : <input name={key} maxLength={1000} required={key === 'name'} defaultValue={entry?.data[key]}
          onChange={key === 'name' && onNameChange ? event => onNameChange(event.target.value) : undefined} />}
    </Field>)}</div>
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
