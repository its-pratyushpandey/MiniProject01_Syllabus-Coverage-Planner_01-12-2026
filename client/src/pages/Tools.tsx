import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowRight, ArrowUpRight, BookOpen, CalendarDays, CheckCircle2, Clock3, Download, FileQuestion, MessageCircle, Mic, Pencil, PhoneOff, Plus, Printer, Send, Sparkles, TimerReset, Trash2, Zap } from 'lucide-react'
import type Vapi from '@vapi-ai/web'
import { api, apiBaseUrl, errorMessage, priorityLabels, type Syllabus, type Topic } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { WorkspaceContext } from '../components/AppLayout'
import { Badge, Button, EmptyState, Notice, PageHeader, Panel } from '../components/UI'

type Tool = 'tutor' | 'planner' | 'exams' | 'analytics' | 'rescue' | 'viva'

function formatDuration(minutes: number) {
  if (!minutes) return '0 min'
  if (minutes < 60) return `${minutes} min`
  const hrs = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins ? `${hrs}h ${mins}m` : `${hrs}h`
}

export function ToolPage({ tool }: { tool: Tool }) {
  const { syllabi, selected, chooseSyllabus } = useOutletContext<WorkspaceContext>()
  const syllabus = syllabi.find((item) => item._id === selected) || syllabi[0]
  if (!syllabi.length || !syllabus) {
    return <div className="dashboard-page"><PageHeader eyebrow="YOUR STUDY TOOLS" title="Start with a syllabus." description="Create a subject workspace first. Your tutor, plan, and insights use your own topics and study history." /><Panel><EmptyState title="Nothing to analyze yet" description="Once you add a syllabus, these tools will work with your learning materials and results." action={<Link className="button button-primary" to="/app/syllabi">Go to My syllabi <ArrowRight size={15} /></Link>} /></Panel></div>
  }
  const page = tool === 'tutor'
    ? <Tutor key={syllabus._id} syllabus={syllabus} />
    : tool === 'planner'
      ? <Planner key={syllabus._id} syllabus={syllabus} />
      : tool === 'exams'
        ? <Exams key={syllabus._id} syllabus={syllabus} />
        : tool === 'analytics'
          ? <Analytics key={syllabus._id} syllabus={syllabus} />
          : tool === 'rescue'
            ? <Rescue key={syllabus._id} syllabus={syllabus} />
            : <Viva key={syllabus._id} syllabus={syllabus} />
  return <div>
    <div className="tool-syllabus-picker">
      <span>WORKING WITH</span>
      <select value={syllabus._id} onChange={(event) => chooseSyllabus(event.target.value)} aria-label="Working syllabus">
        {syllabi.map((item) => <option value={item._id} key={item._id}>{item.title}</option>)}
      </select>
    </div>
    {page}
  </div>
}

function Tutor({ syllabus }: { syllabus: Syllabus }) {
  const [messages, setMessages] = useState<Array<{ _id?: string; id?: string; role: 'user' | 'assistant'; content: string; sources?: string[] }>>([])
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    api.get(`/ai/tutor/${syllabus._id}`)
      .then(({ data }) => { if (active) setMessages(data.messages) })
      .catch((issue) => { if (active) setError(errorMessage(issue)) })
    return () => { active = false }
  }, [syllabus._id])
  async function send(event: FormEvent) {
    event.preventDefault()
    if (!value.trim()) return
    const prompt = value.trim(); setValue(''); setError('')
    setMessages((items) => [...items, { role: 'user', content: prompt }]); setBusy(true)
    try {
      const { data } = await api.post('/ai/tutor', { syllabusId: syllabus._id, message: prompt })
      setMessages((items) => [...items, data.message])
    } catch (issue) {
      setError(errorMessage(issue))
      setValue(prompt)
      setMessages((items) => items.slice(0, -1))
    } finally { setBusy(false) }
  }
  async function clearChat() {
    if (!window.confirm('Clear tutor conversation history for this syllabus?')) return
    try {
      await api.delete(`/ai/tutor/${syllabus._id}`)
      setMessages([]); setError('')
    } catch (issue) { setError(errorMessage(issue)) }
  }
  return <div className="dashboard-page">
    <PageHeader
      eyebrow="YOUR MATERIALS, IN CONTEXT"
      title="Ask your study tutor."
      description="Ask about your topics and uploaded learning materials. Source references appear when relevant text is found."
      action={messages.length > 0 ? <Button variant="secondary" onClick={clearChat}><Trash2 size={14} /> Clear chat</Button> : undefined}
    />
    <section className="panel chat-panel">
      <div className="chat-heading"><span className="tutor-avatar"><Sparkles size={17} /></span><div><strong>Study tutor</strong><small>Grounded in {syllabus.title}</small></div><Badge tone="green">PRIVATE SESSION</Badge></div>
      <div className="chat-messages">
        {messages.length ? messages.map((message, index) => <div className={`chat-message ${message.role}`} key={message._id || message.id || index}><div className="message-avatar">{message.role === 'assistant' ? <Sparkles size={15} /> : 'Y'}</div><div className="message-content"><div className="message-bubble">{message.content}</div>{message.sources?.length ? <div className="source-chips"><BookOpen size={12} /> Source: {message.sources.join(', ')}</div> : null}</div></div>) : <div className="chat-empty"><span><MessageCircle size={20} /></span><strong>What would you like to understand?</strong><p>Ask a follow-up, request a simpler explanation with examples, or explore a topic from your material.</p><div className="suggestion-chips">{['Explain a difficult concept with an example', 'Make quick revision notes', 'Compare two high-priority topics'].map((hint) => <button key={hint} onClick={() => setValue(hint)}>{hint}</button>)}</div></div>}
        {busy && <div className="chat-message assistant"><div className="message-avatar"><Sparkles size={15} /></div><div className="typing-indicator"><i /><i /><i /></div></div>}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <form className="chat-composer" onSubmit={send}><input value={value} onChange={(event) => setValue(event.target.value)} placeholder="Ask a question about your studies…" aria-label="Ask the tutor" maxLength={3000} /><Button loading={busy} aria-label="Send message"><Send size={16} /><span>Send</span></Button></form>
      <div className="chat-privacy">Tutor responses require a configured Groq or Gemini API key. They are study aids, not official answers.</div>
    </section>
  </div>
}

type VivaQuestionView = {
  id: string
  topicId: string
  topic?: { id: string; name: string; subject: string } | null
  prompt: string
  marks: number
  response: string
  awardedMarks: number
  feedback: string
  answeredAt?: string
}
type VivaAttemptView = {
  id: string
  score: number
  maxScore: number
  completedAt?: string
  createdAt?: string
  questions: VivaQuestionView[]
}
type VivaHistoryItem = {
  id: string
  score: number
  maxScore: number
  completedAt?: string
  createdAt: string
  questionCount: number
  answeredCount: number
}

type VapiClientConstructor = new (apiToken: string) => InstanceType<typeof Vapi>

function isVapiClientConstructor(value: unknown): value is VapiClientConstructor {
  return typeof value === 'function'
}

function resolveVapiClientConstructor(value: unknown): VapiClientConstructor | null {
  if (isVapiClientConstructor(value)) return value
  if (value && typeof value === 'object' && 'default' in value && isVapiClientConstructor(value.default)) {
    return value.default
  }
  return null
}

function Viva({ syllabus }: { syllabus: Syllabus }) {
  const [attempt, setAttempt] = useState<VivaAttemptView | null>(null)
  const [nextQuestion, setNextQuestion] = useState<VivaQuestionView | null>(null)
  const [history, setHistory] = useState<VivaHistoryItem[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [voiceState, setVoiceState] = useState<'idle' | 'connecting' | 'listening' | 'finishing'>('idle')
  const [vapiReady, setVapiReady] = useState(false)
  const [spokenAnswer, setSpokenAnswer] = useState('')
  const vapiRef = useRef<Vapi | null>(null)
  const answerPartsRef = useRef<string[]>([])
  const partialAnswerRef = useRef('')
  const callActiveRef = useRef(false)
  const finishRequestedRef = useRef(false)
  const suppressEndRef = useRef(false)
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const evaluateSpokenAnswerRef = useRef<(answer: string) => void>(() => {})
  const vapiKey = import.meta.env.VITE_VAPI_PUBLIC_KEY
  const vapiAssistantId = import.meta.env.VITE_VAPI_ASSISTANT_ID
  const voiceConfigured = Boolean(vapiKey && vapiAssistantId)

  function currentTranscript() {
    return [...answerPartsRef.current, partialAnswerRef.current].filter(Boolean).join(' ').trim()
  }

  function finalizeVoiceAnswer() {
    if (!finishRequestedRef.current) return
    finishRequestedRef.current = false
    setVoiceState('idle')
    const transcript = currentTranscript()
    if (!transcript) {
      setError('No spoken answer was transcribed. Check your microphone and try answering again.')
      return
    }
    setSpokenAnswer(transcript)
    if (transcript.length > 4000) {
      setError('Your spoken answer is over the 4,000-character limit. Start a new recording and keep it more concise.')
      return
    }
    evaluateSpokenAnswerRef.current(transcript)
  }

  function scheduleVoiceAnswerEvaluation() {
    if (finishTimerRef.current) clearTimeout(finishTimerRef.current)
    finishTimerRef.current = setTimeout(finalizeVoiceAnswer, 350)
  }

  useEffect(() => {
    let active = true
    api.get<{ attempts: VivaHistoryItem[] }>(`/ai/vivas/${syllabus._id}`)
      .then(({ data }) => { if (active) setHistory(data.attempts) })
      .catch((issue) => { if (active) setError(errorMessage(issue)) })
    return () => { active = false }
  }, [syllabus._id])

  useEffect(() => {
    if (!vapiKey || !vapiAssistantId) return
    let disposed = false
    let cleanupCall: (() => void) | null = null
    async function initializeVapi() {
      try {
        const sdk = await import('@vapi-ai/web')
        if (disposed) return
        const VapiConstructor = resolveVapiClientConstructor(sdk.default)
        if (!VapiConstructor) throw new Error('The Vapi SDK export did not resolve to a constructor.')
        const vapi = new VapiConstructor(vapiKey)
        vapiRef.current = vapi

        const onCallStart = () => {
          callActiveRef.current = true
          setVoiceState('listening')
        }
        const onCallEnd = () => {
          const hadActiveCall = callActiveRef.current
          callActiveRef.current = false
          setVoiceState('idle')
          if (suppressEndRef.current) {
            suppressEndRef.current = false
            return
          }
          if (finishRequestedRef.current) {
            scheduleVoiceAnswerEvaluation()
          } else if (hadActiveCall && currentTranscript()) {
            finishRequestedRef.current = true
            scheduleVoiceAnswerEvaluation()
          } else if (hadActiveCall) {
            setError('The voice session ended before an answer was transcribed. Please try again.')
          }
        }
        const onMessage = (message: unknown) => {
          if (!message || typeof message !== 'object') return
          const event = message as { type?: string; role?: string; transcriptType?: string; transcript?: string }
          if (event.type !== 'transcript' || event.role !== 'user' || !event.transcript?.trim()) return
          if (event.transcriptType === 'final') {
            answerPartsRef.current.push(event.transcript.trim())
            partialAnswerRef.current = ''
          } else if (event.transcriptType === 'partial') {
            partialAnswerRef.current = event.transcript.trim()
          }
          setSpokenAnswer(currentTranscript())
        }
        const onError = (issue: unknown) => {
          setError(issue instanceof Error ? issue.message : 'The Vapi voice connection failed. Please try again.')
          if (!callActiveRef.current) {
            setVoiceState('idle')
            return
          }
          finishRequestedRef.current = true
          setVoiceState('finishing')
          void vapi.stop()
            .then(scheduleVoiceAnswerEvaluation)
            .catch((stopIssue: unknown) => {
              finishRequestedRef.current = false
              setVoiceState(callActiveRef.current ? 'listening' : 'idle')
              setError(stopIssue instanceof Error ? stopIssue.message : 'Could not stop the failed Vapi voice session.')
            })
        }
        vapi.on('call-start', onCallStart)
        vapi.on('call-end', onCallEnd)
        vapi.on('message', onMessage)
        vapi.on('error', onError)
        cleanupCall = () => {
          vapi.removeListener('call-start', onCallStart)
          vapi.removeListener('call-end', onCallEnd)
          vapi.removeListener('message', onMessage)
          vapi.removeListener('error', onError)
          suppressEndRef.current = true
          vapiRef.current = null
          void vapi.stop().catch((issue: unknown) => console.error('Could not stop the Vapi session during cleanup.', issue))
        }
        setVapiReady(true)
      } catch (issue) {
        if (!disposed) {
          setVapiReady(false)
          setError(issue instanceof Error ? issue.message : 'The Vapi SDK could not be initialized.')
        }
      }
    }
    void initializeVapi()
    return () => {
      disposed = true
      setVapiReady(false)
      if (finishTimerRef.current) clearTimeout(finishTimerRef.current)
      cleanupCall?.()
    }
  }, [voiceConfigured, vapiAssistantId, vapiKey])

  async function startViva() {
    if (!voiceConfigured) {
      setError('Voice viva is not configured. Add the Vapi public key and assistant ID to client/.env, then restart the client.')
      return
    }
    if (!vapiReady) {
      setError('The Vapi voice client is not ready yet. Refresh the page and try again.')
      return
    }
    setBusy(true); setError(''); setNotice('')
    try {
      const { data } = await api.post<{ attempt: VivaAttemptView; nextQuestion: VivaQuestionView }>('/ai/viva', { syllabusId: syllabus._id, count: 5 })
      setAttempt(data.attempt)
      setNextQuestion(data.nextQuestion)
      setSpokenAnswer('')
      const { data: historyData } = await api.get<{ attempts: VivaHistoryItem[] }>(`/ai/vivas/${syllabus._id}`)
      setHistory(historyData.attempts)
    } catch (issue) {
      setError(errorMessage(issue))
    } finally {
      setBusy(false)
    }
  }

  async function openAttempt(id: string) {
    setBusy(true); setError(''); setNotice('')
    try {
      const { data } = await api.get<{ attempt: VivaAttemptView; nextQuestion: VivaQuestionView | null }>(`/ai/viva/${id}`)
      setAttempt(data.attempt)
      setNextQuestion(data.nextQuestion)
      setSpokenAnswer('')
    } catch (issue) {
      setError(errorMessage(issue))
    } finally {
      setBusy(false)
    }
  }

  const submitAnswer = useCallback(async (answer: string) => {
    if (!attempt || !answer.trim()) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { data } = await api.post<{
        attempt: VivaAttemptView
        nextQuestion: VivaQuestionView | null
      }>(`/ai/viva/${attempt.id}/answer`, { answer: answer.trim() })
      setAttempt(data.attempt)
      setNextQuestion(data.nextQuestion)
      setSpokenAnswer('')
      answerPartsRef.current = []
      partialAnswerRef.current = ''
      setNotice(data.nextQuestion ? 'Answer evaluated. Continue when you’re ready.' : 'Virtual viva complete. Your result has been saved.')
      const { data: historyData } = await api.get<{ attempts: VivaHistoryItem[] }>(`/ai/vivas/${syllabus._id}`)
      setHistory(historyData.attempts)
    } catch (issue) {
      setError(errorMessage(issue))
    } finally {
      setBusy(false)
    }
  }, [attempt, syllabus._id])

  useEffect(() => {
    evaluateSpokenAnswerRef.current = (answer) => { void submitAnswer(answer) }
  }, [submitAnswer])

  async function startVoiceAnswer(question: VivaQuestionView) {
    if (!vapiRef.current || !vapiAssistantId) {
      setError('The Vapi voice client is not ready. Refresh the page and try again.')
      return
    }
    setError(''); setNotice(''); setSpokenAnswer('')
    answerPartsRef.current = []
    partialAnswerRef.current = ''
    finishRequestedRef.current = false
    suppressEndRef.current = false
    setVoiceState('connecting')
    try {
      const call = await vapiRef.current.start(vapiAssistantId, {
        firstMessage: question.prompt,
        firstMessageInterruptionsEnabled: false,
        variableValues: {
          question: question.prompt,
          topic: question.topic?.name || 'your syllabus',
          subject: question.topic?.subject || syllabus.title,
        },
      })
      if (!call) throw new Error('Vapi could not start the voice session. Check the assistant ID and Vapi settings.')
    } catch (issue) {
      setVoiceState(callActiveRef.current ? 'listening' : 'idle')
      setError(issue instanceof Error ? issue.message : 'Could not start the Vapi voice session.')
    }
  }

  async function finishVoiceAnswer() {
    if (!vapiRef.current || voiceState !== 'listening') return
    const transcript = currentTranscript()
    if (!transcript) {
      setError('I haven’t heard an answer yet. Speak your answer before finishing.')
      return
    }
    if (transcript.length > 4000) {
      setError('Your spoken answer is over the 4,000-character limit. Please cancel and record a shorter answer.')
      return
    }
    setError('')
    finishRequestedRef.current = true
    setVoiceState('finishing')
    try {
      await vapiRef.current.stop()
      scheduleVoiceAnswerEvaluation()
    } catch (issue) {
      finishRequestedRef.current = false
      setVoiceState(callActiveRef.current ? 'listening' : 'idle')
      setError(issue instanceof Error ? issue.message : 'Could not finish the voice session.')
    }
  }

  async function cancelVoiceAnswer() {
    if (!vapiRef.current) return
    finishRequestedRef.current = false
    suppressEndRef.current = true
    setVoiceState('idle')
    setSpokenAnswer('')
    answerPartsRef.current = []
    partialAnswerRef.current = ''
    try {
      await vapiRef.current.stop()
    } catch (issue) {
      suppressEndRef.current = false
      setVoiceState(callActiveRef.current ? 'listening' : 'idle')
      setError(issue instanceof Error ? issue.message : 'Could not stop the voice session.')
    }
  }

  return <div className="dashboard-page">
    <PageHeader
      eyebrow="PRACTICE OUT LOUD"
      title="AI Virtual Viva"
      description={`Practice a real spoken viva: your AI interviewer asks questions aloud, listens to your answer, then evaluates it against your ${syllabus.title} topics.`}
      action={<Button loading={busy} disabled={!vapiReady || voiceState !== 'idle'} onClick={startViva}><Mic size={15} /> Start a new viva</Button>}
    />
    {!voiceConfigured && <Notice tone="info">To enable spoken interviews, set <code>VITE_VAPI_PUBLIC_KEY</code> and <code>VITE_VAPI_ASSISTANT_ID</code> in <code>client/.env</code>, configure a Vapi assistant, and restart the client.</Notice>}
    {voiceConfigured && !vapiReady && <Notice tone="info">The Vapi voice client is not ready. Refresh the page; if this persists, check the browser console and Vapi configuration.</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success">{notice}</Notice>}
    {attempt && <Panel>
      <div className="panel-heading">
        <div><div className="eyebrow">PRIVATE PRACTICE SESSION</div><h2>{attempt.completedAt ? 'Viva results' : `Question ${attempt.questions.filter((question) => question.answeredAt).length + 1} of ${attempt.questions.length}`}</h2></div>
        <Badge tone={attempt.completedAt ? 'green' : 'blue'}>{attempt.score} / {attempt.maxScore} marks</Badge>
      </div>
      {attempt.questions.map((question, index) => <div className="review-question" key={question.id}>
        <div className="panel-heading">
          <div><span className="eyebrow">QUESTION {index + 1}{question.topic?.name ? ` · ${question.topic.subject}` : ''}</span><p>{question.prompt}</p></div>
          <Badge tone="medium">{question.marks} marks</Badge>
        </div>
        {question.response && <div className="notice notice-info">
          <strong>Your answer · {question.awardedMarks}/{question.marks}</strong>
          <p>{question.response}</p>
          <span>{question.feedback}</span>
        </div>}
      </div>)}
      {nextQuestion && <section className="viva-voice" aria-live="polite">
        <div className="viva-voice-status">
          <span className={`viva-voice-indicator ${voiceState}`}><Mic size={18} /></span>
          <div><strong>{voiceState === 'connecting' ? 'Connecting to your interviewer…' : voiceState === 'listening' ? 'Your interviewer is listening' : voiceState === 'finishing' ? 'Evaluating your spoken answer…' : 'Ready when you are'}</strong>
            <p>{voiceState === 'listening' ? 'Speak naturally, then finish your answer when you’re done.' : 'Start the voice session to hear the question and answer aloud.'}</p>
          </div>
        </div>
        {spokenAnswer && <div className="viva-transcript"><strong>Your answer, transcribed</strong><p>{spokenAnswer}</p></div>}
        <div className="viva-voice-actions">
          {voiceState === 'idle' && <Button disabled={!vapiReady || busy} onClick={() => startVoiceAnswer(nextQuestion)}><Mic size={15} /> Hear question &amp; answer</Button>}
          {voiceState === 'idle' && error && spokenAnswer && spokenAnswer.length <= 4000 && <Button variant="secondary" loading={busy} onClick={() => submitAnswer(spokenAnswer)}>Retry evaluation</Button>}
          {voiceState === 'listening' && <>
            <Button loading={busy} disabled={!spokenAnswer.trim()} onClick={finishVoiceAnswer}><CheckCircle2 size={15} /> Finish answer &amp; evaluate</Button>
            <Button variant="secondary" onClick={cancelVoiceAnswer}><PhoneOff size={15} /> Cancel</Button>
          </>}
          {voiceState === 'connecting' && <Button variant="secondary" onClick={cancelVoiceAnswer}><PhoneOff size={15} /> Cancel connection</Button>}
          {(voiceState === 'finishing' || busy) && <span className="viva-processing">Your answer is being evaluated by AI…</span>}
        </div>
        <p className="viva-privacy-note">Vapi processes microphone audio to create a transcript. The transcript is submitted to your account’s AI evaluator; grading keys stay private.</p>
      </section>}
      {attempt.completedAt && <p className="panel-copy">Your viva result is saved to this account and is only visible to you.</p>}
    </Panel>}
    <Panel>
      <div className="panel-heading"><div><div className="eyebrow">YOUR RESULTS</div><h2>Viva history</h2></div><Badge tone="blue">{history.length} sessions</Badge></div>
      {history.length ? <div className="focus-list">{history.map((item) => <button className="focus-row" key={item.id} disabled={voiceState !== 'idle' || busy} onClick={() => openAttempt(item.id)}>
        <span className="focus-marker" />
        <div><strong>{item.completedAt ? `${item.score}/${item.maxScore} marks` : 'In progress'}</strong><small>{new Date(item.createdAt).toLocaleString()} · {item.answeredCount}/{item.questionCount} answered</small></div>
        <ArrowUpRight size={15} />
      </button>)}</div> : <EmptyState title="No viva sessions yet" description="Start a practice session to get topic-grounded oral questions and personalized feedback." />}
    </Panel>
  </div>
}

type Task = { _id?: string; title: string; date: string; durationMinutes: number; kind: 'study' | 'revision' | 'practice' | 'break'; completed: boolean; topic?: { name?: string; subject?: string } | string }
type Plan = { _id: string; title?: string; tasks: Task[] }
type StudyEstimate = {
  totalEstimatedMinutes: number
  completedMinutes: number
  remainingMinutes: number
  estimatedDaysNeeded: number
  daysUntilExam: number | null
  feasibleBeforeExam: boolean | null
  nextTopic: { id: string; name: string; subject: string; priority: Topic['priority']; completion: number; remainingMinutes: number; reason: string } | null
  recommendedQueue: Array<{ id: string; name: string; subject: string; priority: Topic['priority']; completion: number; remainingMinutes: number; historicalFrequency: number }>
}

function Planner({ syllabus }: { syllabus: Syllabus }) {
  const { user } = useAuth()
  const [plan, setPlan] = useState<Plan | null>(null)
  const [topics, setTopics] = useState<Topic[]>([])
  const [estimate, setEstimate] = useState<StudyEstimate | null>(null)
  const [hours, setHours] = useState(user?.dailyStudyHours || 3)
  const [busyMode, setBusyMode] = useState<'' | 'ai' | 'rules' | 'task'>('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showAddTask, setShowAddTask] = useState(false)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskTopicId, setNewTaskTopicId] = useState('')
  const [newTaskDate, setNewTaskDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [newTaskMinutes, setNewTaskMinutes] = useState(45)
  const [newTaskKind, setNewTaskKind] = useState<'study' | 'revision' | 'practice' | 'break'>('study')
  const [editingTask, setEditingTask] = useState<Task | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      api.get(`/ai/study-plan/${syllabus._id}`),
      api.get(`/syllabi/${syllabus._id}/study-estimate?availableHours=${hours}`),
      api.get(`/syllabi/${syllabus._id}`),
    ])
      .then(([planRes, estimateRes, sylRes]) => {
        if (!active) return
        setPlan(planRes.data.plan)
        setEstimate(estimateRes.data)
        setTopics(sylRes.data.topics || [])
      })
      .catch((issue) => { if (active) setError(errorMessage(issue)) })
    return () => { active = false }
  }, [syllabus._id, hours])

  async function generateAI() {
    setBusyMode('ai'); setError(''); setNotice('')
    try {
      const { data } = await api.post('/ai/study-plan', { syllabusId: syllabus._id, availableHours: hours })
      setPlan(data.plan)
      setNotice(data.notice || 'Adaptive AI study plan generated.')
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusyMode('') }
  }

  async function generateRuleBased() {
    setBusyMode('rules'); setError(''); setNotice('')
    try {
      const { data } = await api.post(`/syllabi/${syllabus._id}/study-plan/deterministic`, { availableHours: hours })
      setPlan(data.plan)
      setNotice(data.notice || 'Rule-based priority schedule built from topic priorities, past-paper evidence, and estimated minutes.')
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusyMode('') }
  }

  async function addCustomTask(event: FormEvent) {
    event.preventDefault()
    setBusyMode('task'); setError(''); setNotice('')
    try {
      const { data } = await api.post(`/ai/study-plan/${syllabus._id}/tasks`, {
        title: newTaskTitle,
        topicId: newTaskKind === 'break' ? '' : newTaskTopicId,
        date: newTaskDate,
        durationMinutes: Number(newTaskMinutes) || 30,
        kind: newTaskKind,
      })
      setPlan(data.plan)
      setNewTaskTitle(''); setNewTaskTopicId(''); setShowAddTask(false)
      setNotice('Study task added to schedule.')
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusyMode('') }
  }

  async function update(task: Task, changes: { completed?: boolean; date?: string; title?: string; durationMinutes?: number; kind?: Task['kind'] }) {
    if (!plan || !task._id) return
    try { const { data } = await api.patch(`/ai/study-plan/${plan._id}/tasks/${task._id}`, changes); setPlan(data.plan) } catch (issue) { setError(errorMessage(issue)) }
  }

  async function saveTaskEdit(event: FormEvent) {
    event.preventDefault()
    if (!editingTask) return
    await update(editingTask, {
      title: editingTask.title,
      durationMinutes: Number(editingTask.durationMinutes) || 30,
      kind: editingTask.kind,
    })
    setEditingTask(null)
  }

  async function deleteTask(task: Task) {
    if (!plan || !task._id || !window.confirm(`Delete "${task.title}"?`)) return
    try {
      const { data } = await api.delete(`/ai/study-plan/${plan._id}/tasks/${task._id}`)
      setPlan(data.plan)
    } catch (issue) { setError(errorMessage(issue)) }
  }

  const sorted = [...(plan?.tasks || [])].sort((a, b) => a.date.localeCompare(b.date))
  const done = sorted.filter((task) => task.completed).length
  const overdue = sorted.filter((task) => !task.completed && new Date(task.date) < new Date()).length

  return <div className="dashboard-page">
    <PageHeader
      eyebrow="A PLAN THAT MOVES WITH YOU"
      title="Make space for progress."
      description="Estimate remaining study time and schedule tasks around topic priority, past-paper weight, and your exam date."
      action={<div className="header-actions-group">
        <Button variant="secondary" onClick={() => setShowAddTask((open) => !open)}><Plus size={15} /> Add task</Button>
        <Button variant="secondary" onClick={generateRuleBased} loading={busyMode === 'rules'} disabled={busyMode === 'ai'}><CalendarDays size={15} /> Rule-based plan</Button>
        <Button onClick={generateAI} loading={busyMode === 'ai'} disabled={busyMode === 'rules'}><Sparkles size={15} /> {plan ? 'Rebuild with AI' : 'Generate AI plan'}</Button>
      </div>}
    />
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success">{notice}</Notice>}

    {showAddTask && <Panel>
      <div className="panel-heading"><div><div className="eyebrow">CUSTOM SESSION</div><h2>Add study task</h2></div><button className="close-button" onClick={() => setShowAddTask(false)} aria-label="Close">×</button></div>
      <form className="syllabus-form" onSubmit={addCustomTask}>
        <label>Task title<input required minLength={2} maxLength={180} value={newTaskTitle} onChange={(event) => setNewTaskTitle(event.target.value)} placeholder="e.g. Solve 2024 Normalization questions" /></label>
        <label>Kind<select value={newTaskKind} onChange={(event) => setNewTaskKind(event.target.value as typeof newTaskKind)}><option value="study">Study</option><option value="revision">Revision</option><option value="practice">Practice</option><option value="break">Break</option></select></label>
        {newTaskKind !== 'break' && <label>Linked topic <span className="optional">(optional)</span><select value={newTaskTopicId} onChange={(event) => setNewTaskTopicId(event.target.value)}><option value="">No specific topic</option>{topics.map((t) => <option key={t._id} value={t._id}>{t.subject} · {t.name}</option>)}</select></label>}
        <label>Date<input type="date" required value={newTaskDate} onChange={(event) => setNewTaskDate(event.target.value)} /></label>
        <label>Duration (minutes)<input type="number" min="5" max="600" step="5" required value={newTaskMinutes} onChange={(event) => setNewTaskMinutes(Number(event.target.value))} /></label>
        <div className="modal-actions full-span"><Button type="button" variant="secondary" onClick={() => setShowAddTask(false)}>Cancel</Button><Button loading={busyMode === 'task'}>Save task</Button></div>
      </form>
    </Panel>}

    <Panel className="planner-controls">
      <div><strong>Available study time</strong><small>Used for time estimation and daily schedule capacity</small></div>
      <label className="hours-input"><input type="number" min="0.5" max="16" step="0.5" value={hours} onChange={(event) => setHours(Number(event.target.value) || 0.5)} /><span>hours / day</span></label>
      {syllabus.examDate && <span className="deadline-chip"><Clock3 size={14} /> Exam {new Date(syllabus.examDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
    </Panel>

    {estimate && <div className="planner-estimate-grid">
      <Panel>
        <div className="eyebrow">TIME ESTIMATION</div>
        <h3 className="estimate-headline">{formatDuration(estimate.remainingMinutes)} remaining</h3>
        <p className="panel-copy-tight">
          {estimate.estimatedDaysNeeded} study day{estimate.estimatedDaysNeeded === 1 ? '' : 's'} at {hours}h/day ({formatDuration(estimate.completedMinutes)} of {formatDuration(estimate.totalEstimatedMinutes)} done).
          {estimate.daysUntilExam !== null && ` Exam is in ${estimate.daysUntilExam} day${estimate.daysUntilExam === 1 ? '' : 's'}${estimate.feasibleBeforeExam === false ? ' — consider increasing daily hours or prioritizing High/Scoring topics.' : ' — on track.'}`}
        </p>
      </Panel>
      {estimate.nextTopic && <Panel>
        <div className="eyebrow">NEXT RECOMMENDED TOPIC</div>
        <h3 className="estimate-headline">{estimate.nextTopic.name}</h3>
        <p className="panel-copy-tight">{estimate.nextTopic.reason} ({formatDuration(estimate.nextTopic.remainingMinutes)} left)</p>
      </Panel>}
    </div>}

    {!plan?.tasks.length ? <Panel><EmptyState title="Your plan starts with the topics you add." description="Use 'Rule-based plan' anytime without an AI key, add tasks manually, or 'Generate AI plan' when Groq or Gemini is configured. Completed sessions are preserved." action={<div className="header-actions-group"><Button variant="secondary" onClick={generateRuleBased} loading={busyMode === 'rules'}>Build rule-based plan</Button><Button onClick={generateAI} loading={busyMode === 'ai'}><Sparkles size={15} /> Create AI plan</Button></div>} /></Panel> : <>
      {overdue > 0 && <Notice tone="info">{overdue} session{overdue === 1 ? '' : 's'} are past due. Rebuild the plan to redistribute missed work while keeping completed sessions.</Notice>}
      <div className="plan-progress"><span>{plan.title || 'Study schedule'} · {done} of {sorted.length} planned sessions complete</span><div className="mini-bar"><i style={{ width: `${done / sorted.length * 100}%` }} /></div></div>
      <div className="task-schedule">{sorted.map((task, index) => <div className={`schedule-task ${task.completed ? 'is-complete' : ''}`} key={task._id || `${task.title}-${index}`}>
        <div className="schedule-date"><strong>{new Date(task.date).toLocaleDateString(undefined, { weekday: 'short' })}</strong><span>{new Date(task.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span></div>
        <button className={`task-checkbox ${task.completed ? 'checked' : ''}`} onClick={() => update(task, { completed: !task.completed })} aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}><CheckCircle2 size={17} /></button>
        <div className="schedule-copy">
          {editingTask && editingTask._id === task._id ? <form className="inline-task-edit" onSubmit={saveTaskEdit}>
            <input required minLength={2} maxLength={180} value={editingTask.title} onChange={(e) => setEditingTask((prev) => prev ? { ...prev, title: e.target.value } : prev)} />
            <input type="number" min="5" max="600" value={editingTask.durationMinutes} onChange={(e) => setEditingTask((prev) => prev ? { ...prev, durationMinutes: Number(e.target.value) } : prev)} />
            <select value={editingTask.kind} onChange={(e) => setEditingTask((prev) => prev ? { ...prev, kind: e.target.value as Task['kind'] } : prev)}><option value="study">study</option><option value="revision">revision</option><option value="practice">practice</option><option value="break">break</option></select>
            <Button type="submit">Save</Button>
            <Button type="button" variant="secondary" onClick={() => setEditingTask(null)}>Cancel</Button>
          </form> : <>
            <div><strong>{task.title}</strong><Badge tone={task.kind === 'revision' ? 'blue' : task.kind === 'practice' ? 'amber' : 'neutral'}>{task.kind}</Badge></div>
            <small>{typeof task.topic === 'object' ? `${task.topic.subject || ''}${task.topic.name ? ` · ${task.topic.name}` : ''}` : ''} · {task.durationMinutes} min</small>
          </>}
        </div>
        <div className="task-row-controls">
          <input type="date" aria-label={`Reschedule ${task.title}`} value={task.date.slice(0, 10)} onChange={(event) => event.target.value && update(task, { date: new Date(`${event.target.value}T12:00:00.000Z`).toISOString() })} />
          {task._id && <>
            <button type="button" className="icon-action" onClick={() => setEditingTask({ ...task })} aria-label={`Edit ${task.title}`}><Pencil size={13} /></button>
            <button type="button" className="icon-action danger-action" onClick={() => deleteTask(task)} aria-label={`Delete ${task.title}`}><Trash2 size={13} /></button>
          </>}
        </div>
      </div>)}</div>
    </>}
  </div>
}

type QuizQuestion = { id: string; topicId: string; type: string; difficulty: string; prompt: string; choices: string[]; marks: number }
type QuizResult = { id?: string; score: number; maxScore: number; percentage: number; review: Array<{ question: string; yourAnswer: string; correctAnswer: string; earned: number; marks: number; feedback?: string; explanation?: string }> }
type PastAttempt = { id: string; score: number; maxScore: number; percentage: number; questionCount: number; submittedAt: string }

function Exams({ syllabus }: { syllabus: Syllabus }) {
  const [count, setCount] = useState(8)
  const [difficulty, setDifficulty] = useState<'mixed' | 'easy' | 'medium' | 'hard'>('mixed')
  const [topics, setTopics] = useState<Topic[]>([])
  const [selectedTopics, setSelectedTopics] = useState<string[]>([])
  const [pastAttempts, setPastAttempts] = useState<PastAttempt[]>([])
  const [questions, setQuestions] = useState<QuizQuestion[]>([])
  const [attemptId, setAttemptId] = useState('')
  const [answers, setAnswers] = useState<string[]>([])
  const [result, setResult] = useState<QuizResult | null>(null)
  const [resultNotice, setResultNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      api.get(`/syllabi/${syllabus._id}`),
      api.get(`/ai/quizzes/${syllabus._id}`),
    ])
      .then(([sylRes, quizRes]) => {
        if (!active) return
        setTopics(sylRes.data.topics || [])
        setPastAttempts(quizRes.data.attempts || [])
      })
      .catch(() => {})
    return () => { active = false }
  }, [syllabus._id])

  useEffect(() => { if (!questions.length || result) return; const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000); return () => window.clearInterval(timer) }, [questions.length, result])

  function toggleTopic(topicId: string) {
    setSelectedTopics((prev) => prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId])
  }

  async function generate() {
    setBusy(true); setError(''); setResult(null); setResultNotice('')
    try {
      const { data } = await api.post('/ai/quiz', {
        syllabusId: syllabus._id,
        count,
        difficulty,
        topicIds: selectedTopics.length ? selectedTopics : undefined,
      })
      setQuestions(data.questions); setAttemptId(data.attemptId); setAnswers(Array(data.questions.length).fill('')); setSeconds(0)
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      const { data } = await api.post(`/ai/quiz/${attemptId}/submit`, { answers })
      setResult(data.result); setResultNotice(data.revisionNotice || '')
      const refreshed = await api.get(`/ai/quizzes/${syllabus._id}`)
      setPastAttempts(refreshed.data.attempts || [])
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  async function openAttempt(id: string) {
    setBusy(true); setError('')
    try {
      const { data } = await api.get(`/ai/quiz/${id}`)
      const attempt = data.attempt
      setQuestions(attempt.questions || [])
      setResult({
        id: attempt._id,
        score: attempt.score,
        maxScore: attempt.maxScore,
        percentage: attempt.maxScore ? Math.round(attempt.score / attempt.maxScore * 100) : 0,
        review: attempt.feedback || [],
      })
    } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }

  function resetExam() {
    setQuestions([]); setResult(null); setAttemptId(''); setAnswers([]); setResultNotice(''); setSeconds(0)
  }

  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
  return <div className="dashboard-page">
    <PageHeader
      eyebrow="PRACTICE, THEN LEARN"
      title="Check what’s sticking."
      description="Generate a syllabus-grounded mock exam, then review what to revisit. AI-created questions are practice questions, not official exam items."
      action={!questions.length || result
        ? <Button onClick={result ? resetExam : generate} loading={busy}><FileQuestion size={15} /> {result ? 'New mock exam' : 'Generate mock exam'}</Button>
        : <div className="header-actions-group"><Button variant="secondary" onClick={resetExam}>Cancel</Button><div className="timer-pill"><TimerReset size={15} /> {time}</div></div>}
    />
    {error && <Notice tone="error">{error}</Notice>}
    {!questions.length ? <>
      <Panel><div className="exam-setup"><span className="exam-setup-icon"><FileQuestion size={23} /></span><div className="exam-setup-body"><h2>A focused knowledge check.</h2><p>Questions are grounded in the topics from <strong>{syllabus.title}</strong>. Objective questions are scored automatically; written answers get AI feedback.</p>
        <div className="exam-setup-controls">
          <label>Number of questions<select value={count} onChange={(event) => setCount(Number(event.target.value))}><option value={5}>5 questions · quick check</option><option value={8}>8 questions · standard</option><option value={12}>12 questions · deeper practice</option><option value={20}>20 questions · full review</option></select></label>
          <label>Difficulty<select value={difficulty} onChange={(event) => setDifficulty(event.target.value as typeof difficulty)}><option value="mixed">Mixed difficulty</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
        </div>
        {topics.length > 0 && <div className="exam-topic-filter">
          <span>Focus topics <small className="optional">({selectedTopics.length ? `${selectedTopics.length} selected` : 'all topics'})</small></span>
          <div className="topic-chip-list">{topics.map((topic) => <button type="button" key={topic._id} className={`topic-chip ${selectedTopics.includes(topic._id) ? 'active' : ''}`} onClick={() => toggleTopic(topic._id)}>{topic.name}</button>)}</div>
        </div>}
        <Button onClick={generate} loading={busy}><Sparkles size={15} /> Create my practice exam</Button>
      </div></div></Panel>
      {pastAttempts.length > 0 && <Panel><div className="panel-heading"><div><div className="eyebrow">HISTORY</div><h2>Previous mock exams</h2></div><span className="count-pill">{pastAttempts.length}</span></div>
        <div className="document-list">{pastAttempts.map((attempt) => <div className="document-row" key={attempt.id}>
          <span className="document-icon"><CheckCircle2 size={16} /></span>
          <div><strong>{attempt.percentage}% ({attempt.score} / {attempt.maxScore} marks)</strong><small>{attempt.questionCount} questions · {new Date(attempt.submittedAt).toLocaleString()}</small></div>
          <Button variant="secondary" onClick={() => openAttempt(attempt.id)}>Review</Button>
        </div>)}</div>
      </Panel>}
    </> : result ? <>
      <Panel className="result-hero"><div className="result-score-ring"><strong>{result.percentage}%</strong><small>score</small></div><div><div className="eyebrow">YOUR PRACTICE REVIEW</div><h2>{result.score} of {result.maxScore} marks</h2><p>This is a learning signal, not a prediction of your exam result. Use the feedback to guide your next review.</p></div></Panel>
      {resultNotice && <Notice tone="info">{resultNotice}</Notice>}
      <div className="result-list">{result.review.map((item, index) => <Panel className="result-item" key={index}><div className="result-item-head"><Badge tone={item.earned === item.marks ? 'green' : 'amber'}>{item.earned} / {item.marks} marks</Badge><strong>{item.question}</strong></div><div className="answer-review"><span>Your answer</span><p>{item.yourAnswer || 'No answer submitted'}</p><span>Answer guide</span><p>{item.correctAnswer}</p>{item.feedback && <p className="ai-feedback">{item.feedback}</p>}{item.explanation && <p className="ai-feedback">{item.explanation}</p>}</div></Panel>)}</div>
    </> : <form onSubmit={submit} className="exam-form"><div className="exam-progress"><span>{questions.length} questions</span><span>{time} elapsed</span><span>Answer all questions before submitting</span></div>{questions.map((question, index) => <Panel className="exam-question" key={question.id}><div className="exam-question-meta"><span>QUESTION {index + 1} OF {questions.length}</span><div><Badge tone="blue">{question.difficulty}</Badge><Badge>{question.marks} marks</Badge></div></div><h3>{question.prompt}</h3>{(question.choices.length ? question.choices : question.type === 'true-false' ? ['True', 'False'] : []).length ? <div className="answer-choices">{(question.choices.length ? question.choices : ['True', 'False']).map((choice, choiceIndex) => <label key={choice} className={answers[index] === choice ? 'choice-selected' : ''}><input type="radio" name={`q-${index}`} value={choice} checked={answers[index] === choice} onChange={() => setAnswers((items) => items.map((item, i) => i === index ? choice : item))} /><span>{String.fromCharCode(65 + choiceIndex)}</span>{choice}</label>)}</div> : <textarea rows={4} maxLength={5000} value={answers[index]} onChange={(event) => setAnswers((items) => items.map((item, i) => i === index ? event.target.value : item))} placeholder="Write your answer here…" />}</Panel>)}<div className="submit-exam"><Button loading={busy} disabled={answers.some((answer) => !answer.trim())}>Submit & review answers <ArrowUpRight size={15} /></Button></div></form>}
  </div>
}

type AnalyticsData = {
  summary: { totalTopics: number; completedTopics: number; completion: number; quizAttempts: number; averageScore: number | null; papers: number; studySessions: number; activeStudyDays: number; remainingMinutes?: number; estimatedDaysNeeded?: number; dailyStudyHours?: number }
  topics: Array<{ id: string; name: string; subject: string; priority: Topic['priority']; completion: number; status: string; quizAccuracy: number | null; quizAttempts: number }>
  weakTopics: Array<{ id: string; name: string; quizAccuracy: number | null; completion: number }>
  nextTopic: { id: string; name: string; subject: string; priority: Topic['priority']; completion: number; remainingMinutes: number; historicalFrequency: number; reason: string } | null
  revisionRecommendations: Array<{ id: string; topicId: string; title: string; reason: string; dueAt: string; intervalDays: number }>
  history: Array<{ date: string; score: number }>
  progressHistory?: Array<{ _id: string; completionPercent: number; status: string; note?: string; createdAt: string; topic?: { name?: string; subject?: string } }>
}

function Analytics({ syllabus }: { syllabus: Syllabus }) {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    api.get(`/ai/analytics/${syllabus._id}`)
      .then(({ data: result }) => { if (active) { setData(result); setError('') } })
      .catch((issue) => { if (active) setError(errorMessage(issue)) })
    return () => { active = false }
  }, [syllabus._id])
  const strong = data?.topics.filter((topic) => topic.quizAccuracy !== null && topic.quizAccuracy >= 80) || []
  const chartHistory = (data?.history || []).map((item) => ({
    ...item,
    dateLabel: new Date(item.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
  }))
  async function completeRevision(id: string) {
    try { await api.patch(`/ai/revisions/${id}`, { completed: true }); const { data: refreshed } = await api.get(`/ai/analytics/${syllabus._id}`); setData(refreshed); setError('') } catch (issue) { setError(errorMessage(issue)) }
  }
  return <div className="dashboard-page">
    <PageHeader
      eyebrow="EVIDENCE FROM YOUR OWN WORK"
      title="Understand your progress."
      description="Topic mastery, time estimates, and study recommendations are calculated from your syllabus and completed mock exams."
      action={<div className="header-actions-group">
        <a className="button button-secondary" href={`${apiBaseUrl}/syllabi/${syllabus._id}/report.csv`} download><Download size={14} /> Export CSV</a>
        <Button variant="secondary" onClick={() => window.print()}><Printer size={14} /> Print report</Button>
      </div>}
    />
    {error && <Notice tone="error">{error}</Notice>}
    <div className="stats-grid">
      <div className="stat-card"><div className="stat-label">Syllabus complete</div><div className="stat-value">{data?.summary.completion ?? 0}%</div><div className="stat-note">{data?.summary.completedTopics ?? 0} topics completed · {formatDuration(data?.summary.remainingMinutes || 0)} left</div></div>
      <div className="stat-card"><div className="stat-label">Average mock score</div><div className="stat-value">{data?.summary.averageScore === null || data?.summary.averageScore === undefined ? '—' : `${data.summary.averageScore}%`}</div><div className="stat-note">{data?.summary.quizAttempts ?? 0} submitted attempts</div></div>
      <div className="stat-card"><div className="stat-label">Study consistency</div><div className="stat-value">{data?.summary.studySessions ?? 0}</div><div className="stat-note">{data?.summary.activeStudyDays ?? 0} active study days · {strong.length} strong topics</div></div>
      <div className="stat-card"><div className="stat-label">Review candidates</div><div className="stat-value">{data?.weakTopics.length ?? 0}</div><div className="stat-note">Estimated ~{data?.summary.estimatedDaysNeeded ?? 0}d at {data?.summary.dailyStudyHours ?? 3}h/day</div></div>
    </div>

    {data?.nextTopic && <div className="next-topic-callout">
      <div className="eyebrow">NEXT BEST TOPIC TO STUDY</div>
      <strong>{data.nextTopic.name} ({data.nextTopic.subject})</strong>
      <p>{data.nextTopic.reason}</p>
      <div className="next-topic-meta">
        <Badge tone={data.nextTopic.priority}>{priorityLabels[data.nextTopic.priority]}</Badge>
        <span>{data.nextTopic.remainingMinutes} min remaining</span>
        <span>{data.nextTopic.historicalFrequency} mapped past questions</span>
      </div>
      <Link to={`/app/syllabi/${syllabus._id}`}>Update progress in workspace <ArrowRight size={14} /></Link>
    </div>}

    <div className="dashboard-grid">
      <Panel className="chart-panel"><div className="panel-heading"><div><div className="eyebrow">MOCK EXAM HISTORY</div><h2>Performance over time</h2></div></div>{chartHistory.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartHistory}><CartesianGrid stroke="#eeedf3" vertical={false} /><XAxis dataKey="dateLabel" tickLine={false} axisLine={false} /><YAxis domain={[0, 100]} tickLine={false} axisLine={false} /><Tooltip formatter={(value) => [`${value}%`, 'Score']} /><Area dataKey="score" type="monotone" stroke="#7669db" fill="#7669db22" /></AreaChart></ResponsiveContainer></div> : <EmptyState title="Performance data builds as you practice." description="Complete a mock exam to see the trend in your scores." />}</Panel>
      <Panel><div className="panel-heading"><div><div className="eyebrow">SPACED REVIEW</div><h2>Ideas for your next session</h2></div></div>{data?.revisionRecommendations?.length ? <div className="focus-list">{data.revisionRecommendations.map((item) => <div className="recommendation-row" key={item.id}><span className="focus-marker" /><div><strong>{item.title}</strong><small>{item.reason}</small><small>Suggested review · {new Date(item.dueAt).toLocaleDateString()} · repeat in {item.intervalDays} days</small></div><button className="review-done" onClick={() => completeRevision(item.id)} aria-label={`Complete review for ${item.title}`}><CheckCircle2 size={16} /></button></div>)}</div> : <div className="focus-empty"><CheckCircle2 size={20} /><strong>No revision prompts yet.</strong><p>Complete mock exams and mark syllabus progress to create relevant review suggestions.</p></div>}</Panel>
    </div>
    <Panel><div className="panel-heading"><div><div className="eyebrow">TOPIC MASTERY</div><h2>How each topic is going</h2></div></div>{data?.topics.length ? <div className="mastery-table"><div className="mastery-head"><span>Topic</span><span>Progress</span><span>Quiz mastery</span><span>Priority</span></div>{data.topics.map((topic) => <div className="mastery-row" key={topic.id}><div><strong>{topic.name}</strong><small>{topic.subject}</small></div><div className="mastery-progress"><div className="mini-bar"><i style={{ width: `${topic.completion}%` }} /></div><span>{topic.completion}%</span></div><span>{topic.quizAccuracy === null ? 'No attempts' : `${topic.quizAccuracy}% · ${topic.quizAttempts} checks`}</span><Badge tone={topic.priority}>{priorityLabels[topic.priority]}</Badge></div>)}</div> : <EmptyState title="Add topics to start a mastery view." description="Your syllabus structure will be tracked here." />}</Panel>

    {data?.progressHistory && data.progressHistory.length > 0 && <Panel>
      <div className="panel-heading"><div><div className="eyebrow">PROGRESS LOG</div><h2>Recent progress updates</h2></div></div>
      <div className="document-list">
        {data.progressHistory.slice(0, 12).map((entry) => <div className="document-row" key={entry._id}>
          <span className="document-icon"><CheckCircle2 size={15} /></span>
          <div><strong>{entry.topic?.name || 'Topic'} — {entry.completionPercent}% ({entry.status})</strong><small>{entry.note || 'Progress updated'} · {new Date(entry.createdAt).toLocaleString()}</small></div>
        </div>)}
      </div>
    </Panel>}
  </div>
}

type RescueData = { strategy: string; tasks: Array<{ topicId: string; title: string; offsetHours: number; durationMinutes: number; kind: string }>; caveats: string; provider: string }
function Rescue({ syllabus }: { syllabus: Syllabus }) {
  const { user } = useAuth()
  const [hours, setHours] = useState<'24' | '48' | '72'>('48')
  const [dailyHours, setDailyHours] = useState(user?.dailyStudyHours || 5)
  const [result, setResult] = useState<RescueData | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function generate() {
    setBusy(true); setError('')
    try { const { data } = await api.post('/ai/rescue', { syllabusId: syllabus._id, hours, dailyHours }); setResult(data) } catch (issue) { setError(errorMessage(issue)) } finally { setBusy(false) }
  }
  return <div className="dashboard-page"><PageHeader eyebrow="A CALM PLAN FOR LIMITED TIME" title="Your exam rescue plan." description="Focus your remaining hours around the most relevant material, with time for breaks and self-checks. No guarantees, no magic shortcuts." />
    {error && <Notice tone="error">{error}</Notice>}<Panel className="rescue-config"><div className="rescue-intro"><span className="rescue-symbol"><Zap size={19} /></span><div><h2>Tell us what time you have.</h2><p>We'll use your syllabus, completion, past question mapping, and recent mock results.</p></div></div><div className="rescue-options"><label>Time window<select value={hours} onChange={(event) => setHours(event.target.value as typeof hours)}><option value="24">24 hours</option><option value="48">48 hours</option><option value="72">72 hours</option></select></label><label>Available hours per day<input type="number" min="1" max="16" value={dailyHours} onChange={(event) => setDailyHours(Number(event.target.value))} /></label><Button onClick={generate} loading={busy}><Sparkles size={15} /> {result ? 'Regenerate strategy' : 'Build my rescue plan'}</Button></div></Panel>
    {result && <><div className="rescue-strategy"><div className="eyebrow">YOUR STRATEGY · {hours} HOURS</div><p>{result.strategy}</p><Badge tone="blue">Generated with {result.provider}</Badge></div><div className="rescue-timeline">{result.tasks.map((task, index) => <div className="rescue-task" key={`${task.title}-${index}`}><div className="timeline-line"><span className={task.kind === 'break' ? 'break-dot' : ''} /></div><div className="rescue-task-time">+{task.offsetHours}h</div><div className="rescue-task-body"><div><strong>{task.title}</strong><Badge tone={task.kind === 'break' ? 'neutral' : task.kind === 'practice' ? 'amber' : 'blue'}>{task.kind}</Badge></div><small>{task.durationMinutes} minutes · {task.kind === 'break' ? 'Make room to reset' : 'Based on your syllabus topics'}</small></div></div>)}</div><Notice tone="info">{result.caveats} This plan is a prioritization aid, not a guarantee of exam performance. Use your judgment and course guidance.</Notice></>}
  </div>
}

