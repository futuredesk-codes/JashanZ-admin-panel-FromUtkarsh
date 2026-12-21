import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { financeLogin } from '../../api/finance'
import { ApiError } from '../../api/client'
import ForgotPasswordPanel from '../../components/ForgotPasswordPanel'
import { decodeJwtPayload } from '../../utils/jwt'
import { useFinanceAuth } from '../../context/FinanceAuthContext'

const ALLOWED_ROLES = ['FINANCE_ADMIN', 'FINANCE_STAFF', 'SUPER_ADMIN']

const INPUT = 'w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 placeholder:text-slate-400 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition-all'

export default function FinanceLoginPage() {
  const navigate = useNavigate()
  const { login: loginAuth } = useFinanceAuth()
  const [form, setForm] = useState({ username: '', password: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  // 'forgot' shows the Forgot password steps in place of the sign-in form
  const [mode, setMode] = useState('login')
  const [notice, setNotice] = useState('')
  const set = k => e => setForm(p => ({ ...p, [k]: e.target.value }))

  const canSubmit = form.username.trim().length >= 3 && form.password.length >= 1

  const handleSubmit = async () => {
    if (!canSubmit || loading) return
    setError('')
    setLoading(true)
    try {
      const data = await financeLogin(form.username.trim(), form.password)
      const payload = decodeJwtPayload(data.token)
      if (!payload || !ALLOWED_ROLES.includes(payload.role)) {
        setError('This account does not have access to the Finance Portal.')
        return
      }
      loginAuth({ token: data.token, username: payload.username, role: payload.role })
      navigate('/finance/dashboard')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex bg-[#0f172a]">
      <div className="hidden lg:flex w-[42%] shrink-0 flex-col justify-between p-12 relative overflow-hidden">
        <div className="absolute inset-0 opacity-5" style={{backgroundImage: 'linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)', backgroundSize: '40px 40px'}} />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 bg-brand rounded-xl flex items-center justify-center">
            <svg width="20" height="18" viewBox="0 0 99 90" fill="white"><path d="M63 0H76L63.271 15.5L79 22L99 67L88.5 63L57.933 22L2.5 89.5H0L63 0Z"/></svg>
          </div>
          <div>
            <p className="text-white font-black text-xl">Jashanz</p>
            <p className="text-white/40 text-xs mt-0.5">Backoffice System</p>
          </div>
        </div>
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 bg-warning/15 border border-warning/25 text-warning text-xs font-semibold px-3 py-1.5 rounded-full mb-6">
            <span className="w-1.5 h-1.5 bg-warning rounded-full" />
            Finance Portal
          </div>
          <h2 className="text-white text-4xl font-black leading-tight mb-4">
            Finance<br /><span className="text-warning">Team Access</span>
          </h2>
          <p className="text-white/50 text-sm leading-relaxed max-w-xs">
            Secure access for the Jashanz finance team to manage settlements, refunds, and commission configuration.
          </p>
        </div>
        <p className="relative z-10 text-white/25 text-xs">© 2024 Zealous Virtuoso.</p>
      </div>

      <div className="flex-1 flex items-center justify-center p-8 bg-white rounded-l-3xl">
        <div className="w-full max-w-sm">
          {mode === 'forgot' ? (
            <ForgotPasswordPanel
              initialUsername={form.username.trim()}
              onBack={() => setMode('login')}
              onDone={(name) => { setForm({ username: name, password: '' }); setError(''); setNotice('Password changed. Sign in with your new password.'); setMode('login') }}
            />
          ) : (<>
          <h2 className="text-2xl font-black text-slate-800 mb-1">Finance Login</h2>
          <p className="text-slate-500 text-sm mb-8">Access the finance portal</p>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">Username</label>
              <input
                placeholder="Enter username"
                value={form.username}
                onChange={set('username')}
                onKeyDown={e => e.key === 'Enter' && canSubmit && handleSubmit()}
                className={INPUT}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-600">Password</label>
                <button type="button" onClick={() => { setError(''); setNotice(''); setMode('forgot') }} className="text-xs font-semibold text-brand hover:underline">
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter password"
                  value={form.password}
                  onChange={set('password')}
                  onKeyDown={e => e.key === 'Enter' && canSubmit && handleSubmit()}
                  className={`${INPUT} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  tabIndex={-1}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                  )}
                </button>
              </div>
            </div>
            {notice && !error && <p className="text-sm text-success font-semibold">{notice}</p>}
            {error && <p className="text-sm text-danger font-semibold">{error}</p>}
            <button
              onClick={handleSubmit}
              disabled={!canSubmit || loading}
              className="w-full py-3 rounded-xl bg-linear-to-r from-brand to-brand-dark text-white font-bold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-lg hover:shadow-brand/25"
            >
              {loading ? 'Signing in...' : 'Login to Finance Portal'}
            </button>
          </div>
          </>)}
        </div>
      </div>
    </div>
  )
}
