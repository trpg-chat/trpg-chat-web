import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown } from 'lucide-react'
import './CocEditableChoice.css'

export interface CocChoice { id: string; label: string; preview?: string }

export function CocEditableChoice({ label, value, selectedId, placeholder, maxLength, options, onChoose, onText, draftText, onDraftText, disabled, preserveDraftOnBlur }: {
  label: string
  value: string
  selectedId?: string
  placeholder?: string
  maxLength?: number
  disabled?: boolean
  options: (query: string) => readonly CocChoice[]
  onChoose: (id: string, query: string) => void
  onText: (value: string) => void
  draftText?: string
  onDraftText?: (value?: string) => void
  preserveDraftOnBlur?: (target: EventTarget | null) => boolean
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(draftText)
  const [active, setActive] = useState(-1)
  const [position, setPosition] = useState<React.CSSProperties>({})
  const choices = open ? options(draft ?? '') : []

  useLayoutEffect(() => {
    if (!open || !box.current) return
    const rect = box.current.getBoundingClientRect()
    const margin = 6
    const width = Math.min(Math.max(rect.width, 200), window.innerWidth - 2 * margin)
    const below = window.innerHeight - rect.bottom - margin
    const above = rect.top - margin
    const upward = below < Math.min(220, above)
    setPosition({
      width, left: Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin)),
      ...(upward ? { bottom: window.innerHeight - rect.top + 2 } : { top: rect.bottom + 2 }),
      maxHeight: Math.max(0, Math.min(260, (upward ? above : below) - 2)),
    })
    function dismiss(event: Event) {
      if (event.target instanceof Node && list.current?.contains(event.target)) return
      if (event.type === 'scroll' && box.current) {
        const now = box.current.getBoundingClientRect()
        if (Math.abs(now.top - rect.top) < 1 && Math.abs(now.left - rect.left) < 1) return
      }
      setOpen(false)
      setActive(-1)
    }
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [open])

  useEffect(() => {
    const element = list.current?.children[active] as HTMLElement | undefined
    if (!element || !list.current) return
    if (element.offsetTop < list.current.scrollTop) list.current.scrollTop = element.offsetTop
    else if (element.offsetTop + element.offsetHeight > list.current.scrollTop + list.current.clientHeight)
      list.current.scrollTop = element.offsetTop + element.offsetHeight - list.current.clientHeight
  }, [active])

  function close() {
    setDraft(undefined)
    onDraftText?.()
    setActive(-1)
    setOpen(false)
  }

  function commitText() {
    if (draft !== undefined && draft !== value) onText(draft)
    close()
  }

  function choose(id: string) {
    onChoose(id, draft ?? '')
    close()
  }

  return <div className="coc-editable-choice" ref={box}>
    <input ref={input} disabled={disabled} role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={open}
      aria-controls={open ? id : undefined} aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
      autoComplete="off" maxLength={maxLength} placeholder={placeholder} value={draft ?? value}
      onBlur={event => {
        if (preserveDraftOnBlur?.(event.relatedTarget)) {
          setOpen(false)
          setActive(-1)
        }
        else commitText()
      }} onChange={event => {
        const text = event.target.value
        setDraft(text)
        onDraftText?.(text)
        setActive(-1)
        setOpen(true)
      }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          const count = options(draft ?? '').length
          setOpen(true)
          setActive(previous => !count ? -1 : event.key === 'ArrowDown' ? (previous + 1) % count : (previous <= 0 ? count - 1 : previous - 1))
        } else if (event.key === 'Enter') {
          event.preventDefault()
          if (open && choices[active]) choose(choices[active].id)
          else commitText()
        } else if (event.key === 'Escape' && (open || draft !== undefined)) {
          event.preventDefault()
          event.stopPropagation()
          close()
        }
      }} />
    <button type="button" disabled={disabled} tabIndex={-1} aria-label={`选择${label}`} aria-expanded={open}
      onMouseDown={event => event.preventDefault()} onClick={() => {
        input.current?.focus({ preventScroll: true })
        setActive(-1)
        setOpen(!open)
      }}>
      <ChevronDown size={14} aria-hidden="true" />
    </button>
    {open && createPortal(<div className="coc-editable-options" role="listbox" aria-label={label} id={id} ref={list} style={position}>
      {choices.map((choice, index) => <div role="option" id={`${id}-${index}`} key={choice.id} aria-selected={choice.id === selectedId}
        title={choice.preview} data-active={index === active} onMouseDown={event => event.preventDefault()} onClick={() => choose(choice.id)}>{choice.label}</div>)}
      {!choices.length && <div className="coc-choice-empty">无匹配项，可直接输入</div>}
    </div>, box.current?.closest('dialog[open]') ?? document.body)}
  </div>
}
