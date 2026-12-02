import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, GraduationCap } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { authApi, errorMessage } from '../lib/api'
import { Button, Notice } from '../components/UI'

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [role, setRole] = useState<'student' | 'admin'>('student')
  const [course, setCourse] = useState('')
  const [institutionCode, setInstitutionCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const user = mode === 'login'
        ? await authApi.login(email, password)
        : await authApi.register({
          name,
          email,
          password,
          confirmPassword,
          role,
          course: role === 'student' ? course : undefined,
          institutionCode: role === 'student' ? institutionCode : undefined,
        })
      setUser(user); navigate(user.role === 'admin' ? '/app/admin' : '/app')
    } catch (issue) {
      setError(errorMessage(issue))
    } finally {
      setBusy(false)
    }
  }
  return <div className="auth-page">
    <Link className="brand auth-brand" to="/">
      <span className="brand-mark"><GraduationCap size={19} /></span>
      <span>syllabus<span className="brand-light">.study</span></span>
    </Link>
    <div className="auth-card">
      <div className="auth-mark"><GraduationCap size={22} /></div>
      <span className="eyebrow">{mode === 'login' ? 'WELCOME BACK' : 'YOUR NEXT CHAPTER'}</span>
      <h1>{mode === 'login' ? 'Good to see you.' : role === 'admin' ? 'Welcome, administrator.' : 'Make room to focus.'}</h1>
      <p>{mode === 'login' ? 'Sign in to pick up where you left off.' : role === 'admin' ? 'Verify your provisioned admin account to open the Admin Dashboard.' : 'Create your workspace and start with one subject.'}</p>
      {error && <Notice tone="error">{error}</Notice>}
      <form onSubmit={submit} className="form-stack">
        {mode === 'register' && <>
          <label>Your name
            <input autoComplete="name" required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="Alex Morgan" />
          </label>
        </>}
        <label>Email address
          <input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@school.edu" />
        </label>
        {mode === 'register' && <label>Account role
          <select value={role} onChange={(event) => setRole(event.target.value as 'student' | 'admin')}>
            <option value="student">Student</option>
            <option value="admin">Admin</option>
          </select>
        </label>}
        <label>Password
          <input type="password" autoComplete={mode === 'login' || role === 'admin' ? 'current-password' : 'new-password'} required minLength={8} maxLength={100} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={role === 'admin' && mode === 'register' ? 'Configured admin password' : 'At least 8 characters'} />
        </label>
        {mode === 'register' && <>
          <label>Confirm password
            <input type="password" autoComplete="new-password" required minLength={8} maxLength={100} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter your password again" />
          </label>
          {role === 'student' && <>
            <label>Course / branch <span className="optional">(optional)</span>
              <input maxLength={120} value={course} onChange={(event) => setCourse(event.target.value)} placeholder="e.g. B.Tech CSE · Semester 4" />
            </label>
            <label>Institution code <span className="optional">(optional)</span>
              <input maxLength={32} value={institutionCode} onChange={(event) => setInstitutionCode(event.target.value)} placeholder="Ask your admin if applicable" />
            </label>
          </>}
        </>}
        {mode === 'register' && role === 'admin' && <p className="auth-admin-note">Admin accounts are restricted. If no admin exists, the first can be set up once in local development. In production, the server administrator must provision the account.</p>}
        <Button loading={busy} className="auth-submit">{mode === 'login' ? 'Sign in' : role === 'admin' ? 'Continue as admin' : 'Create account'} <ArrowUpRight size={16} /></Button>
      </form>
      <div className="auth-switch">{mode === 'login' ? 'New to syllabus.study?' : 'Already have a workspace?'} <Link to={mode === 'login' ? '/register' : '/login'}>{mode === 'login' ? 'Create an account' : 'Sign in'}</Link></div>
    </div>
    <div className="auth-foot">Your workspace is private and built around your learning.</div>
  </div>
}
