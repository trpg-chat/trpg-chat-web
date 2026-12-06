import { Palette, Shield, UserRound } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import { api, type User } from './api'
import { ActionForm, Avatar, Field, formValue, Modal } from './ui'
import { appearanceOptions, type AppearanceTheme } from './appearance'
import './UserSettings.css'

const tabs = [
  { id: 'profile', label: '个人资料', icon: UserRound },
  { id: 'security', label: '账号安全', icon: Shield },
  { id: 'appearance', label: '主题外观', icon: Palette },
] as const

export function UserSettings({ user, compact, close, updateUser, passwordChanged, theme, onThemeChange }: {
  user: User
  compact: boolean
  close: () => void
  updateUser: (user: User) => void
  passwordChanged: () => void
  theme: AppearanceTheme
  onThemeChange: (theme: AppearanceTheme) => void
}) {
  const id = useId()
  const [active, setActive] = useState(0)
  const [profileSaved, setProfileSaved] = useState(false)

  function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
    let next: number
    switch (event.key) {
      case 'Home':
        next = 0
        break
      case 'End':
        next = tabs.length - 1
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (active + tabs.length - 1) % tabs.length
        break
      case 'ArrowRight':
      case 'ArrowDown':
        next = (active + 1) % tabs.length
        break
      default: return
    }
    event.preventDefault()
    setActive(next)
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')[next]?.focus()
  }

  async function saveProfile(form: FormData) {
    updateUser(await api<User>('/auth/profile', 'PATCH', {
      name: formValue(form, 'name'),
      avatarUrl: formValue(form, 'avatarUrl') || null,
    }))
  }

  async function changePassword(form: FormData) {
    const currentPassword = String(form.get('currentPassword') ?? '')
    const newPassword = String(form.get('newPassword') ?? '')
    if (newPassword !== form.get('confirmation')) throw new Error('两次输入的新密码不一致。')
    if (new TextEncoder().encode(newPassword).length > 72) throw new Error('新密码最多 72 字节。')
    if (currentPassword === newPassword) throw new Error('新密码须与当前密码不同。')
    await api('/auth/password', 'PATCH', { currentPassword, newPassword })
  }

  return (
    <Modal title="用户设置" onClose={close} className={compact ? 'user-settings compact' : 'user-settings'}>
      <div className="user-settings-nav" role="tablist" aria-label="用户设置分类"
        aria-orientation={compact ? 'horizontal' : 'vertical'} onKeyDown={navigateTabs}>
        {tabs.map(({ id: tab, label, icon: Icon }, index) => (
          <button key={tab} id={`${id}-tab-${tab}`} role="tab" type="button" aria-selected={active === index}
            aria-controls={`${id}-panel-${tab}`} tabIndex={active === index ? 0 : -1} onClick={() => setActive(index)}>
            <Icon size={16} aria-hidden="true" />{label}
          </button>
        ))}
      </div>
      <div className="user-settings-content">
        <section id={`${id}-panel-profile`} role="tabpanel" aria-labelledby={`${id}-tab-profile`} hidden={active !== 0}>
          <h3>个人资料</h3>
          <div className="user-settings-card" onInput={() => setProfileSaved(false)}>
            <div className="user-settings-profile"><Avatar name={user.name} url={user.avatarUrl} /><strong>{user.name}</strong></div>
            <ActionForm submitLabel="保存资料" onDone={() => setProfileSaved(true)} onSubmit={saveProfile}>
              <Field label="昵称"><input name="name" required maxLength={40} defaultValue={user.name} /></Field>
              <Field label="头像 URL（可选）">
                <input name="avatarUrl" type="url" maxLength={1000} defaultValue={user.avatarUrl ?? ''} placeholder="https://…" />
              </Field>
              {profileSaved && <p className="muted" role="status">个人资料已保存。</p>}
            </ActionForm>
          </div>
        </section>
        <section id={`${id}-panel-security`} role="tabpanel" aria-labelledby={`${id}-tab-security`} hidden={active !== 1}>
          <h3>账号安全</h3>
          <div className="user-settings-card">
            <h4>修改密码</h4>
            <p className="muted">修改后，所有设备都会退出登录，之前发出的密码重置链接也会失效。</p>
            {active === 1 && <ActionForm submitLabel="保存新密码" onDone={passwordChanged} onSubmit={changePassword}>
              <Field label="当前密码">
                <input name="currentPassword" type="password" autoComplete="current-password" required />
              </Field>
              <Field label="新密码">
                <input name="newPassword" type="password" autoComplete="new-password" required minLength={10} maxLength={72}
                  aria-describedby={`${id}-password-rules`} />
              </Field>
              <p id={`${id}-password-rules`} className="muted user-settings-password-rules">至少 10 个字符，最多 72 字节。</p>
              <Field label="确认新密码">
                <input name="confirmation" type="password" autoComplete="new-password" required minLength={10} maxLength={72} />
              </Field>
            </ActionForm>}
          </div>
        </section>
        <section id={`${id}-panel-appearance`} role="tabpanel" aria-labelledby={`${id}-tab-appearance`} hidden={active !== 2}>
          <h3>主题外观</h3>
          <p className="muted">选择后立即应用到跑团大厅和聊天室。</p>
          <fieldset className="appearance-options">
            <legend>界面主题</legend>
            {appearanceOptions.map(option => <label className="appearance-option" key={option.id}>
              <input type="radio" name={`${id}-appearance`} value={option.id}
                checked={theme === option.id} onChange={() => onThemeChange(option.id)} />
              <span className="appearance-swatch" data-theme={option.id} aria-hidden="true" />
              <strong>{option.name}</strong>
              <span className="muted">{option.description}</span>
            </label>)}
          </fieldset>
        </section>
      </div>
    </Modal>
  )
}
