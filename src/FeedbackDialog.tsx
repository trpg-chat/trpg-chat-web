import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { ActionForm, Field, formValue, Modal } from './ui'

export function FeedbackDialog({ close }: { close: () => void }) {
  const [submitted, setSubmitted] = useState(false)
  const done = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (submitted) done.current?.focus()
  }, [submitted])

  async function submit(form: FormData) {
    const title = formValue(form, 'title')
    const description = formValue(form, 'description')
    const contact = formValue(form, 'contact')
    if (!title || !description) throw new Error('请填写标题和详细说明。')
    await api('/feedback', 'POST', {
      type: formValue(form, 'type'),
      title,
      description,
      ...(contact ? { contact } : {}),
    })
  }

  return (
    <Modal title="问题反馈" onClose={close}>
      {submitted ? <>
        <p className="muted" role="status">反馈已提交，感谢你的反馈。</p>
        <button ref={done} className="button primary" type="button" onClick={close}>完成</button>
      </> : <>
        <p className="muted">如果遇到问题，请描述发生了什么、如何复现，以及你预期的结果。</p>
        <ActionForm submitLabel="提交反馈" onSubmit={submit} onDone={() => setSubmitted(true)}>
          <Field label="反馈类型">
            <select name="type" required defaultValue="">
              <option value="" disabled>请选择类型</option>
              <option value="bug">功能问题</option>
              <option value="suggestion">功能建议</option>
              <option value="other">其他</option>
            </select>
          </Field>
          <Field label="标题"><input name="title" required maxLength={100} /></Field>
          <Field label="详细说明"><textarea name="description" required rows={5} maxLength={4000} /></Field>
          <Field label="联系方式（选填）"><input name="contact" maxLength={120} placeholder="邮箱或其他联系方式" /></Field>
        </ActionForm>
      </>}
    </Modal>
  )
}
