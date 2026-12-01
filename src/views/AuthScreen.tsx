import { useState } from 'react'
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Logo } from '../components/Logo'

export function AuthScreen() {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setInfo('')
    if (!email.trim() || !email.includes('@')) {
      setError('请输入有效的邮箱地址')
      return
    }
    if (password.length < 6) {
      setError('密码至少需要 6 位字符')
      return
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('两次输入的密码不一致')
      return
    }
    setLoading(true)
    try {
      const result =
        mode === 'signin'
          ? await signIn(email.trim(), password)
          : await signUp(email.trim(), password)
      if (result) {
        setError(result)
      } else if (mode === 'signup') {
        setInfo('账户已创建。如果启用了邮箱验证，请前往邮箱完成确认。')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-atmosphere" aria-hidden="true">
        <span className="auth-orb auth-orb-one" />
        <span className="auth-orb auth-orb-two" />
        <span className="auth-grid" />
      </div>

      <div className="auth-left">
        <div className="auth-brand">
          <Logo size={30} />
          <span>Tempo</span>
        </div>

        <div className="auth-form-wrap">
          <div className="auth-kicker">
            <span className="eyebrow-dot" />
            个人任务与时间管理
          </div>
          <h1>把时间还给<br />重要的事。</h1>
          <p className="auth-subtitle">
            Tempo 安静地帮你收集、安排与完成。你的修改先保存在本地，联网后自动同步。
          </p>

          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={mode === 'signin' ? 'active' : ''}
              onClick={() => {
                setMode('signin')
                setError('')
                setInfo('')
              }}
            >
              登录
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={mode === 'signup' ? 'active' : ''}
              onClick={() => {
                setMode('signup')
                setError('')
                setInfo('')
              }}
            >
              创建账户
            </button>
          </div>

          <form className="auth-form" onSubmit={(event) => void submit(event)}>
            <label className="auth-field">
              <span>邮箱</span>
              <div className="auth-input-shell">
                <Mail size={15} />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            </label>

            <label className="auth-field">
              <span>密码</span>
              <div className="auth-input-shell">
                <Lock size={15} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="至少 6 位字符"
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>

            {mode === 'signup' && (
              <label className="auth-field">
                <span>确认密码</span>
                <div className="auth-input-shell">
                  <Lock size={15} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="再次输入密码"
                  />
                </div>
              </label>
            )}

            {error && <div className="auth-message error">{error}</div>}
            {info && <div className="auth-message info">{info}</div>}
            {!navigator.onLine && (
              <div className="auth-message info">
                <WifiOff size={13} />
                当前处于离线状态，登录后可继续离线使用
              </div>
            )}

            <button type="submit" className="button primary auth-submit" disabled={loading}>
              {loading ? (
                <>
                  <span className="button-spinner" />
                  请稍候…
                </>
              ) : (
                <>
                  {mode === 'signin' ? '登录 Tempo' : '创建账户'}
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          <div className="auth-privacy">
            <ShieldCheck size={13} />
            只有你能访问自己的云端数据，数据库启用行级安全策略。
          </div>
        </div>

        <footer className="auth-footer">
          <span>© {new Date().getFullYear()} Tempo</span>
          <span>Local-first · PWA</span>
        </footer>
      </div>

      <aside className="auth-right">
        <div className="auth-quote-card">
          <span className="auth-quote-mark">“</span>
          <p>不是把每一天填满，而是让每一天有方向。</p>
          <span className="auth-quote-caption">Tempo 的设计原则</span>
        </div>

        <div className="auth-preview-card">
          <div className="auth-preview-header">
            <span className="auth-preview-dots">
              <i />
              <i />
              <i />
            </span>
            <span>今日计划</span>
            <span className="auth-preview-date">12 月 1 日</span>
          </div>
          <div className="auth-preview-list">
            {[
              { time: '09:00', title: '梳理第四季度路线图', color: '#8b8cf0', done: true },
              { time: '11:00', title: '与设计团队同步改版', color: '#8b8cf0', done: false },
              { time: '14:00', title: '阅读《Shape Up》', color: '#64b5a3', done: false },
              { time: '19:00', title: '跑步 5 公里', color: '#e0a06d', done: false },
            ].map((item) => (
              <div key={item.title} className={`auth-preview-item${item.done ? ' done' : ''}`}>
                <span className="auth-preview-time">{item.time}</span>
                <span
                  className="auth-preview-marker"
                  style={{ background: item.color }}
                />
                <span className="auth-preview-title">{item.title}</span>
                <span className="auth-preview-check">
                  {item.done && <Check size={10} strokeWidth={3} />}
                </span>
              </div>
            ))}
          </div>
          <div className="auth-preview-footer">
            <span>
              <Sparkles size={12} />
              今日 3 / 7 完成
            </span>
            <span className="auth-preview-sync">
              <span />
              已同步
            </span>
          </div>
        </div>

        <div className="auth-feature-row">
          <span>本地优先</span>
          <span>离线可用</span>
          <span>跨设备同步</span>
        </div>
      </aside>
    </div>
  )
}
