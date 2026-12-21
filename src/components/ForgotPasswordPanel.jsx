import { useEffect, useState } from 'react'
import { requestPasswordReset, resetPassword } from '../api/auth'
import { ApiError } from '../api/client'

// Forgot password on the staff login pages (admin, Support, Finance): email or username -> 6-digit code to the email saved on the staff account -> new password.
// The server answers the first step the same way for any username, so this never says whether an account exists.

const INPUT = 'w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 placeholder:text-slate-400 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition-all'
const BUTTON = 'w-full py-3 rounded-xl bg-linear-to-r from-brand to-brand-dark text-white font-bold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-lg hover:shadow-brand/25 active:scale-[0.99]'
const RESEND_SECONDS = 60

const errorText = (err) => (err instanceof ApiError ? err.message : 'Something went wrong. Try again.')

export default function ForgotPasswordPanel({ initialUsername = '', onBack, onDone }) {
  const [step, setStep] = useState('username')
  const [username, setUsername] = useState(initialUsername)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait <= 0) return undefined
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  const sendCode = async () => {
    if (username.trim().length < 3 || loading) return
    setError('')
    setLoading(true)
    try {
      await requestPasswordReset(username.trim())
      setInfo('If this account has an email saved, a 6-digit code has been sent to it. It works for 10 minutes.')
      setStep('code')
      setWait(RESEND_SECONDS)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setLoading(false)
    }
  }

  const mismatch = confirm.length > 0 && password !== confirm
  const canReset = /^\d{6}$/.test(code) && password.length >= 8 && password === confirm

  const submit = async () => {
    if (!canReset || loading) return
    setError('')
    setLoading(true)
    try {
      await resetPassword(username.trim(), code, password)
      onDone(username.trim())
    } catch (err) {
      setError(errorText(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <div className="mb-8">
        <h2 className="text-2xl font-black text-slate-800 mb-1">Reset password</h2>
        <p className="text-slate-500 text-sm">
          {step === 'username' ? 'Enter your email or username. We will email a code to the address saved on your account.' : 'Enter the code from the email and choose a new password.'}
        </p>
      </div>

      {step === 'username' ? (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">Email or username</label>
            <input autoFocus autoComplete="username" placeholder="Enter your email or username" value={username} onChange={(e) => setUsername(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendCode()} className={INPUT} />
          </div>
          {error && <p className="text-sm text-danger font-semibold">{error}</p>}
          <button onClick={sendCode} disabled={username.trim().length < 3 || loading} className={BUTTON}>
            {loading ? 'Sending…' : 'Send code'}
          </button>
          <p className="text-xs text-slate-400">No email on your account? Ask a Super Admin to reset your password or add your email.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {info && <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">{info}</p>}
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">6-digit code</label>
            <input
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className={INPUT + ' tracking-[0.4em] font-bold'}
            />
            <div className="flex justify-between mt-1.5 text-xs">
              <span className="text-slate-400">For {username.trim()}</span>
              <button type="button" onClick={sendCode} disabled={wait > 0 || loading} className="font-semibold text-brand disabled:text-slate-400">
                {wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">New password</label>
            <div className="relative">
              <input type={showPw ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT + ' pr-16'} />
              <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 hover:text-slate-600">
                {showPw ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">Confirm new password</label>
            <input type={showPw ? 'text' : 'password'} autoComplete="new-password" placeholder="Type it again" value={confirm} onChange={(e) => setConfirm(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} className={INPUT} />
            {mismatch && <p className="text-xs text-danger font-semibold mt-1">Passwords do not match.</p>}
          </div>
          {error && <p className="text-sm text-danger font-semibold">{error}</p>}
          <button onClick={submit} disabled={!canReset || loading} className={BUTTON}>
            {loading ? 'Saving…' : 'Set new password'}
          </button>
          <button type="button" onClick={() => { setStep('username'); setCode(''); setError('') }} className="w-full text-xs font-semibold text-slate-500 hover:text-slate-700">
            Use a different email or username
          </button>
        </div>
      )}

      <button type="button" onClick={onBack} className="mt-6 w-full text-sm font-semibold text-brand hover:underline">
        ← Back to sign in
      </button>
    </div>
  )
}
