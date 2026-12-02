import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowUpRight, BookOpen, CalendarDays, ChartNoAxesCombined, ChevronDown, CircleHelp, Clock3, GraduationCap, LayoutDashboard, LogOut, Menu, MessageSquareText, Mic, PanelLeftClose, Settings2, ShieldCheck, Sparkles, Target, X, Zap } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { api, authApi, errorMessage, type Syllabus } from '../lib/api'
import { Button, Notice } from './UI'

const mainLinks = [
  { label: 'Overview', path: '/app', icon: LayoutDashboard },
  { label: 'My syllabi', path: '/app/syllabi', icon: BookOpen },
]
const studyLinks = [
  { label: 'AI study tutor', path: '/app/tutor', icon: MessageSquareText },
  { label: 'Study planner', path: '/app/planner', icon: CalendarDays },
  { label: 'Mock exams', path: '/app/exams', icon: CircleHelp },
  { label: 'AI Virtual Viva', path: '/app/viva', icon: Mic },
  { label: 'Insights', path: '/app/analytics', icon: ChartNoAxesCombined },
  { label: 'Exam rescue', path: '/app/rescue', icon: Zap },
]

export type WorkspaceContext = {
  syllabi: Syllabus[]
  selected: string
  chooseSyllabus: (id: string) => void
  refreshSyllabi: () => Promise<void>
}

type PlanCatalog = { id: string; name: string; priceMonthlyUsd: number; features: string[] }

export function ProfileSettings() {
  const { user, refresh } = useAuth()
  const location = useLocation()
  const [name, setName] = useState(user?.name || '')
  const [course, setCourse] = useState(user?.course || '')
  const [institutionCode, setInstitutionCode] = useState(user?.institution?.code || '')
  const [hours, setHours] = useState(user?.dailyStudyHours || 3)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [plans, setPlans] = useState<PlanCatalog[]>([])
  const [stripeConfigured, setStripeConfigured] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [pwdMessage, setPwdMessage] = useState('')
  const [pwdError, setPwdError] = useState('')
  const [billingNotice, setBillingNotice] = useState('')

  useEffect(() => {
    if (user?.role !== 'student') return
    api.get<{ plans: PlanCatalog[]; stripeConfigured: boolean }>('/billing/plans')
      .then(({ data }) => { setPlans(data.plans); setStripeConfigured(data.stripeConfigured) })
      .catch(() => {})
    const params = new URLSearchParams(location.search)
    const sessionId = params.get('session_id')
    if (params.get('checkout') === 'success' && sessionId) {
      api.post('/billing/verify', { sessionId })
        .then(async () => { await refresh(); setBillingNotice('Your Pro subscription is now active.') })
        .catch((issue) => setBillingNotice(errorMessage(issue)))
    }
  }, [location.search, refresh, user?.role])

  async function save(event: FormEvent) {
    event.preventDefault(); setMessage(''); setError('')
    try {
      const payload = user?.role === 'admin'
        ? { name }
        : { name, course, institutionCode, dailyStudyHours: Number(hours) }
      await api.patch('/auth/me', payload)
      await refresh()
      setMessage('Account preferences have been saved.')
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function updatePassword(event: FormEvent) {
    event.preventDefault(); setPwdMessage(''); setPwdError('')
    try {
      const { data } = await api.post('/auth/change-password', { currentPassword, newPassword })
      setCurrentPassword(''); setNewPassword('')
      setPwdMessage(data.message || 'Password updated.')
    } catch (issue) { setPwdError(errorMessage(issue)) }
  }

  async function upgradeToPro() {
    setBillingNotice('')
    try {
      const { data } = await api.post('/billing/checkout', { planId: 'pro' })
      if (data.checkoutUrl) window.location.assign(data.checkoutUrl)
    } catch (issue) { setBillingNotice(errorMessage(issue)) }
  }

  return <div className="narrow-page dashboard-page">
    <div className="page-header"><div><div className="eyebrow">YOUR ACCOUNT</div><h1>Profile & preferences</h1><p>{user?.role === 'admin' ? 'Manage your administrator profile.' : 'Set your course, institution, study pace, and account security.'}</p></div></div>
    <section className="panel settings-panel">
      <div className="settings-person">
        <span className="profile-avatar large">{user?.name.slice(0, 1).toUpperCase()}</span>
        <div><h3>{user?.name}</h3><p>{user?.email}{user?.course ? ` · ${user.course}` : ''}</p></div>
        <span className="role-pill">{user?.role}{user?.role !== 'admin' ? ` · ${user?.plan || 'free'}` : ''}</span>
      </div>
      <form onSubmit={save} className="form-stack">
        <label>Display name<input required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
        {user?.role !== 'admin' && <>
          <label>Course / branch <span className="optional">(optional)</span><input maxLength={120} value={course} onChange={(event) => setCourse(event.target.value)} placeholder="e.g. B.Tech CSE · Semester 4" /></label>
          <label>Institution code <span className="optional">(optional · leave blank to unlink)</span><input maxLength={32} value={institutionCode} onChange={(event) => setInstitutionCode(event.target.value)} placeholder={user?.institution?.name || 'e.g. MIT-CSE'} /></label>
          <label>Available study hours per day<input type="number" min="0.5" max="16" step="0.5" value={hours} onChange={(event) => setHours(Number(event.target.value))} /></label>
        </>}
        {error && <Notice tone="error">{error}</Notice>}
        {message && <Notice tone="success">{message}</Notice>}
        <Button>Save preferences</Button>
      </form>
      <div className="privacy-note"><ShieldCheck size={16} /><span>{user?.role === 'admin' ? 'Administrator actions are restricted to topic categorization and overview metrics.' : 'Your study materials and progress are private to your account.'}</span></div>
    </section>

    <section className="panel settings-panel">
      <div className="panel-heading"><div><div className="eyebrow">SECURITY</div><h2>Change password</h2></div></div>
      <form onSubmit={updatePassword} className="form-stack">
        <label>Current password<input type="password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
        <label>New password<input type="password" required minLength={8} maxLength={100} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="At least 8 characters" /></label>
        {pwdError && <Notice tone="error">{pwdError}</Notice>}
        {pwdMessage && <Notice tone="success">{pwdMessage}</Notice>}
        <Button variant="secondary">Update password</Button>
      </form>
    </section>

    {user?.role !== 'admin' && plans.length > 0 && <section className="panel settings-panel">
      <div className="panel-heading"><div><div className="eyebrow">PLAN & BILLING</div><h2>Account plan</h2></div><span className="role-pill">{(user?.plan || 'free').toUpperCase()}</span></div>
      {billingNotice && <Notice tone="info">{billingNotice}</Notice>}
      <div className="billing-grid">
        {plans.map((p) => <div className={`billing-card ${(user?.plan || 'free') === p.id ? 'active' : ''}`} key={p.id}>
          <div className="billing-head"><strong>{p.name}</strong><span>{p.priceMonthlyUsd === 0 ? 'Free' : `$${p.priceMonthlyUsd}/mo`}</span></div>
          <ul>{p.features.map((feat) => <li key={feat}>{feat}</li>)}</ul>
          {p.id === 'pro' && (user?.plan || 'free') !== 'pro' && (
            <Button variant="secondary" onClick={upgradeToPro}>
              {stripeConfigured ? 'Upgrade via Stripe' : 'Upgrade (Stripe setup required)'}
            </Button>
          )}
        </div>)}
      </div>
    </section>}
  </div>
}

export function AppLayout() {
  const { user, setUser } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'admin'
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [syllabi, setSyllabi] = useState<Syllabus[]>([])
  const [selected, setSelected] = useState(() => localStorage.getItem('active-syllabus') || '')
  const [selectionOpen, setSelectionOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const pickerRef = useRef<HTMLDivElement>(null)

  const syncSyllabi = useCallback(async () => {
    if (isAdmin) return
    try {
      const { data } = await api.get<{ syllabi: Syllabus[] }>('/syllabi')
      setSyllabi(data.syllabi)
      setSelected((current) => {
        const next = data.syllabi.some((item) => item._id === current) ? current : (data.syllabi[0]?._id || '')
        if (next) localStorage.setItem('active-syllabus', next)
        else localStorage.removeItem('active-syllabus')
        return next
      })
    } catch {
      setSyllabi([])
    }
  }, [isAdmin])

  useEffect(() => {
    if (isAdmin) return
    let active = true
    api.get<{ syllabi: Syllabus[] }>('/syllabi')
      .then(({ data }) => {
        if (!active) return
        setSyllabi(data.syllabi)
        setSelected((current) => {
          const next = data.syllabi.some((item) => item._id === current) ? current : (data.syllabi[0]?._id || '')
          if (next) localStorage.setItem('active-syllabus', next)
          else localStorage.removeItem('active-syllabus')
          return next
        })
      })
      .catch(() => { if (active) setSyllabi([]) })
    return () => { active = false }
  }, [isAdmin, location.pathname])

  useEffect(() => {
    if (!selectionOpen) return
    function onDocClick(event: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) setSelectionOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setSelectionOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [selectionOpen])

  function chooseSyllabus(id: string) {
    setSelected(id)
    if (id) localStorage.setItem('active-syllabus', id)
    else localStorage.removeItem('active-syllabus')
    setSelectionOpen(false)
  }

  async function logout() {
    try { await authApi.logout() } catch (issue) { setNotice(errorMessage(issue)) }
    setUser(null); navigate('/')
  }

  const effectiveSelected = syllabi.some((item) => item._id === selected) ? selected : (syllabi[0]?._id || '')
  const active = syllabi.find((item) => item._id === effectiveSelected)
  const title = location.pathname === '/app/admin'
    ? 'Admin review'
    : [...mainLinks, ...studyLinks].find((item) => item.path === location.pathname)?.label
      || (location.pathname.includes('/syllabi/') ? 'Syllabus workspace' : location.pathname.includes('profile') ? 'Preferences' : 'Workspace')
  const context: WorkspaceContext = { syllabi, selected: effectiveSelected, chooseSyllabus, refreshSyllabi: syncSyllabi }

  return <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
    {mobileOpen && <button className="mobile-backdrop" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />}
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
      <div className="sidebar-brand-row">
        <Link className="brand" to={isAdmin ? '/app/admin' : '/app'} onClick={() => setMobileOpen(false)}>
          <span className="brand-mark"><GraduationCap size={18} /></span>
          <span>syllabus<span className="brand-light">.study</span></span>
        </Link>
        <button className="sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={18} /></button>
      </div>
      {!isAdmin && <div className="syllabus-select-wrap" ref={pickerRef}>
        <button type="button" className="syllabus-select" aria-expanded={selectionOpen} aria-haspopup="listbox" onClick={() => setSelectionOpen((open) => !open)}>
          <span className="select-icon"><BookOpen size={16} /></span>
          <span className="select-text"><small>ACTIVE SUBJECT</small><strong>{active?.title || 'Choose a syllabus'}</strong></span>
          <ChevronDown size={15} className={selectionOpen ? 'rotate' : ''} />
        </button>
        {selectionOpen && <div className="select-dropdown" role="listbox" aria-label="Choose a syllabus">
          {syllabi.length
            ? syllabi.map((item) => <button type="button" role="option" aria-selected={item._id === effectiveSelected} key={item._id} onClick={() => chooseSyllabus(item._id)}>{item.title}</button>)
            : <button type="button" onClick={() => { setSelectionOpen(false); setMobileOpen(false); navigate('/app/syllabi') }}>Create your first syllabus</button>}
        </div>}
      </div>}
      {isAdmin ? <>
        <div className="side-label">ADMINISTRATION</div>
        <nav className="side-nav">
          <Link className={`side-link ${location.pathname === '/app/admin' ? 'active' : ''}`} to="/app/admin" onClick={() => setMobileOpen(false)}>
            <Target size={17} /><span>Admin review</span>
          </Link>
        </nav>
      </> : <>
        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav">{mainLinks.map(({ label, path, icon: Icon }) => <Link className={`side-link ${location.pathname === path || (path !== '/app' && location.pathname.startsWith(path)) ? 'active' : ''}`} key={path} to={path} onClick={() => setMobileOpen(false)}><Icon size={17} /><span>{label}</span>{path === '/app/syllabi' && <span className="side-count">{syllabi.length}</span>}</Link>)}</nav>
        <div className="side-label side-spaced">YOUR STUDY TOOLS</div>
        <nav className="side-nav">{studyLinks.map(({ label, path, icon: Icon }) => <Link className={`side-link ${location.pathname === path ? 'active' : ''}`} key={path} to={path} onClick={() => setMobileOpen(false)}><Icon size={17} /><span>{label}</span></Link>)}</nav>
      </>}
      <div className="sidebar-bottom">
        {!isAdmin && <div className="sidebar-tip"><div className="tip-icon"><Sparkles size={14} /></div><strong>Small steps add up.</strong><p>A little progress today makes tomorrow easier.</p><Link to="/app/planner" onClick={() => setMobileOpen(false)}>See today's plan <ArrowUpRight size={13} /></Link></div>}
        <button className="profile-button" onClick={() => { setMobileOpen(false); navigate('/app/profile') }}><span className="profile-avatar">{user?.name.slice(0, 1).toUpperCase()}</span><span className="profile-copy"><strong>{user?.name}</strong><small>{isAdmin ? 'Administrator' : 'Student workspace'}</small></span><Settings2 size={16} /></button>
      </div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <div className="topbar-left">
          <button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={19} /></button>
          <button className="collapse-button" aria-label="Toggle sidebar" onClick={() => setCollapsed(!collapsed)}><PanelLeftClose size={17} /></button>
          <span className="breadcrumb">{isAdmin ? 'Admin' : 'Workspace'} <span>/</span> <strong>{title}</strong></span>
        </div>
        <div className="topbar-right">
          <span className="topbar-date"><Clock3 size={14} /> {isAdmin ? 'Topic categorization mode' : 'Your next step, at your pace'}</span>
          <div className="topbar-divider" />
          <button className="icon-action" aria-label="Sign out" onClick={logout}><LogOut size={17} /></button>
        </div>
      </header>
      {notice && <Notice tone="error">{notice}</Notice>}
      <main className="page-content">
        <AnimatePresence mode="wait">
          <motion.div key={location.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
            <Outlet context={context} />
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="app-footer"><span>Made for steady progress.</span><span><ShieldCheck size={13} /> Your study space is private</span></footer>
    </div>
  </div>
}

