import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, Check, CheckCircle2, Download, FileText, Pencil, Plus, Printer, Sparkles, Trash2, UploadCloud, Wand2 } from 'lucide-react'
import { api, apiBaseUrl, errorMessage, priorityLabels, type Paper, type Syllabus, type Topic } from '../lib/api'
import type { WorkspaceContext } from '../components/AppLayout'
import { Badge, Button, EmptyState, Notice, PageHeader, Panel } from '../components/UI'

type DocumentRow = { _id?: string; id?: string; originalName: string; mimeType?: string; kind: string; createdAt: string }
type PaperDetail = Paper & { extractedText?: string }
type EditableQuestion = Paper['questions'][number]
type ProgressReport = {
  generatedAt: string
  student?: { name?: string; email?: string; course?: string }
  summary: { totalTopics: number; completedTopics: number; completionPercent: number; papersCount: number; quizAttempts: number; averageScore: number | null; remainingMinutes: number; estimatedDaysNeeded: number }
  nextTopic?: { name: string; reason: string; remainingMinutes: number } | null
  topics: Array<Topic & { remainingMinutes: number }>
  progressHistory: Array<{ _id: string; completionPercent: number; status: string; createdAt: string; topic?: { name?: string; subject?: string } }>
}

function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  const hrs = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins ? `${hrs}h ${mins}m` : `${hrs}h`
}

export function Workspace() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { refreshSyllabi } = useOutletContext<WorkspaceContext>()
  const [syllabus, setSyllabus] = useState<Syllabus | null>(null)
  const [topics, setTopics] = useState<Topic[]>([])
  const [papers, setPapers] = useState<Paper[]>([])
  const [documents, setDocuments] = useState<DocumentRow[]>([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [tab, setTab] = useState<'topics' | 'materials' | 'papers'>('topics')
  const [busy, setBusy] = useState(false)

  // Syllabus edit modal
  const [editingSyllabus, setEditingSyllabus] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editInstitution, setEditInstitution] = useState('')
  const [editExamDate, setEditExamDate] = useState('')
  const [editDescription, setEditDescription] = useState('')

  // Add topic form
  const [showTopic, setShowTopic] = useState(false)
  const [topicName, setTopicName] = useState('')
  const [subject, setSubject] = useState('')
  const [unit, setUnit] = useState('')
  const [priority, setPriority] = useState<Topic['priority']>('medium')
  const [difficulty, setDifficulty] = useState<Topic['difficulty']>('medium')
  const [estimatedMinutes, setEstimatedMinutes] = useState(60)
  const [marks, setMarks] = useState(0)

  // Edit topic modal
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null)

  // Topic filters
  const [topicQuery, setTopicQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | Topic['status']>('all')
  const [priorityFilter, setPriorityFilter] = useState<'all' | Topic['priority']>('all')

  // Upload state
  const [fileKind, setFileKind] = useState('syllabus')
  const [selectedMaterialFiles, setSelectedMaterialFiles] = useState<string[]>([])
  const materialInputRef = useRef<HTMLInputElement>(null)
  const [paperTitle, setPaperTitle] = useState('')
  const [paperSubject, setPaperSubject] = useState('')
  const [paperYear, setPaperYear] = useState('')
  const [selectedPaperFile, setSelectedPaperFile] = useState('')
  const paperInputRef = useRef<HTMLInputElement>(null)

  // Paper modal state
  const [selectedPaper, setSelectedPaper] = useState<PaperDetail | null>(null)
  const [report, setReport] = useState<ProgressReport | null>(null)
  const [showAddQuestion, setShowAddQuestion] = useState(false)
  const [newQNumber, setNewQNumber] = useState('')
  const [newQText, setNewQText] = useState('')
  const [newQMarks, setNewQMarks] = useState(5)
  const [newQType, setNewQType] = useState<'descriptive' | 'short-answer' | 'objective'>('descriptive')
  const [newQTopicId, setNewQTopicId] = useState('')
  const [editingQuestion, setEditingQuestion] = useState<EditableQuestion | null>(null)

  const load = useCallback(async () => {
    const [{ data }, { data: documentData }] = await Promise.all([api.get(`/syllabi/${id}`), api.get(`/documents/syllabi/${id}`)])
    setSyllabus(data.syllabus)
    setTopics(data.topics)
    setPapers(data.papers)
    setDocuments(documentData.documents)
    setError('')
  }, [id])

  useEffect(() => {
    let active = true
    Promise.all([api.get(`/syllabi/${id}`), api.get(`/documents/syllabi/${id}`)])
      .then(([{ data }, { data: documentData }]) => {
        if (!active) return
        setSyllabus(data.syllabus)
        setTopics(data.topics)
        setPapers(data.papers)
        setDocuments(documentData.documents)
        setError('')
      })
      .catch((issue) => { if (active) setError(errorMessage(issue)) })
    return () => { active = false }
  }, [id])

  function openEditSyllabus() {
    if (!syllabus) return
    setEditTitle(syllabus.title)
    setEditInstitution(syllabus.institution || '')
    setEditExamDate(syllabus.examDate ? syllabus.examDate.slice(0, 10) : '')
    setEditDescription(syllabus.description || '')
    setEditingSyllabus(true)
  }

  async function saveSyllabus(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setError(''); setMessage('')
    try {
      await api.patch(`/syllabi/${id}`, {
        title: editTitle,
        institution: editInstitution,
        description: editDescription,
        examDate: editExamDate ? new Date(`${editExamDate}T00:00:00.000Z`).toISOString() : '',
      })
      setEditingSyllabus(false)
      await Promise.all([load(), refreshSyllabi()])
      setMessage('Syllabus details updated.')
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function addTopic(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('')
    try {
      await api.post(`/syllabi/${id}/topics`, { name: topicName, subject, unit, priority, difficulty, estimatedMinutes, marks })
      setTopicName(''); setUnit(''); setShowTopic(false); setDifficulty('medium'); setEstimatedMinutes(60); setMarks(0)
      await Promise.all([load(), refreshSyllabi()])
      setMessage('Topic added to syllabus.')
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function updateTopic(topic: Topic, update: Partial<Topic>) {
    try {
      await api.patch(`/syllabi/${id}/topics/${topic._id}`, update)
      await Promise.all([load(), refreshSyllabi()])
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function saveEditedTopic(event: FormEvent) {
    event.preventDefault()
    if (!editingTopic) return
    setBusy(true); setError(''); setMessage('')
    try {
      await api.patch(`/syllabi/${id}/topics/${editingTopic._id}`, {
        name: editingTopic.name,
        subject: editingTopic.subject,
        unit: editingTopic.unit || '',
        priority: editingTopic.priority,
        difficulty: editingTopic.difficulty,
        estimatedMinutes: Number(editingTopic.estimatedMinutes),
        marks: Number(editingTopic.marks),
        completion: Number(editingTopic.completion),
      })
      setEditingTopic(null)
      await Promise.all([load(), refreshSyllabi()])
      setMessage('Topic updated.')
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function removeTopic(topic: Topic) {
    if (!window.confirm(`Remove "${topic.name}" from this syllabus?`)) return
    try {
      await api.delete(`/syllabi/${id}/topics/${topic._id}`)
      await Promise.all([load(), refreshSyllabi()])
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function autoPrioritize() {
    setBusy(true); setError(''); setMessage('')
    try {
      const { data } = await api.post(`/syllabi/${id}/auto-prioritize`, { overrideAdmin: false })
      await load()
      setMessage(
        data.updatedCount
          ? `Categorized ${data.updatedCount} topic${data.updatedCount === 1 ? '' : 's'} using mapped past-paper frequency, marks, and difficulty.${data.skippedAdminCount ? ` Preserved ${data.skippedAdminCount} admin-categorized topic(s).` : ''}`
          : `Topic priorities already match current evidence.${data.skippedAdminCount ? ` Preserved ${data.skippedAdminCount} admin-categorized topic(s).` : ''}`,
      )
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function uploadMaterials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setMessage('')
    const data = new FormData(event.currentTarget)
    data.set('kind', fileKind)
    setBusy(true)
    try {
      const result = await api.post(`/documents/syllabi/${id}`, data)
      const count = result.data.importedTopics
      setMessage(`${result.data.documents.length} document${result.data.documents.length === 1 ? '' : 's'} processed. ${count ? `${count} new topics extracted.` : 'Review extracted text and add topics manually if needed.'}${result.data.failures?.length ? ` Could not process: ${result.data.failures.map((item: { name: string }) => item.name).join(', ')}.` : ''}${result.data.aiNotice ? ` AI note: ${result.data.aiNotice}` : ''}`)
      if (materialInputRef.current) materialInputRef.current.value = ''
      setSelectedMaterialFiles([])
      await Promise.all([load(), refreshSyllabi()])
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function uploadPaper(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setMessage('')
    const data = new FormData(event.currentTarget)
    setBusy(true)
    try {
      const result = await api.post(`/documents/syllabi/${id}/papers`, data)
      setMessage(result.data.notice || `Paper processed with ${result.data.paper.questions.length} questions.`)
      setPaperTitle(''); setPaperSubject(''); setPaperYear(''); setSelectedPaperFile('')
      if (paperInputRef.current) paperInputRef.current.value = ''
      await Promise.all([load(), refreshSyllabi()])
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function inspectPaper(paper: Paper) {
    try {
      const { data } = await api.get(`/documents/papers/${paper._id}`)
      setSelectedPaper(data.paper)
      setShowAddQuestion(false)
      setEditingQuestion(null)
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function deletePaper(paper: Paper) {
    if (!window.confirm(`Delete "${paper.title || paper.originalName}"?`)) return
    try {
      await api.delete(`/documents/papers/${paper._id}`)
      await Promise.all([load(), refreshSyllabi()])
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function deleteDocument(document: DocumentRow) {
    const documentId = document._id || document.id
    if (!documentId || !window.confirm(`Delete "${document.originalName}"?`)) return
    try { await api.delete(`/documents/documents/${documentId}`); await load() } catch (issue) { setError(errorMessage(issue)) }
  }

  async function deleteSyllabus() {
    if (!window.confirm(`Delete "${syllabus?.title}" and all of its topics, papers, and saved plans? This cannot be undone.`)) return
    try {
      await api.delete(`/syllabi/${id}`)
      localStorage.removeItem('active-syllabus')
      await refreshSyllabi()
      navigate('/app/syllabi')
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function toggleQuestionTopic(question: Paper['questions'][number], topicId: string) {
    if (!selectedPaper) return
    const current = new Set(question.topicIds || [])
    if (current.has(topicId)) current.delete(topicId)
    else current.add(topicId)
    try {
      const { data } = await api.patch(`/documents/papers/${selectedPaper._id}/questions/${question._id}`, { topicIds: [...current] })
      setSelectedPaper(data.paper)
      await load()
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function setPrimaryQuestionTopic(questionId: string, topicId: string) {
    if (!selectedPaper) return
    try {
      const { data } = await api.patch(`/documents/papers/${selectedPaper._id}/questions/${questionId}`, { topicIds: topicId ? [topicId] : [] })
      setSelectedPaper(data.paper)
      await load()
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function addManualQuestion(event: FormEvent) {
    event.preventDefault()
    if (!selectedPaper) return
    setBusy(true); setError('')
    try {
      const { data } = await api.post(`/documents/papers/${selectedPaper._id}/questions`, {
        number: newQNumber || undefined,
        text: newQText,
        marks: Number(newQMarks) || 0,
        type: newQType,
        topicIds: newQTopicId ? [newQTopicId] : [],
      })
      setSelectedPaper(data.paper)
      setNewQNumber(''); setNewQText(''); setNewQMarks(5); setNewQTopicId(''); setShowAddQuestion(false)
      await load()
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function saveEditedQuestion(event: FormEvent) {
    event.preventDefault()
    if (!selectedPaper || !editingQuestion) return
    setBusy(true); setError('')
    try {
      const { data } = await api.patch(`/documents/papers/${selectedPaper._id}/questions/${editingQuestion._id}`, {
        number: editingQuestion.number || '',
        text: editingQuestion.text,
        marks: Number(editingQuestion.marks) || 0,
        type: editingQuestion.type as 'descriptive' | 'short-answer' | 'objective',
      })
      setSelectedPaper(data.paper)
      setEditingQuestion(null)
      await load()
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function removeQuestion(questionId: string) {
    if (!selectedPaper || !window.confirm('Remove this extracted question?')) return
    try {
      const { data } = await api.delete(`/documents/papers/${selectedPaper._id}/questions/${questionId}`)
      setSelectedPaper(data.paper)
      await load()
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function autoMapPaper() {
    if (!selectedPaper) return
    setBusy(true); setError('')
    try {
      const { data } = await api.post(`/documents/papers/${selectedPaper._id}/auto-map`)
      setSelectedPaper(data.paper)
      setMessage(data.suggestedCount ? `Generated ${data.suggestedCount} keyword topic suggestion${data.suggestedCount === 1 ? '' : 's'} in "${selectedPaper.title || selectedPaper.originalName}".` : 'No new keyword matches found for unmapped questions.')
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function markPaperReviewed() {
    if (!selectedPaper) return
    try {
      const { data } = await api.patch(`/documents/papers/${selectedPaper._id}`, { extractionStatus: 'complete' })
      setSelectedPaper(data.paper)
      await load()
    } catch (issue) { setError(errorMessage(issue)) }
  }

  async function openReport() {
    setBusy(true); setError('')
    try {
      const { data } = await api.get(`/syllabi/${id}/report`)
      setReport(data)
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  const completion = topics.length ? Math.round(topics.reduce((total, topic) => total + topic.completion, 0) / topics.length) : 0
  const totalMinutes = topics.reduce((sum, topic) => sum + (topic.estimatedMinutes || 60), 0)
  const remainingMinutes = topics.reduce((sum, topic) => sum + Math.ceil((topic.estimatedMinutes || 60) * (100 - topic.completion) / 100), 0)
  const filteredTopics = topics.filter((topic) => {
    if (statusFilter !== 'all' && topic.status !== statusFilter) return false
    if (priorityFilter !== 'all' && topic.priority !== priorityFilter) return false
    if (topicQuery.trim()) {
      const q = topicQuery.toLowerCase()
      return `${topic.name} ${topic.subject} ${topic.unit || ''}`.toLowerCase().includes(q)
    }
    return true
  })

  if (!syllabus) return <div className="workspace-loading"><span className="eyebrow">SYLLABUS WORKSPACE</span>{error ? <Notice tone="error">{error}</Notice> : <p>Loading your syllabus…</p>}<Link className="subtle-link" to="/app/syllabi"><ArrowLeft size={14} /> Back to syllabi</Link></div>
  return <div className="dashboard-page">
    <Link to="/app/syllabi" className="back-link"><ArrowLeft size={14} /> All syllabi</Link>
    <PageHeader
      eyebrow={`${syllabus.institution || 'PERSONAL WORKSPACE'}${syllabus.examDate ? ` · EXAM ${new Date(syllabus.examDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}`}
      title={syllabus.title}
      description={syllabus.description || `${topics.length} topics · ${papers.length} recent past papers · ${completion}% complete`}
      action={<div className="header-actions-group">
        <a className="button button-secondary" href={`${apiBaseUrl}/syllabi/${id}/report.csv`} download><Download size={14} /> Export CSV</a>
        <Button variant="secondary" onClick={openReport} loading={busy}><Printer size={14} /> Progress report</Button>
        <Button variant="secondary" onClick={openEditSyllabus}><Pencil size={14} /> Edit details</Button>
        <Button variant="secondary" onClick={deleteSyllabus}><Trash2 size={15} /> Delete</Button>
      </div>}
    />
    {error && <Notice tone="error">{error}</Notice>}
    {message && <Notice tone="success">{message}</Notice>}

    <div className="workspace-summary">
      <div><span className="summary-label">AVERAGE SYLLABUS PROGRESS</span><strong>{completion}%</strong></div>
      <div className="wide-progress"><span style={{ width: `${completion}%` }} /></div>
      <small>{topics.filter((topic) => topic.status === 'completed').length} of {topics.length} topics complete · {formatDuration(remainingMinutes)} remaining ({formatDuration(totalMinutes)} total)</small>
    </div>

    <div className="tabs-row" role="tablist">{[
      ['topics', 'Topics & progress', topics.length], ['materials', 'Syllabus materials', documents.length], ['papers', 'Past papers', papers.length],
    ].map(([value, label, count]) => <button key={value} role="tab" aria-selected={tab === value} className={tab === value ? 'tab-active' : ''} onClick={() => setTab(value as typeof tab)}>{label}<span>{count}</span></button>)}</div>

    {tab === 'topics' && <Panel className="workspace-panel">
      <div className="panel-heading">
        <div><div className="eyebrow">THE WORK, AT YOUR PACE</div><h2>Topics to learn</h2></div>
        <div className="header-actions-group">
          {topics.length > 0 && <Button variant="secondary" onClick={autoPrioritize} loading={busy}><Wand2 size={15} /> Auto-categorize</Button>}
          <Button onClick={() => setShowTopic(!showTopic)}><Plus size={15} /> Add topic</Button>
        </div>
      </div>

      {showTopic && <form className="syllabus-form topic-form" onSubmit={addTopic}>
        <label>Topic name<input required minLength={2} maxLength={180} value={topicName} onChange={(event) => setTopicName(event.target.value)} placeholder="e.g. Normalization & BCNF" /></label>
        <label>Subject<input required value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="DBMS" /></label>
        <label>Unit <span className="optional">(optional)</span><input value={unit} onChange={(event) => setUnit(event.target.value)} placeholder="Unit 2" /></label>
        <label>Category<select value={priority} onChange={(event) => setPriority(event.target.value as Topic['priority'])}>{Object.entries(priorityLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        <label>Difficulty<select value={difficulty} onChange={(event) => setDifficulty(event.target.value as Topic['difficulty'])}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
        <label>Estimated study minutes<input type="number" min="5" max="10000" step="5" value={estimatedMinutes} onChange={(event) => setEstimatedMinutes(Number(event.target.value))} required /></label>
        <label>Expected marks / weightage<input type="number" min="0" max="10000" step="0.5" value={marks} onChange={(event) => setMarks(Number(event.target.value))} /></label>
        <Button loading={busy}>Save topic</Button>
      </form>}

      {topics.length > 0 && <div className="topic-filters">
        <input type="search" placeholder="Filter topics by name, subject, or unit…" value={topicQuery} onChange={(event) => setTopicQuery(event.target.value)} aria-label="Filter topics" />
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="in-progress">In progress</option>
          <option value="completed">Completed</option>
        </select>
        <select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value as typeof priorityFilter)} aria-label="Filter by category">
          <option value="all">All categories</option>
          {Object.entries(priorityLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </div>}

      {filteredTopics.length ? <div className="topic-list">{filteredTopics.map((topic) => {
        const completionChoices = [...new Set([0, 25, 50, 75, 100, topic.completion])].sort((a, b) => a - b)
        return <div className="topic-row" key={topic._id}>
          <div className={`topic-status ${topic.status}`}><Check size={14} /></div>
          <div className="topic-main">
            <div className="topic-title-line">
              <strong>{topic.name}</strong>
              <Badge tone={topic.priority}>{priorityLabels[topic.priority]}</Badge>
              {topic.categorizedBy?.name && <Badge tone="blue">Admin: {topic.categorizedBy.name}</Badge>}
            </div>
            <small>{topic.subject}{topic.unit ? ` · ${topic.unit}` : ''} · {topic.difficulty} · {topic.estimatedMinutes} min est · {Math.ceil(topic.estimatedMinutes * (100 - topic.completion) / 100)} min left · {topic.marks} marks · {topic.historicalFrequency || 0} past questions{topic.updatedAt ? ` · Updated ${new Date(topic.updatedAt).toLocaleDateString()}` : ''}</small>
            <div className="topic-inline-progress"><span style={{ width: `${topic.completion}%` }} /></div>
          </div>
          <select aria-label={`Completion for ${topic.name}`} value={topic.completion} onChange={(event) => updateTopic(topic, { completion: Number(event.target.value) })}>
            {completionChoices.map((value) => <option value={value} key={value}>{value}% complete</option>)}
          </select>
          <button className="icon-action" onClick={() => setEditingTopic({ ...topic })} aria-label={`Edit ${topic.name}`}><Pencil size={14} /></button>
          <button className="icon-action danger-action" onClick={() => removeTopic(topic)} aria-label={`Remove ${topic.name}`}><Trash2 size={15} /></button>
        </div>
      })}</div> : topics.length ? <EmptyState title="No matching topics" description="Adjust your search or filters to view other topics in this syllabus." /> : <EmptyState title="A syllabus takes shape one topic at a time." description="Upload a syllabus document for AI-assisted topic extraction, or add your first topic by hand." action={<Button onClick={() => setTab('materials')}><UploadCloud size={15} /> Upload syllabus</Button>} />}
    </Panel>}

    {tab === 'materials' && <div className="materials-grid">
      <Panel>
        <div className="panel-heading"><div><div className="eyebrow">DOCUMENT PROCESSING</div><h2>Add syllabus materials</h2></div><span className="heading-icon"><UploadCloud size={17} /></span></div>
        <p className="panel-copy">PDF, DOCX, and scanned image files. Text extraction is done per file. Syllabus uploads can create suggested topics when an AI provider is configured.</p>
        <form className="form-stack upload-form" onSubmit={uploadMaterials}>
          <label>Document purpose<select value={fileKind} onChange={(event) => setFileKind(event.target.value)}><option value="syllabus">Syllabus outline (suggest topics)</option><option value="learning-material">Learning material (tutor sources)</option></select></label>
          <label className="file-drop">
            <UploadCloud size={22} />
            <strong>{selectedMaterialFiles.length ? `${selectedMaterialFiles.length} file${selectedMaterialFiles.length === 1 ? '' : 's'} selected` : 'Choose files to upload'}</strong>
            <small>{selectedMaterialFiles.length ? selectedMaterialFiles.join(', ') : 'PDF, DOCX, PNG, JPEG, WEBP, TIFF · 15 MB each · up to 10 files'}</small>
            <input ref={materialInputRef} type="file" name="documents" accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.tif,.tiff" multiple required onChange={(event) => setSelectedMaterialFiles(Array.from(event.target.files || []).map((file) => file.name))} />
          </label>
          <Button loading={busy}>Extract selected documents</Button>
        </form>
      </Panel>
      <Panel>
        <div className="panel-heading"><div><div className="eyebrow">YOUR MATERIALS</div><h2>Uploaded documents</h2></div><span className="count-pill">{documents.length}</span></div>
        {documents.length ? <div className="document-list">{documents.map((document) => <div className="document-row" key={document._id || document.id}><span className="document-icon"><FileText size={17} /></span><div><strong>{document.originalName}</strong><small>{document.kind === 'syllabus' ? 'Syllabus' : 'Learning material'} · {new Date(document.createdAt).toLocaleDateString()}</small></div><button className="icon-action danger-action" onClick={() => deleteDocument(document)} aria-label={`Delete ${document.originalName}`}><Trash2 size={15} /></button></div>)}</div> : <EmptyState title="No documents yet" description="Your uploaded files and extracted text will be kept with this syllabus." />}
      </Panel>
    </div>}

    {tab === 'papers' && <div className="materials-grid">
      <Panel>
        <div className="panel-heading"><div><div className="eyebrow">HISTORICAL EVIDENCE</div><h2>Upload a past paper</h2></div><span className="heading-icon"><FileText size={17} /></span></div>
        <p className="panel-copy">Question lines and marks are extracted from selectable PDF text, DOCX, or scanned images. Only the latest five papers are kept per syllabus; older ones are rotated out automatically.</p>
        <form className="form-stack upload-form" onSubmit={uploadPaper}>
          <label>Paper title <span className="optional">(optional)</span><input name="title" maxLength={140} value={paperTitle} onChange={(event) => setPaperTitle(event.target.value)} placeholder="e.g. DBMS End-Sem 2024" /></label>
          <label>Subject<input name="subject" value={paperSubject} required maxLength={120} onChange={(event) => setPaperSubject(event.target.value)} placeholder="DBMS" /></label>
          <label>Exam year <span className="optional">(optional)</span><input type="number" min="1900" max="2200" value={paperYear} onChange={(event) => setPaperYear(event.target.value)} placeholder="2024" name="year" /></label>
          <label className="file-drop">
            <UploadCloud size={22} />
            <strong>{selectedPaperFile || 'Choose a past paper'}</strong>
            <small>PDF, DOCX, PNG, JPEG, WEBP, TIFF · up to 15 MB</small>
            <input ref={paperInputRef} type="file" name="document" accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.tif,.tiff" required onChange={(event) => setSelectedPaperFile(event.target.files?.[0]?.name || '')} />
          </label>
          <Button loading={busy}>Upload and extract questions</Button>
        </form>
      </Panel>
      <Panel>
        <div className="panel-heading"><div><div className="eyebrow">LATEST FIVE PAPERS</div><h2>Question evidence</h2></div><span className="count-pill">{papers.length} / 5</span></div>
        {papers.length ? <div className="paper-list">{papers.map((paper) => <div className="paper-row" key={paper._id}><span className="document-icon"><FileText size={17} /></span><div className="paper-row-body"><strong>{paper.title || paper.originalName}</strong><small>{paper.subject}{paper.year ? ` · ${paper.year}` : ''} · {paper.questions?.length || 0} questions</small></div><Badge tone={paper.extractionStatus === 'complete' ? 'green' : 'amber'}>{paper.extractionStatus === 'complete' ? 'Extracted' : 'Review'}</Badge><button className="icon-action" onClick={() => inspectPaper(paper)} aria-label="View extracted questions"><ArrowUpRight size={15} /></button><button className="icon-action danger-action" onClick={() => deletePaper(paper)} aria-label="Delete past paper"><Trash2 size={15} /></button></div>)}</div> : <EmptyState title="Historical context starts here." description="Add a past paper to see question frequency and evidence-led topic trends." />}
      </Panel>
    </div>}

    {editingSyllabus && <div className="modal-backdrop" onClick={() => setEditingSyllabus(false)}>
      <div className="modal-card" onClick={(event) => event.stopPropagation()}>
        <div className="panel-heading"><div><div className="eyebrow">SYLLABUS SETTINGS</div><h2>Edit syllabus details</h2></div><button className="close-button" onClick={() => setEditingSyllabus(false)} aria-label="Close">×</button></div>
        <form className="form-stack" onSubmit={saveSyllabus}>
          <label>Title<input required minLength={2} maxLength={120} value={editTitle} onChange={(event) => setEditTitle(event.target.value)} /></label>
          <label>Institution <span className="optional">(optional)</span><input maxLength={120} value={editInstitution} onChange={(event) => setEditInstitution(event.target.value)} /></label>
          <label>Exam date <span className="optional">(leave blank to clear)</span><input type="date" value={editExamDate} onChange={(event) => setEditExamDate(event.target.value)} /></label>
          <label>Description <span className="optional">(optional)</span><textarea rows={3} maxLength={1000} value={editDescription} onChange={(event) => setEditDescription(event.target.value)} /></label>
          <div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setEditingSyllabus(false)}>Cancel</Button><Button loading={busy}>Save changes</Button></div>
        </form>
      </div>
    </div>}

    {editingTopic && <div className="modal-backdrop" onClick={() => setEditingTopic(null)}>
      <div className="modal-card" onClick={(event) => event.stopPropagation()}>
        <div className="panel-heading"><div><div className="eyebrow">TOPIC DETAILS</div><h2>Edit topic</h2></div><button className="close-button" onClick={() => setEditingTopic(null)} aria-label="Close">×</button></div>
        <form className="syllabus-form" onSubmit={saveEditedTopic}>
          <label>Topic name<input required minLength={2} maxLength={180} value={editingTopic.name} onChange={(event) => setEditingTopic({ ...editingTopic, name: event.target.value })} /></label>
          <label>Subject<input required maxLength={120} value={editingTopic.subject} onChange={(event) => setEditingTopic({ ...editingTopic, subject: event.target.value })} /></label>
          <label>Unit<input maxLength={120} value={editingTopic.unit || ''} onChange={(event) => setEditingTopic({ ...editingTopic, unit: event.target.value })} /></label>
          <label>Category<select value={editingTopic.priority} onChange={(event) => setEditingTopic({ ...editingTopic, priority: event.target.value as Topic['priority'] })}>{Object.entries(priorityLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
          <label>Difficulty<select value={editingTopic.difficulty} onChange={(event) => setEditingTopic({ ...editingTopic, difficulty: event.target.value as Topic['difficulty'] })}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
          <label>Estimated study minutes<input type="number" min="5" max="10000" step="5" required value={editingTopic.estimatedMinutes} onChange={(event) => setEditingTopic({ ...editingTopic, estimatedMinutes: Number(event.target.value) })} /></label>
          <label>Expected marks<input type="number" min="0" max="10000" step="0.5" value={editingTopic.marks} onChange={(event) => setEditingTopic({ ...editingTopic, marks: Number(event.target.value) })} /></label>
          <label>Progress: {editingTopic.completion}%<input type="range" min="0" max="100" step="5" value={editingTopic.completion} onChange={(event) => setEditingTopic({ ...editingTopic, completion: Number(event.target.value) })} /></label>
          <div className="modal-actions full-span"><Button type="button" variant="secondary" onClick={() => setEditingTopic(null)}>Cancel</Button><Button loading={busy}>Save topic</Button></div>
        </form>
      </div>
    </div>}

    {selectedPaper && <div className="modal-backdrop" onClick={() => setSelectedPaper(null)}>
      <div className="modal-card paper-modal" onClick={(event) => event.stopPropagation()}>
        <div className="panel-heading">
          <div><div className="eyebrow">EXTRACTED QUESTION REVIEW</div><h2>{selectedPaper.title || selectedPaper.originalName}</h2><p>{selectedPaper.subject}{selectedPaper.year ? ` · ${selectedPaper.year}` : ''} · {selectedPaper.questions?.length || 0} questions</p></div>
          <button className="close-button" onClick={() => setSelectedPaper(null)} aria-label="Close">×</button>
        </div>
        <div className="paper-toolbar">
          <Button variant="secondary" onClick={() => setShowAddQuestion((open) => !open)}><Plus size={14} /> Add question manually</Button>
          {selectedPaper.questions?.length > 0 && topics.length > 0 && <Button variant="secondary" onClick={autoMapPaper} loading={busy}><Sparkles size={14} /> Auto-match topics</Button>}
          {selectedPaper.extractionStatus !== 'complete' && <Button variant="secondary" onClick={markPaperReviewed}><CheckCircle2 size={14} /> Mark reviewed</Button>}
        </div>

        {showAddQuestion && <form className="syllabus-form topic-form" onSubmit={addManualQuestion}>
          <label>Question no.<input maxLength={20} value={newQNumber} onChange={(event) => setNewQNumber(event.target.value)} placeholder="e.g. 1a" /></label>
          <label>Marks<input type="number" min="0" max="500" value={newQMarks} onChange={(event) => setNewQMarks(Number(event.target.value))} /></label>
          <label className="full-span">Question text<textarea rows={2} required minLength={5} maxLength={2000} value={newQText} onChange={(event) => setNewQText(event.target.value)} placeholder="Type or paste the exam question…" /></label>
          <label>Type<select value={newQType} onChange={(event) => setNewQType(event.target.value as typeof newQType)}><option value="descriptive">Descriptive</option><option value="short-answer">Short answer</option><option value="objective">Objective</option></select></label>
          <label>Map to topic <span className="optional">(optional)</span><select value={newQTopicId} onChange={(event) => setNewQTopicId(event.target.value)}><option value="">Not mapped yet</option>{topics.map((topic) => <option value={topic._id} key={topic._id}>{topic.subject} · {topic.name}</option>)}</select></label>
          <div className="modal-actions full-span"><Button type="button" variant="secondary" onClick={() => setShowAddQuestion(false)}>Cancel</Button><Button loading={busy}>Add question</Button></div>
        </form>}

        {selectedPaper.questions?.length ? <div className="question-review">{selectedPaper.questions.map((question) => <div className="review-question" key={question._id}>
          {editingQuestion?._id === question._id ? <form className="form-stack full-span" onSubmit={saveEditedQuestion}>
            <div className="syllabus-form">
              <label>Number<input maxLength={20} value={editingQuestion.number || ''} onChange={(event) => setEditingQuestion({ ...editingQuestion, number: event.target.value })} /></label>
              <label>Marks<input type="number" min="0" max="500" value={editingQuestion.marks} onChange={(event) => setEditingQuestion({ ...editingQuestion, marks: Number(event.target.value) })} /></label>
            </div>
            <label>Question text<textarea rows={2} required minLength={5} maxLength={2000} value={editingQuestion.text} onChange={(event) => setEditingQuestion({ ...editingQuestion, text: event.target.value })} /></label>
            <div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setEditingQuestion(null)}>Cancel</Button><Button loading={busy}>Save question</Button></div>
          </form> : <>
            <div>
              <div className="question-head-line"><strong>Q{question.number || ''}</strong><div><button type="button" className="icon-action" onClick={() => setEditingQuestion({ ...question })} aria-label="Edit question"><Pencil size={13} /></button><button type="button" className="icon-action danger-action" onClick={() => removeQuestion(question._id)} aria-label="Delete question"><Trash2 size={13} /></button></div></div>
              <p>{question.text}</p>
              <small>{question.marks || '—'} marks · {question.type}</small>
            </div>
            <div className="question-map-control">
              {question.suggestedTopic && !question.topicIds?.length && <div className="suggested-topic">Suggested: {topics.find((topic) => topic._id === question.suggestedTopic)?.name || 'a syllabus topic'}{question.mappingConfidence !== undefined ? ` · ${question.mappingConfidence}% match` : ''}<button type="button" onClick={() => setPrimaryQuestionTopic(question._id, question.suggestedTopic!)}>Confirm suggestion</button></div>}
              <label>Primary mapped topic<select value={question.topicIds?.[0] || ''} onChange={(event) => setPrimaryQuestionTopic(question._id, event.target.value)}><option value="">Not mapped</option>{topics.map((topic) => <option value={topic._id} key={topic._id}>{topic.subject} · {topic.name}</option>)}</select></label>
              {topics.length > 1 && <details className="multi-topic-box"><summary>Multi-topic tags ({question.topicIds?.length || 0})</summary><div className="topic-chip-list">{topics.map((topic) => {
                const activeTag = question.topicIds?.includes(topic._id)
                return <button type="button" key={topic._id} className={`topic-chip ${activeTag ? 'active' : ''}`} onClick={() => toggleQuestionTopic(question, topic._id)}>{topic.name}</button>
              })}</div></details>}
            </div>
          </>}
        </div>)}</div> : <EmptyState title="No questions recognized" description="The full extracted text is preserved below. Use 'Add question manually' above to add questions and map them to topics." />}
        <details className="extracted-text"><summary>View extracted text</summary><pre>{selectedPaper.extractedText || 'No text available.'}</pre></details>
      </div>
    </div>}

    {report && <div className="modal-backdrop" onClick={() => setReport(null)}>
      <div className="modal-card paper-modal printable-report" onClick={(event) => event.stopPropagation()}>
        <div className="panel-heading no-print">
          <div><div className="eyebrow">INDIVIDUAL PROGRESS REPORT</div><h2>{syllabus.title}</h2><p>{report.student?.name}{report.student?.course ? ` · ${report.student.course}` : ''} · Generated {new Date(report.generatedAt).toLocaleString()}</p></div>
          <div className="header-actions-group">
            <Button variant="secondary" onClick={() => window.print()}><Printer size={14} /> Print / PDF</Button>
            <button className="close-button" onClick={() => setReport(null)} aria-label="Close">×</button>
          </div>
        </div>
        <div className="report-summary-grid">
          <div><small>COVERAGE</small><strong>{report.summary.completionPercent}%</strong></div>
          <div><small>TOPICS DONE</small><strong>{report.summary.completedTopics} / {report.summary.totalTopics}</strong></div>
          <div><small>REMAINING TIME</small><strong>{formatDuration(report.summary.remainingMinutes)}</strong></div>
          <div><small>MOCK AVG</small><strong>{report.summary.averageScore === null ? '—' : `${report.summary.averageScore}%`}</strong></div>
        </div>
        {report.nextTopic && <div className="next-topic-callout"><div className="eyebrow">NEXT BEST TOPIC</div><strong>{report.nextTopic.name}</strong><p>{report.nextTopic.reason} ({formatDuration(report.nextTopic.remainingMinutes)} left)</p></div>}
        <div className="mastery-table">
          <div className="mastery-head"><span>Topic</span><span>Status</span><span>Evidence</span><span>Category</span></div>
          {report.topics.map((t) => <div className="mastery-row" key={t._id}>
            <div><strong>{t.name}</strong><small>{t.subject}{t.unit ? ` · ${t.unit}` : ''}</small></div>
            <span>{t.completion}% ({t.status})</span>
            <span>{t.historicalFrequency || 0} Qs · {formatDuration(t.remainingMinutes)} left</span>
            <Badge tone={t.priority}>{priorityLabels[t.priority]}</Badge>
          </div>)}
        </div>
      </div>
    </div>}
  </div>
}
