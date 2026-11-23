import { ArrowRight, BookOpen, Compass, Mountain, TentTree, Users } from 'lucide-react'
import { useState } from 'react'
import { api, type User } from './api'
import { ActionForm, Field, formValue, Logo } from './ui'

type AuthMode = 'login' | 'register' | 'forgot' | 'reset'

const headings: Record<AuthMode, string> = {
  login: '回到营火旁',
  register: '加入营火',
  forgot: '找回密码',
  reset: '设置新密码',
}

export function Auth({ reset, invite, onAuthenticated, onClearReset }: {
  reset: string | null
  invite: string | null
  onAuthenticated: (user: User) => Promise<void>
  onClearReset: () => void
}) {
  const [mode, setMode] = useState<AuthMode>(reset ? 'reset' : 'login')
  const [notice, setNotice] = useState('')

  function change(next: AuthMode) {
    setNotice('')
    if (reset && next !== 'reset') onClearReset()
    setMode(next)
  }

  async function submit(data: FormData) {
    const email = formValue(data, 'email')
    const password = String(data.get('password') ?? '')
    if (mode === 'forgot') {
      await api('/auth/forgot', 'POST', { email })
      setNotice('如果该邮箱已注册，请查收密码重置链接。')
      return
    }
    if (mode === 'reset') {
      await api('/auth/reset', 'POST', { token: reset, password })
      change('login')
      setNotice('密码已更新，请重新登录。')
      return
    }
    if (mode === 'register') {
      const user = await api<User>('/auth/register', 'POST', {
        email, password, name: formValue(data, 'name'), qqNumber: formValue(data, 'qqNumber'),
      })
      await onAuthenticated(user)
      return
    }
    const identifier = formValue(data, 'identifier')
    const user = await api<User>('/auth/login', 'POST', identifier.includes('@')
      ? { email: identifier, password }
      : { qqNumber: identifier, password })
    await onAuthenticated(user)
  }

  return (
    <main className="auth-layout">
      <section className="auth-story">
        <Logo inverse />
        <div className="terrain-grid" aria-hidden="true">
          <span className="terrain-orbit orbit-one" />
          <span className="terrain-orbit orbit-two" />
          <span className="terrain-orbit orbit-three" />
          <span className="terrain-marker marker-mountain"><Mountain size={25} /></span>
          <span className="terrain-marker marker-tent"><TentTree size={30} /></span>
          <span className="terrain-marker marker-compass"><Compass size={23} /></span>
        </div>
        <div className="auth-story-text">
          <h1>故事，从营火旁开始。</h1>
          <p>召集同伴，整理团务，在一处接续每一次冒险。</p>
          <div className="auth-story-features">
            <span><Users size={16} /> 和同伴组队</span>
            <span><BookOpen size={16} /> 为故事留档</span>
          </div>
        </div>
      </section>
      <section className="auth-main">
        <div className="auth-card">
          <div className="mobile-logo"><Logo /></div>
          <h2>{headings[mode]}</h2>
          <p className="auth-intro">{invite && (mode === 'login' || mode === 'register') ? '登录或注册后将自动加入受邀服务器。' : mode === 'login' ? '登录后继续和同伴聊天。' : mode === 'register' ? '创建账号后即可建立或加入服务器。' : mode === 'forgot' ? '输入账号邮箱以请求重置链接。' : '为你的账号创建一个新密码。'}</p>
          {notice && <p className="notice" role="status">{notice}</p>}
          <ActionForm key={mode} onSubmit={submit} onDone={() => {}} submitLabel={({
            login: '登录', register: '创建账号', forgot: '发送重置链接', reset: '更新密码',
          })[mode]}>
            {mode === 'register' && <Field label="昵称"><input name="name" autoComplete="nickname" required maxLength={40} placeholder="冒险伙伴" /></Field>}
            {mode === 'login' && (
              <Field label="邮箱或 QQ 号">
                <input name="identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={254} placeholder="未填邮箱时使用 QQ 号" />
              </Field>
            )}
            {mode === 'register' && (
              <Field label="QQ 号">
                <input name="qqNumber" inputMode="numeric" required pattern="[1-9][0-9]{4,10}" maxLength={11} placeholder="5–11 位数字，首位非 0" />
              </Field>
            )}
            {(mode === 'register' || mode === 'forgot') && (
              <Field label={mode === 'register' ? '邮箱（选填，可用于找回密码）' : '邮箱'}>
                <input name="email" type="email" autoComplete="email" required={mode === 'forgot'} maxLength={254} placeholder="you@example.com" />
              </Field>
            )}
            {mode !== 'forgot' && (
              <Field label="密码">
                <input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'login' ? undefined : 10} maxLength={72} placeholder={mode === 'login' ? '输入密码' : '至少 10 个字符'} />
              </Field>
            )}
            {mode === 'login' && <button type="button" className="text-button forgot" onClick={() => change('forgot')}>忘记密码？</button>}
          </ActionForm>
          <div className="auth-switch">
            {mode === 'login' ? (
              <><span>第一次来营火？</span><button className="text-button" onClick={() => change('register')}>注册 <ArrowRight size={15} /></button></>
            ) : (
              <button className="text-button" onClick={() => change('login')}>返回登录 <ArrowRight size={15} /></button>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
