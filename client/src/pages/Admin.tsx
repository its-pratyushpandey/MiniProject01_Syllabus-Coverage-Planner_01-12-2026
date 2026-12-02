import { useEffect, useState, type FormEvent } from 'react'
import { Building2, ChevronLeft, ChevronRight, Eye, FileText, GraduationCap, History, ListChecks, Plus, Trash2, Users } from 'lucide-react'
import { api, errorMessage, priorityLabels, type Topic } from '../lib/api'
import { Badge, Button, EmptyState, Notice, PageHeader, Panel, StatCard } from '../components/UI'

type Overview = {
  students: number
  syllabi: number
  topics: number
  papers: number
  needsReview: number
  uncategorizedTopics?: number
  institutionsCount?: number
  categorizationCount?: number
  categoryCounts?: Record<Topic['priority'], number>
}
type EvidenceQuestion = { text: string; marks: number; year?: number; paperName?: string }
type ReviewTopic = Pick<Topic, '_id' | 'name' | 'subject' | 'priority'> & {
  unit?: string
  source: string
  syllabus?: { title: string; institution?: string }
  categorizedBy?: { name: string }
  historicalFrequency: number
  historicalMarks: number
  evidenceQuestions?: EvidenceQuestion[]
  lastCategorization?: { adminName: string; notes?: string; updatedAt: string } | null
}
type CategoryRow = { _id: string; key: Topic['priority']; label: string; description: string; weight: number }
type InstitutionRow = { _id: string; name: string; code: string; description: string; syllabiCount: number }
type CohortRow = {
  syllabusId: string
  title: string
  studentName: string
  course: string
  institution: string
  institutionCode: string
  topicCount: number
  completedTopics: number
  completionPercent: number
  highPriorityDone: number
  highPriorityTotal: number
  quizAttempts: number
  averageQuizScore: number | null
  studySessions: number
  studyMinutes: number
  paperCount: number
}
type AuditEntry = { _id: string; priority: Topic['priority']; adminName: string; notes: string; createdAt: string }

export function Admin() {
  const [tab, setTab] = useState<'topics' | 'performance' | 'settings'>('topics')
  const [overview, setOverview] = useState<Overview | null>(null)
  const [topics, setTopics] = useState<ReviewTopic[]>([])
  const [categories, setCategories] = useState<CategoryRow[]>([])
  const [institutions, setInstitutions] = useState<InstitutionRow[]>([])
  const [institutionFilter, setInstitutionFilter] = useState('')
  const [cohorts, setCohorts] = useState<CohortRow[]>([])
  const [perfSummary, setPerfSummary] = useState<{ activeSyllabi: number; averageCompletion: number; averageQuizScore: number | null; totalStudyMinutes: number } | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [search, setSearch] = useState('')
  const [priorityFilter, setPriorityFilter] = useState<'all' | Topic['priority']>('all')
  const [uncategorizedOnly, setUncategorizedOnly] = useState(false)
  const [savingTopic, setSavingTopic] = useState('')
  const [evidenceTopic, setEvidenceTopic] = useState<ReviewTopic | null>(null)
  const [historyTopic, setHistoryTopic] = useState<{ topic: ReviewTopic; history: AuditEntry[] } | null>(null)
  const [instName, setInstName] = useState('')
  const [instCode, setInstCode] = useState('')
  const [instDesc, setInstDesc] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ page: String(page), limit: '30' })
    if (search.trim()) params.set('search', search.trim())
    if (priorityFilter !== 'all') params.set('priority', priorityFilter)
    if (uncategorizedOnly) params.set('uncategorized', 'true')
    if (institutionFilter) params.set('institutionId', institutionFilter)
    const instParam = institutionFilter ? `?institutionId=${encodeURIComponent(institutionFilter)}` : ''

    Promise.all([
      api.get(`/admin/overview${instParam}`),
      api.get(`/admin/topics?${params.toString()}`),
      api.get('/admin/categories'),
      api.get('/admin/institutions'),
      api.get(`/admin/performance${instParam}`),
    ])
      .then(([stats, list, catRes, instRes, perfRes]) => {
        if (!active) return
        setOverview(stats.data.overview)
        setTopics(list.data.topics)
        setPages(list.data.pages)
        setTotal(list.data.total)
        setCategories(catRes.data.categories || [])
        setInstitutions(instRes.data.institutions || [])
        setCohorts(perfRes.data.cohorts || [])
        setPerfSummary(perfRes.data.summary || null)
        setError('')
      })
      .catch((issue) => { if (active) setError(errorMessage(issue)) })
    return () => { active = false }
  }, [page, search, priorityFilter, uncategorizedOnly, institutionFilter])

  const labelForPriority = (key: Topic['priority']) =>
    categories.find((c) => c.key === key)?.label || priorityLabels[key]

  async function assignCategory(topic: ReviewTopic, priority: Topic['priority']) {
    setSavingTopic(topic._id)
    setError(''); setMessage('')
    try {
      const { data } = await api.patch(`/admin/topics/${topic._id}`, { priority })
      setTopics((current) => current.map((item) => item._id === topic._id
        ? { ...item, priority: data.topic.priority, categorizedBy: data.topic.categorizedBy }
        : item))
      const instParam = institutionFilter ? `?institutionId=${encodeURIComponent(institutionFilter)}` : ''
      const refreshedOverview = await api.get(`/admin/overview${instParam}`)
      setOverview(refreshedOverview.data.overview)
      setMessage(`Category updated for ${topic.name}.`)
    } catch (issue) {
      setError(errorMessage(issue))
    } finally {
      setSavingTopic('')
    }
  }

  async function openHistory(topic: ReviewTopic) {
    try {
      const { data } = await api.get(`/admin/topics/${topic._id}/history`)
      setHistoryTopic({ topic, history: data.history || [] })
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function createInstitution(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setError(''); setMessage('')
    try {
      const { data } = await api.post('/admin/institutions', { name: instName, code: instCode, description: instDesc })
      setInstitutions((prev) => [...prev, { ...data.institution, syllabiCount: 0 }])
      setInstName(''); setInstCode(''); setInstDesc('')
      setMessage(`Institution "${data.institution.name}" (${data.institution.code}) created.`)
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function deleteInstitution(inst: InstitutionRow) {
    if (!window.confirm(`Remove institution "${inst.name}"? Linked students and syllabi will remain intact.`)) return
    try {
      await api.delete(`/admin/institutions/${inst._id}`)
      setInstitutions((prev) => prev.filter((item) => item._id !== inst._id))
      if (institutionFilter === inst._id) setInstitutionFilter('')
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function updateCategory(cat: CategoryRow) {
    setBusy(true); setError(''); setMessage('')
    try {
      const { data } = await api.patch(`/admin/categories/${cat.key}`, {
        label: cat.label,
        description: cat.description,
        weight: Number(cat.weight),
      })
      setCategories((prev) => prev.map((c) => c.key === cat.key ? data.category : c))
      setMessage(`Category "${data.category.label}" saved.`)
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  return <div className="dashboard-page">
    <PageHeader
      eyebrow="ACADEMIC OPERATIONS"
      title="Admin overview"
      description="Categorize syllabus topics, monitor student cohort progress, and manage institutions and category definitions."
      action={institutions.length > 0 ? <div className="select-wrap">
        <select value={institutionFilter} onChange={(e) => { setInstitutionFilter(e.target.value); setPage(1) }} aria-label="Filter by institution">
          <option value="">All institutions</option>
          {institutions.map((inst) => <option key={inst._id} value={inst._id}>{inst.name} ({inst.code})</option>)}
        </select>
      </div> : undefined}
    />
    {error && <Notice tone="error">{error}</Notice>}
    {message && <Notice tone="success">{message}</Notice>}

    <div className="stats-grid">{[
      ['Students', overview?.students ?? '—', Users, `${overview?.institutionsCount ?? 0} institutions registered`],
      ['Syllabi', overview?.syllabi ?? '—', GraduationCap, `${perfSummary?.averageCompletion ?? 0}% avg syllabus progress`],
      ['Topics', overview?.topics ?? '—', ListChecks, `${overview?.uncategorizedTopics ?? 0} awaiting admin review`],
      ['Papers to review', overview?.needsReview ?? '—', FileText, `${overview?.papers ?? 0} total papers · ${overview?.categorizationCount ?? 0} audits`],
    ].map(([label, value, Icon, note]) => <StatCard key={String(label)} label={String(label)} value={value as string | number} note={String(note)} icon={Icon as typeof Users} />)}</div>

    {overview?.categoryCounts && <div className="admin-category-strip">
      {(['high', 'important', 'medium', 'low'] as const).map((key) => (
        <Badge key={key} tone={key}>{labelForPriority(key)}: {overview.categoryCounts?.[key] ?? 0}</Badge>
      ))}
    </div>}

    <div className="tabs-row" role="tablist">
      <button role="tab" aria-selected={tab === 'topics'} className={tab === 'topics' ? 'tab-active' : ''} onClick={() => setTab('topics')}>Topic categorization <span>{total}</span></button>
      <button role="tab" aria-selected={tab === 'performance'} className={tab === 'performance' ? 'tab-active' : ''} onClick={() => setTab('performance')}>Student performance <span>{cohorts.length}</span></button>
      <button role="tab" aria-selected={tab === 'settings'} className={tab === 'settings' ? 'tab-active' : ''} onClick={() => setTab('settings')}>Institutions & categories <span>{institutions.length}</span></button>
    </div>

    {tab === 'topics' && <Panel>
      <div className="panel-heading">
        <div><div className="eyebrow">TOPIC CATEGORIZATION</div><h2>Review syllabus topics</h2></div>
        <Badge tone="blue">{total} matching topic{total === 1 ? '' : 's'}</Badge>
      </div>
      <div className="topic-filters admin-filters">
        <input
          type="search"
          placeholder="Search topics, subjects, or units…"
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1) }}
          aria-label="Search syllabus topics"
        />
        <select value={priorityFilter} onChange={(event) => { setPriorityFilter(event.target.value as typeof priorityFilter); setPage(1) }} aria-label="Filter by category">
          <option value="all">All categories</option>
          {(['high', 'important', 'medium', 'low'] as const).map((key) => <option value={key} key={key}>{labelForPriority(key)}</option>)}
        </select>
        <label className="admin-checkbox">
          <input type="checkbox" checked={uncategorizedOnly} onChange={(event) => { setUncategorizedOnly(event.target.checked); setPage(1) }} />
          <span>Awaiting admin review only</span>
        </label>
      </div>
      {topics.length ? <>
        <div className="mastery-table admin-topic-table">
          <div className="mastery-head"><span>Topic</span><span>Subject</span><span>Past-paper evidence</span><span>Admin category</span></div>
          {topics.map((topic) => <div className="mastery-row" key={topic._id}>
            <div><strong>{topic.name}</strong><small>{topic.syllabus?.title || 'Syllabus'}{topic.unit ? ` · ${topic.unit}` : ''} · {topic.source === 'document' ? 'Document extraction' : 'Student entry'}</small></div>
            <span>{topic.subject}</span>
            <div className="admin-evidence-cell">
              <span>{topic.historicalFrequency} question{topic.historicalFrequency === 1 ? '' : 's'} · {topic.historicalMarks} observed marks</span>
              <div className="admin-evidence-actions">
                {topic.evidenceQuestions && topic.evidenceQuestions.length > 0 && (
                  <button type="button" className="subtle-link admin-evidence-btn" onClick={() => setEvidenceTopic(topic)}>
                    <Eye size={13} /> Inspect questions
                  </button>
                )}
                {topic.lastCategorization && (
                  <button type="button" className="subtle-link admin-evidence-btn" onClick={() => openHistory(topic)}>
                    <History size={13} /> Audit log
                  </button>
                )}
              </div>
            </div>
            <div className="admin-category-control">
              <select
                aria-label={`Category for ${topic.name}`}
                value={topic.priority}
                disabled={savingTopic === topic._id}
                onChange={(event) => void assignCategory(topic, event.target.value as Topic['priority'])}
              >
                {(['high', 'important', 'medium', 'low'] as const).map((key) => <option value={key} key={key}>{labelForPriority(key)}</option>)}
              </select>
              <small>{topic.categorizedBy?.name ? `Set by ${topic.categorizedBy.name}` : 'Set by syllabus owner'}</small>
            </div>
          </div>)}
        </div>
        {pages > 1 && <div className="admin-pagination">
          <span>{(page - 1) * 30 + 1}–{Math.min(page * 30, total)} of {total} topics</span>
          <div>
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} aria-label="Previous topic page"><ChevronLeft size={15} /> Previous</Button>
            <Button variant="secondary" disabled={page >= pages} onClick={() => setPage((current) => current + 1)} aria-label="Next topic page">Next <ChevronRight size={15} /></Button>
          </div>
        </div>}
      </> : <EmptyState title="No matching topics to review." description="Adjust your search or filters, or wait for students to add syllabus topics." />}
    </Panel>}

    {tab === 'performance' && <Panel>
      <div className="panel-heading">
        <div><div className="eyebrow">REAL-TIME COHORT MONITORING</div><h2>Student syllabus coverage & performance</h2></div>
        {perfSummary && <Badge tone="green">Avg coverage: {perfSummary.averageCompletion}%{perfSummary.averageQuizScore !== null ? ` · Avg mock: ${perfSummary.averageQuizScore}%` : ''}</Badge>}
      </div>
      {cohorts.length ? <div className="mastery-table">
        <div className="mastery-head"><span>Syllabus & student</span><span>Coverage</span><span>High priority & mocks</span><span>Activity</span></div>
        {cohorts.map((row) => <div className="mastery-row" key={row.syllabusId}>
          <div><strong>{row.title}</strong><small>{row.studentName}{row.course ? ` · ${row.course}` : ''}{row.institution ? ` · ${row.institution}` : ''}</small></div>
          <div className="mastery-progress"><div className="mini-bar"><i style={{ width: `${row.completionPercent}%` }} /></div><span>{row.completionPercent}% ({row.completedTopics}/{row.topicCount})</span></div>
          <span>{row.highPriorityDone}/{row.highPriorityTotal} high done · {row.averageQuizScore === null ? 'No mocks' : `${row.averageQuizScore}% avg (${row.quizAttempts})`}</span>
          <span>{row.paperCount} papers · {row.studySessions} sessions ({row.studyMinutes} min)</span>
        </div>)}
      </div> : <EmptyState title="No student syllabi yet." description="Student progress metrics appear here in real time as learners create syllabi and study." />}
    </Panel>}

    {tab === 'settings' && <div className="materials-grid">
      <Panel>
        <div className="panel-heading"><div><div className="eyebrow">MULTI-INSTITUTE SUPPORT</div><h2>Institutions & cohorts</h2></div><span className="heading-icon"><Building2 size={17} /></span></div>
        <form className="form-stack upload-form" onSubmit={createInstitution}>
          <label>Institution name<input required minLength={2} maxLength={120} value={instName} onChange={(e) => setInstName(e.target.value)} placeholder="e.g. National Institute of Technology" /></label>
          <label>Join code <span className="optional">(letters, numbers, hyphens)</span><input required minLength={2} maxLength={32} value={instCode} onChange={(e) => setInstCode(e.target.value.toUpperCase())} placeholder="e.g. NIT-CSE" /></label>
          <label>Description <span className="optional">(optional)</span><input maxLength={500} value={instDesc} onChange={(e) => setInstDesc(e.target.value)} placeholder="Department or cohort notes" /></label>
          <Button loading={busy}><Plus size={14} /> Add institution</Button>
        </form>
        {institutions.length > 0 && <div className="document-list" style={{ marginTop: 16 }}>
          {institutions.map((inst) => <div className="document-row" key={inst._id}>
            <span className="document-icon"><Building2 size={16} /></span>
            <div><strong>{inst.name} ({inst.code})</strong><small>{inst.syllabiCount} syllabi{inst.description ? ` · ${inst.description}` : ''}</small></div>
            <button type="button" className="icon-action danger-action" onClick={() => deleteInstitution(inst)} aria-label={`Delete ${inst.name}`}><Trash2 size={14} /></button>
          </div>)}
        </div>}
      </Panel>
      <Panel>
        <div className="panel-heading"><div><div className="eyebrow">CATEGORIES TABLE</div><h2>Manage category labels</h2></div></div>
        <div className="form-stack">
          {categories.map((cat) => <div className="category-editor-row" key={cat.key}>
            <div className="category-editor-head"><Badge tone={cat.key}>{cat.key.toUpperCase()}</Badge><small>Priority weight: {cat.weight}</small></div>
            <div className="syllabus-form">
              <label>Display label<input value={cat.label} maxLength={60} onChange={(e) => setCategories((prev) => prev.map((c) => c.key === cat.key ? { ...c, label: e.target.value } : c))} /></label>
              <label>Weight (1–10)<input type="number" min={1} max={10} value={cat.weight} onChange={(e) => setCategories((prev) => prev.map((c) => c.key === cat.key ? { ...c, weight: Number(e.target.value) } : c))} /></label>
            </div>
            <label>Description<input value={cat.description} maxLength={240} onChange={(e) => setCategories((prev) => prev.map((c) => c.key === cat.key ? { ...c, description: e.target.value } : c))} /></label>
            <div className="modal-actions"><Button type="button" variant="secondary" loading={busy} onClick={() => updateCategory(cat)}>Save {cat.key}</Button></div>
          </div>)}
        </div>
      </Panel>
    </div>}

    {evidenceTopic && <div className="modal-backdrop" onClick={() => setEvidenceTopic(null)}>
      <div className="modal-card" onClick={(event) => event.stopPropagation()}>
        <div className="panel-heading">
          <div><div className="eyebrow">MAPPED PAST-PAPER EVIDENCE</div><h2>{evidenceTopic.name}</h2><p>{evidenceTopic.subject} · {evidenceTopic.historicalFrequency} mapped question{evidenceTopic.historicalFrequency === 1 ? '' : 's'}</p></div>
          <button className="close-button" onClick={() => setEvidenceTopic(null)} aria-label="Close">×</button>
        </div>
        <div className="evidence-modal-list">
          {evidenceTopic.evidenceQuestions?.map((q, idx) => <div className="evidence-modal-item" key={idx}>
            <p>{q.text}</p>
            <small>{q.paperName || 'Past paper'}{q.year ? ` · ${q.year}` : ''} · {q.marks || 0} marks</small>
          </div>)}
        </div>
      </div>
    </div>}

    {historyTopic && <div className="modal-backdrop" onClick={() => setHistoryTopic(null)}>
      <div className="modal-card" onClick={(event) => event.stopPropagation()}>
        <div className="panel-heading">
          <div><div className="eyebrow">TOPIC CATEGORIZATION AUDIT</div><h2>{historyTopic.topic.name}</h2><p>History of admin priority assignments</p></div>
          <button className="close-button" onClick={() => setHistoryTopic(null)} aria-label="Close">×</button>
        </div>
        <div className="evidence-modal-list">
          {historyTopic.history.map((entry) => <div className="evidence-modal-item" key={entry._id}>
            <p><Badge tone={entry.priority}>{labelForPriority(entry.priority)}</Badge> assigned by <strong>{entry.adminName}</strong></p>
            {entry.notes && <p>{entry.notes}</p>}
            <small>{new Date(entry.createdAt).toLocaleString()}</small>
          </div>)}
        </div>
      </div>
    </div>}
  </div>
}
