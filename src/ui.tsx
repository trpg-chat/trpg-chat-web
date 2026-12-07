import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Flame, X } from 'lucide-react'
import { describeError } from './api'

export function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className={`logo ${inverse ? 'inverse' : ''}`}>
      <span className="brand-icon"><Flame size={20} strokeWidth={2.2} /></span>
      <span>营火<small>TRPG CHAT</small></span>
    </span>
  )
}

export function Avatar({ name, url, online }: { name: string; url?: string | null; online?: boolean }) {
  const [failedUrl, setFailedUrl] = useState('')
  const tone = [...name].reduce((sum, character) => sum + (character.codePointAt(0) ?? 0), 0) % 6

  return (
    <span className={`avatar tone-${tone}`} aria-hidden="true">
      {url && failedUrl !== url
        ? <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailedUrl(url)} />
        : [...name.trim()][0]?.toLocaleUpperCase() ?? '?'}
      {online && <i />}
    </span>
  )
}

export function ErrorText({ error }: { error: string }) {
  return error ? <p className="form-error" role="alert">{error}</p> : null
}

export function LoadingStatus({ children }: { children: ReactNode }) {
  return <span className="loading-status" role="status"><span className="loading-spinner" aria-hidden="true" />{children}</span>
}

export function Modal({
  title, onClose, children, className = '', closeDisabled = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  className?: string
  closeDisabled?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog ref={ref} className={className ? `modal ${className}` : 'modal'} aria-label={title}
      onCancel={event => {
        event.preventDefault()
        if (!closeDisabled) onClose()
      }}>
      <div className="modal-heading">
        <h2>{title}</h2>
        <button type="button" className="icon-button" aria-label="关闭" disabled={closeDisabled} onClick={onClose}><X size={20} /></button>
      </div>
      {children}
    </dialog>
  )
}

export function ActionForm({
  children, onSubmit, onDone, submitLabel = '保存', danger = false, initialError = '', submitDisabled = false,
  actionsClassName, pendingLabel, renderLeadingActions,
}: {
  children: ReactNode
  onSubmit: (form: FormData) => Promise<void>
  onDone: () => void
  submitLabel?: string
  danger?: boolean
  initialError?: string
  submitDisabled?: boolean
  actionsClassName?: string
  pendingLabel?: string
  renderLeadingActions?: (actions: ReactNode) => ReactNode
}) {
  const [error, setError] = useState(initialError)
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || submitDisabled) return
    const data = new FormData(event.currentTarget)
    setError('')
    setPending(true)
    try {
      await onSubmit(data)
      onDone()
    } catch (error) {
      setError(describeError(error))
    } finally {
      setPending(false)
    }
  }

  const actions = <>
    <ErrorText error={error} />
    {pendingLabel && <span className="form-pending-status" role="status">{pending ? pendingLabel : ''}</span>}
    <button className={`button ${danger ? 'danger' : 'primary'}`} disabled={pending || submitDisabled}>
      {pending && pendingLabel && <span className="loading-spinner" aria-hidden="true" />}
      {pending ? pendingLabel ?? '处理中…' : submitLabel}
    </button>
  </>

  return (
    <form className="stacked-form" onSubmit={submit}>
      {renderLeadingActions?.(actions)}
      {children}
      {!renderLeadingActions && (actionsClassName ? <div className={actionsClassName}>{actions}</div> : actions)}
    </form>
  )
}

export function formValue(form: FormData, key: string) {
  return String(form.get(key) ?? '').trim()
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}
