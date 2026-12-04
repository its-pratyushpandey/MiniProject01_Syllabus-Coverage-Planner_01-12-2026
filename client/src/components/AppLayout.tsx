import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { BookOpen, CalendarDays, ChartNoAxesCombined, ChevronDown, CircleHelp, GraduationCap, LayoutDashboard, LogOut, Menu, MessageSquareText, Mic, Settings2, ShieldCheck, Sparkles, Target, X, Zap } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { api, authApi, errorMessage, type Syllabus } from '../lib/api'
import { Button, Notice } from './UI'
import { SiteFooter } from './SiteFooter'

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
  const [toolsOpen, setToolsOpen] = useState(false)
  const [syllabi, setSyllabi] = useState<Syllabus[]>([])
  const [selected, setSelected] = useState(() => localStorage.getItem('active-syllabus') || '')
  const [selectionOpen, setSelectionOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const pickerRef = useRef<HTMLDivElement>(null)
  const toolsMenuRef = useRef<HTMLDivElement>(null)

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

  useEffect(() => {
    if (!toolsOpen) return
    function onPointerDown(event: MouseEvent) {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(event.target as Node)) setToolsOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setToolsOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [toolsOpen])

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

  function closeNavigation() {
    setMobileOpen(false)
    setToolsOpen(false)
  }

  const effectiveSelected = syllabi.some((item) => item._id === selected) ? selected : (syllabi[0]?._id || '')
  const active = syllabi.find((item) => item._id === effectiveSelected)
  const context: WorkspaceContext = { syllabi, selected: effectiveSelected, chooseSyllabus, refreshSyllabi: syncSyllabi }
  const isLinkActive = (path: string) => location.pathname === path
    || (path === '/app/syllabi' && location.pathname.startsWith('/app/syllabi/'))
  const isToolsActive = studyLinks.some(({ path }) => location.pathname === path)

  return <div className="app-shell">
    <header className="app-navbar">
      <div className="navbar-inner">
        <Link className="brand" to={isAdmin ? '/app/admin' : '/app'} onClick={closeNavigation}>
          <span className="brand-mark"><GraduationCap size={18} /></span>
          <span>syllabus<span className="brand-light">.study</span></span>
        </Link>
        <nav className="navbar-links" aria-label="Main navigation">
          {isAdmin
            ? <Link className={`navbar-link ${isLinkActive('/app/admin') ? 'active' : ''}`} to="/app/admin"><Target size={16} /> Admin review</Link>
            : <>
              {mainLinks.map(({ label, path, icon: Icon }) => <Link className={`navbar-link ${isLinkActive(path) ? 'active' : ''}`} key={path} to={path} onClick={closeNavigation}><Icon size={16} /> {label}{path === '/app/syllabi' && <span className="navbar-count">{syllabi.length}</span>}</Link>)}
              <div className="nav-tools-wrap" ref={toolsMenuRef}>
                <button type="button" className={`navbar-link nav-tools-trigger ${isToolsActive ? 'active' : ''}`} aria-expanded={toolsOpen} onClick={() => setToolsOpen((open) => !open)}>
                  <Sparkles size={16} /> Study tools <ChevronDown size={14} className={toolsOpen ? 'rotate' : ''} />
                </button>
                {toolsOpen && <div className="nav-tools-menu" aria-label="Study tools">
                  {studyLinks.map(({ label, path, icon: Icon }) => <Link className={`nav-tools-link ${isLinkActive(path) ? 'active' : ''}`} key={path} to={path} onClick={() => setToolsOpen(false)}><Icon size={16} /><span>{label}</span></Link>)}
                </div>}
              </div>
            </>}
        </nav>
        <div className="navbar-actions">
          {!isAdmin && <div className="syllabus-select-wrap navbar-syllabus" ref={pickerRef}>
            <button type="button" className="syllabus-select" aria-expanded={selectionOpen} aria-haspopup="listbox" onClick={() => setSelectionOpen((open) => !open)}>
              <span className="select-icon"><BookOpen size={16} /></span>
              <span className="select-text"><small>ACTIVE SUBJECT</small><strong>{active?.title || 'Choose a syllabus'}</strong></span>
              <ChevronDown size={15} className={selectionOpen ? 'rotate' : ''} />
            </button>
            {selectionOpen && <div className="select-dropdown" role="listbox" aria-label="Choose a syllabus">
              {syllabi.length
                ? syllabi.map((item) => <button type="button" role="option" aria-selected={item._id === effectiveSelected} key={item._id} onClick={() => chooseSyllabus(item._id)}>{item.title}</button>)
                : <button type="button" onClick={() => { setSelectionOpen(false); navigate('/app/syllabi') }}>Create your first syllabus</button>}
            </div>}
          </div>}
          <button className="navbar-profile" onClick={() => { closeNavigation(); navigate('/app/profile') }} aria-label="Open profile and preferences">
            <span className="profile-avatar">{user?.name.slice(0, 1).toUpperCase()}</span>
            <span className="profile-copy"><strong>{user?.name}</strong><small>{isAdmin ? 'Administrator' : 'Student workspace'}</small></span>
            <Settings2 size={16} />
          </button>
          <button className="navbar-logout" aria-label="Sign out" onClick={logout}><LogOut size={17} /></button>
          <button className="navbar-toggle" aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)}>
            {mobileOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </div>
      {mobileOpen && <nav className="mobile-nav-panel" aria-label="Mobile navigation">
        {isAdmin ? <>
          <div className="mobile-nav-label">ADMINISTRATION</div>
          <Link className={`mobile-nav-link ${isLinkActive('/app/admin') ? 'active' : ''}`} to="/app/admin" onClick={closeNavigation}><Target size={17} /> Admin review</Link>
        </> : <>
          <div className="mobile-nav-label">WORKSPACE</div>
          {mainLinks.map(({ label, path, icon: Icon }) => <Link className={`mobile-nav-link ${isLinkActive(path) ? 'active' : ''}`} key={path} to={path} onClick={closeNavigation}><Icon size={17} /> {label}{path === '/app/syllabi' && <span className="navbar-count">{syllabi.length}</span>}</Link>)}
          <div className="mobile-nav-label">STUDY TOOLS</div>
          {studyLinks.map(({ label, path, icon: Icon }) => <Link className={`mobile-nav-link ${isLinkActive(path) ? 'active' : ''}`} key={path} to={path} onClick={closeNavigation}><Icon size={17} /> {label}</Link>)}
        </>}
        <div className="mobile-nav-account">
          <button className="mobile-nav-link" onClick={() => { closeNavigation(); navigate('/app/profile') }}><Settings2 size={17} /> Profile & preferences</button>
          <button className="mobile-nav-link" onClick={logout}><LogOut size={17} /> Sign out</button>
        </div>
      </nav>}
    </header>
    <div className="app-main">
      {notice && <Notice tone="error">{notice}</Notice>}
      <main className="page-content">
        <AnimatePresence mode="wait">
          <motion.div key={location.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
            <Outlet context={context} />
          </motion.div>
        </AnimatePresence>
      </main>
      <SiteFooter variant="workspace" role={isAdmin ? 'admin' : 'student'} status="Your study space is private" />
    </div>
  </div>
}

