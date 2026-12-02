import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { Activity, ArrowRight, ArrowUpRight, BrainCircuit, CalendarDays, CheckCircle2, FileText, GraduationCap, Target, Zap } from 'lucide-react'
import { api } from '../lib/api'

export function Landing() {
  const reduceMotion = useReducedMotion()
  const [setup, setSetup] = useState<{ database: string; ai: { configured: boolean } } | null>(null)
  useEffect(() => {
    api.get('/health').then((response) => setSetup(response.data)).catch(() => setSetup({ database: 'offline', ai: { configured: false } }))
  }, [])
  useEffect(() => {
    if (reduceMotion) return
    let context: { revert: () => void } | undefined
    import('gsap').then(({ gsap }) => {
      context = gsap.context(() => {
        gsap.fromTo('.hero-copy > *', { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.11, ease: 'power2.out' })
        gsap.fromTo('.hero-art', { opacity: 0, scale: 0.96, y: 18 }, { opacity: 1, scale: 1, y: 0, duration: 0.8, delay: 0.2, ease: 'power2.out' })
      })
    })
    return () => context?.revert()
  }, [reduceMotion])
  return <div className="landing">
    <header className="landing-nav"><Link className="brand" to="/"><span className="brand-mark"><GraduationCap size={19} /></span><span>syllabus<span className="brand-light">.study</span></span></Link><nav><a href="#how">How it works</a><a href="#features">Features</a></nav><div className="nav-actions"><Link className="nav-login" to="/login">Log in</Link><Link className="button button-primary" to="/register">Get started <ArrowUpRight size={15} /></Link></div></header>
    <main>
      <section className="hero"><div className="hero-copy"><div className="hero-kicker"><span className="kicker-dot" />YOUR STUDY SYSTEM, REIMAGINED</div><h1>Make every study<br />hour <span>count.</span></h1><p className="hero-description">Turn your syllabus, past papers, and real progress into a focused plan for exam day. One thoughtful workspace, built around how you learn.</p><div className="hero-actions"><Link className="button button-primary button-lg" to="/register">Build my study plan <ArrowUpRight size={17} /></Link><a className="text-action" href="#how">See how it works <span>↓</span></a></div><div className="hero-proof"><div className="avatar-stack"><span>R</span><span>A</span><span>M</span><span>+</span></div><div><strong>Clarity, not cramming.</strong><small>Designed for your next exam.</small></div></div></div>
        <div className="hero-art"><div className="art-glow" /><div className="preview-window"><div className="preview-top"><div className="window-dots"><b /><b /><b /></div><span>PRODUCT PREVIEW · EXAMPLE DATA</span><div className="preview-date">ILLUSTRATIVE</div></div><div className="preview-body"><div className="preview-welcome"><div><small>AN EXAMPLE STUDY DAY</small><h3>Your next step is clear.</h3></div><span className="preview-avatar">S</span></div><div className="preview-summary"><div><span>SYLLABUS COVERED</span><strong>68<span>%</span></strong><div className="mini-bar"><i /></div><small>Example progress</small></div><div className="summary-separator" /><div><span>STUDY STREAK</span><strong>06<span className="unit"> days</span></strong><small className="streak-note"><Zap size={12} /> Example study rhythm</small></div></div><div className="preview-task-head"><span>UP NEXT</span><a>Example plan <ArrowUpRight size={12} /></a></div><div className="preview-task"><div className="task-check"><CheckCircle2 size={16} /></div><div><strong>Cellular respiration</strong><small>Biology · Unit 04 · 45 min</small></div><span className="task-time">09:30</span></div><div className="preview-task task-muted"><div className="task-check empty-check" /><div><strong>Practice past questions</strong><small>Biology · 20 min</small></div><span className="task-time">10:30</span></div><div className="floating-insight"><span><BrainCircuit size={15} /></span><div><strong>Focus insight</strong><small>Example: prioritize Organic Chemistry.</small></div><span className="insight-spark">✦</span></div></div></div></div>
      </section>
      <section className="trust-strip"><span>ONE WORKSPACE FOR YOUR EXAM PREP</span><div><span><FileText size={15} /> Your syllabus</span><i /><span><Activity size={15} /> Past paper patterns</span><i /><span><Target size={15} /> A plan that adapts</span></div></section>
      <section className="feature-section" id="features"><div className="section-heading"><span className="eyebrow">STUDY WITH INTENTION</span><h2>Less guessing.<br /><span>More knowing.</span></h2><p>Bring your study materials and progress together. Get a better view of what matters, and a clear next step.</p></div><div className="feature-grid">{[
        { icon: FileText, title: 'Your syllabus, understood', copy: 'Bring in your course outline and past papers. Keep topics, questions, and study progress in one place.' },
        { icon: BrainCircuit, title: 'An AI tutor with context', copy: 'Ask about your materials, get source-aware explanations, and keep the thread of your learning.' },
        { icon: CalendarDays, title: 'A plan that moves with you', copy: 'Build a practical schedule around your deadline, available hours, and what still needs attention.' },
      ].map(({ icon: Icon, title, copy }, index) => <motion.article className="feature-card" key={title} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.08 }}><div className="feature-icon"><Icon size={20} /></div><h3>{title}</h3><p>{copy}</p><span className="feature-index">0{index + 1}</span></motion.article>)}</div></section>
      <section className="final-cta" id="how"><div><span className="eyebrow">START WITH WHAT YOU KNOW</span><h2>Get a clearer view<br />of what’s next.</h2><p>Add your subjects and build a study practice that feels doable.</p></div><Link className="button button-light button-lg" to="/register">Create your free workspace <ArrowRight size={16} /></Link></section>
    </main>
    <footer className="landing-footer"><Link className="brand" to="/"><span className="brand-mark"><GraduationCap size={17} /></span><span>syllabus<span className="brand-light">.study</span></span></Link><span>Made for steady progress.</span><span className="system-status">{setup?.database === 'connected' ? 'Workspace ready' : 'Setup mode'} · AI {setup?.ai.configured ? 'connected' : 'needs configuration'}</span></footer>
  </div>
}
