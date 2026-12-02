import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Activity, ArrowRight, ArrowUpRight, BookOpen, CheckCircle2, FileText, Plus, Sparkles, Target, TrendingUp } from 'lucide-react'
import { api, errorMessage, priorityLabels, type Syllabus, type Topic } from '../lib/api'
import type { WorkspaceContext } from '../components/AppLayout'
import { Badge, Button, EmptyState, Notice, PageHeader, Panel, StatCard } from '../components/UI'

type Summary = {
  totalTopics: number
  completedTopics: number
  completion: number
  quizAttempts: number
  averageScore: number | null
  papers: number
  remainingMinutes?: number
  estimatedDaysNeeded?: number
}
type Analytics = {
  summary: Summary
  topics: Array<{ id: string; name: string; subject: string; priority: string; completion: number; status: string; quizAccuracy: number | null }>
  weakTopics: Array<{ id: string; name: string; quizAccuracy: number | null }>
  nextTopic: { id: string; name: string; subject: string; priority: Topic['priority']; completion: number; remainingMinutes: number; historicalFrequency: number; historicalMarks: number; quizAccuracy: number | null; reason: string } | null
  history?: Array<{ date: string; score: number }>
}

function formatHours(minutes?: number) {
  if (!minutes) return '0 min'
  if (minutes < 60) return `${minutes} min`
  return `${Math.round((minutes / 60) * 10) / 10} hrs`
}

export function Dashboard() {
  const { syllabi, selected, chooseSyllabus } = useOutletContext<WorkspaceContext>()
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [error, setError] = useState('')
  const [weekday] = useState(() => new Date().toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase())
  const navigate = useNavigate()
  const active = syllabi.find((item) => item._id === selected)

  useEffect(() => {
    if (!active) return
    let mounted = true
    api.get(`/ai/analytics/${active._id}`)
      .then(({ data }) => { if (mounted) { setAnalytics(data); setError('') } })
      .catch((issue) => { if (mounted) setError(errorMessage(issue)) })
    return () => { mounted = false }
  }, [active])

  if (!syllabi.length) return <div className="dashboard-page"><PageHeader eyebrow="YOUR LEARNING, IN ONE PLACE" title="Start with a subject." description="Create your first syllabus to turn scattered prep into a plan that makes sense." /><Panel><EmptyState title="Your study space is ready" description="Add a subject and exam date. Then bring in topics, past papers, and the materials you want to study." action={<Button onClick={() => navigate('/app/syllabi')}><Plus size={16} /> Create a syllabus</Button>} /></Panel></div>
  const stats = analytics?.summary
  const data = (analytics?.history || []).map((item) => ({ ...item, date: new Date(item.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) }))
  const remainingNote = stats?.remainingMinutes
    ? ` · ${formatHours(stats.remainingMinutes)} left (~${stats.estimatedDaysNeeded}d)`
    : ''
  return <div className="dashboard-page"><PageHeader eyebrow={`A STEADY STEP FOR ${weekday}`} title="Your study overview" description={active ? `${active.title}${active.examDate ? ` · Exam ${new Date(active.examDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}` : 'A clear picture of where your preparation stands.'} action={<div className="select-wrap"><select value={selected} onChange={(event) => chooseSyllabus(event.target.value)} aria-label="Select syllabus">{syllabi.map((item) => <option value={item._id} key={item._id}>{item.title}</option>)}</select></div>} />
    {error && <Notice tone="error">{error}</Notice>}
    <div className="stats-grid">
      <StatCard label="Syllabus covered" value={`${stats?.completion ?? active?.progress ?? 0}%`} note={`${stats?.completedTopics ?? 0} complete · ${stats?.totalTopics ?? 0} topics${remainingNote}`} icon={Target} />
      <StatCard label="Mock exams" value={stats?.quizAttempts ?? 0} note={stats?.averageScore === null || stats?.averageScore === undefined ? 'Your results will appear here' : `${stats.averageScore}% average score`} icon={Activity} tone="green" />
      <StatCard label="Past papers" value={stats?.papers ?? active?.paperCount ?? 0} note="Latest 5 papers retained" icon={FileText} tone="blue" />
      <StatCard label="Topics to revisit" value={analytics?.weakTopics.length ?? 0} note="Based on progress & quiz results" icon={TrendingUp} tone="amber" />
    </div>
    <div className="dashboard-grid"><Panel className="chart-panel"><div className="panel-heading"><div><div className="eyebrow">KNOWLEDGE CHECKS</div><h2>Recent performance</h2></div><Link className="subtle-link" to="/app/analytics">View insights <ArrowRight size={14} /></Link></div>{data.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{ left: -18, right: 12, top: 8 }}><defs><linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7064d9" stopOpacity={0.16} /><stop offset="95%" stopColor="#7064d9" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#eeedf3" vertical={false} /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#9a99a8' }} /><YAxis domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#9a99a8' }} /><Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #eeedf3', boxShadow: '0 8px 25px #24204a12' }} formatter={(value) => [`${value}%`, 'Score']} /><Area type="monotone" dataKey="score" stroke="#7669db" strokeWidth={2.5} fill="url(#scoreFill)" /></AreaChart></ResponsiveContainer></div> : <EmptyState title="Your progress, over time" description="Complete a mock exam and your score history will be charted here." action={<Link className="button button-secondary" to="/app/exams">Start a mock exam <ArrowUpRight size={15} /></Link>} />}</Panel>
      <Panel className="focus-panel"><div className="panel-heading"><div><div className="eyebrow">A THOUGHTFUL NEXT STEP</div><h2>Topics to revisit</h2></div><span className="heading-icon"><Sparkles size={16} /></span></div>
        {analytics?.nextTopic && <div className="next-topic-callout">
          <div className="eyebrow">DATA-DRIVEN RECOMMENDATION</div>
          <strong>{analytics.nextTopic.name}</strong>
          <p>{analytics.nextTopic.reason}</p>
          <div className="next-topic-meta"><Badge tone={analytics.nextTopic.priority}>{priorityLabels[analytics.nextTopic.priority]}</Badge><span>{analytics.nextTopic.remainingMinutes} min remaining</span><span>{analytics.nextTopic.historicalFrequency} mapped questions</span></div>
          <Link to={`/app/syllabi/${active?._id || selected}`}>Open syllabus <ArrowRight size={14} /></Link>
        </div>}
        {analytics?.weakTopics.length ? <div className="focus-list">{analytics.weakTopics.slice(0, 4).map((topic) => <Link className="focus-row" to={`/app/syllabi/${active?._id || selected}`} key={topic.id}><span className="focus-marker" /><div><strong>{topic.name}</strong><small>{topic.quizAccuracy === null ? 'Priority topic · incomplete' : `Quiz accuracy · ${topic.quizAccuracy}%`}</small></div><ArrowUpRight size={15} /></Link>)}</div> : !analytics?.nextTopic && <div className="focus-empty"><div className="focus-empty-icon"><CheckCircle2 size={20} /></div><strong>Nothing urgent to flag.</strong><p>As you study and check your understanding, recommendations will appear here.</p></div>}
        <Link className="focus-footer" to="/app/analytics">See all insights <ArrowRight size={14} /></Link>
      </Panel></div>
    <div className="section-row"><div><div className="eyebrow">YOUR SUBJECTS</div><h2>Keep your momentum</h2></div><Link className="subtle-link" to="/app/syllabi">All syllabi <ArrowRight size={14} /></Link></div><div className="subject-grid">{syllabi.slice(0, 3).map((syllabus) => <Link className="subject-card" to={`/app/syllabi/${syllabus._id}`} key={syllabus._id}><div className="subject-top"><span className="subject-icon"><BookOpen size={17} /></span><span className="subject-date">{syllabus.examDate ? `Exam ${new Date(syllabus.examDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'No exam date set'}</span></div><h3>{syllabus.title}</h3><p>{syllabus.institution || `${syllabus.topicCount || 0} topics · ${syllabus.paperCount || 0} past papers`}</p><div className="subject-progress"><div className="mini-bar"><i style={{ width: `${syllabus.progress || 0}%` }} /></div><span>{syllabus.progress || 0}%</span></div></Link>)}<button className="subject-add" onClick={() => navigate('/app/syllabi')}><span><Plus size={18} /></span><strong>Add another subject</strong><small>Build another focused workspace</small></button></div>
  </div>
}

export function Syllabi() {
  const { syllabi, chooseSyllabus, refreshSyllabi } = useOutletContext<WorkspaceContext>()
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [institution, setInstitution] = useState('')
  const [institutionCode, setInstitutionCode] = useState('')
  const [description, setDescription] = useState('')
  const [examDate, setExamDate] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  async function create(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const { data } = await api.post('/syllabi', {
        title,
        institution,
        institutionCode: institutionCode.trim() || undefined,
        description,
        examDate: examDate ? new Date(`${examDate}T00:00:00.000Z`).toISOString() : '',
      })
      await refreshSyllabi()
      chooseSyllabus(data.syllabus._id); navigate(`/app/syllabi/${data.syllabus._id}`)
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }
  return <div className="dashboard-page"><PageHeader eyebrow="YOUR SUBJECTS" title="My syllabi" description="Keep each subject, deadline, and bit of progress in one thoughtful place." action={<Button onClick={() => setShowForm(!showForm)}><Plus size={16} /> New syllabus</Button>} />
    {error && <Notice tone="error">{error}</Notice>}
    {showForm && <Panel className="create-panel"><div className="panel-heading"><div><div className="eyebrow">NEW WORKSPACE</div><h2>Start with the basics</h2></div><button className="close-button" onClick={() => setShowForm(false)} aria-label="Close">×</button></div><form className="syllabus-form" onSubmit={create}><label>Subject or syllabus name<input required minLength={2} maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. DBMS · Semester 4" /></label><label>School or institution <span className="optional">(optional)</span><input value={institution} onChange={(event) => setInstitution(event.target.value)} maxLength={120} placeholder="University or school" /></label><label>Institution code <span className="optional">(optional)</span><input value={institutionCode} onChange={(event) => setInstitutionCode(event.target.value)} maxLength={32} placeholder="Optional institution code" /></label><label>Exam date <span className="optional">(optional)</span><input type="date" value={examDate} onChange={(event) => setExamDate(event.target.value)} /></label><label className="full-span">Notes or scope <span className="optional">(optional)</span><input value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} placeholder="Modules, exam pattern, or focus areas" /></label><Button loading={busy}>Create syllabus</Button></form></Panel>}
    {syllabi.length ? <div className="syllabi-grid">{syllabi.map((syllabus) => <SyllabusCard key={syllabus._id} syllabus={syllabus} onOpen={() => { chooseSyllabus(syllabus._id); navigate(`/app/syllabi/${syllabus._id}`) }} />)}</div> : <Panel><EmptyState title="No syllabi yet" description="Create a syllabus for the subject you're preparing for. You can add topics and upload materials as you go." action={<Button onClick={() => setShowForm(true)}><Plus size={16} /> Create a syllabus</Button>} /></Panel>}
  </div>
}

function SyllabusCard({ syllabus, onOpen }: { syllabus: Syllabus; onOpen: () => void }) {
  return <button className="syllabus-card" onClick={onOpen}><div className="syllabus-card-top"><span className="subject-icon"><BookOpen size={18} /></span><span className="subject-date">{syllabus.examDate ? `Exam ${new Date(syllabus.examDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'Exam date not set'}</span></div><h3>{syllabus.title}</h3><p>{syllabus.institution || 'Personal study workspace'}</p><div className="syllabus-card-meta"><span>{syllabus.topicCount || 0} topics</span><span>{syllabus.paperCount || 0} / 5 papers</span></div><div className="subject-progress"><div className="mini-bar"><i style={{ width: `${syllabus.progress || 0}%` }} /></div><span>{syllabus.progress || 0}%</span></div><div className="syllabus-card-footer">Open workspace <ArrowUpRight size={15} /></div></button>
}
