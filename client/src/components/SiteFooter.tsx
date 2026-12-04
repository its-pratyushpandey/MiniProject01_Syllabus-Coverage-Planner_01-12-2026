import { Github, GraduationCap, Linkedin, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'

const currentYear = new Date().getFullYear()

type SiteFooterProps = {
  variant: 'marketing' | 'workspace'
  role?: 'student' | 'admin'
  status?: string
}

const socialLinks = [
  { label: 'GitHub', href: 'https://github.com/its-pratyushpandey', icon: Github },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/pratyush-pandey1/', icon: Linkedin },
]

export function SiteFooter({ variant, role = 'student', status }: SiteFooterProps) {
  const links = variant === 'marketing'
    ? [
        { label: 'Features', to: '/#features' },
        { label: 'How it works', to: '/#how' },
        { label: 'Sign in', to: '/login' },
        { label: 'Get started', to: '/register' },
      ]
    : role === 'admin'
      ? [
          { label: 'Admin review', to: '/app/admin' },
          { label: 'Profile & preferences', to: '/app/profile' },
        ]
      : [
          { label: 'Overview', to: '/app' },
          { label: 'My syllabi', to: '/app/syllabi' },
          { label: 'AI study tutor', to: '/app/tutor' },
          { label: 'Study planner', to: '/app/planner' },
        ]

  return <footer className={`site-footer site-footer-${variant}`}>
    <div className="site-footer-main">
      <div className="site-footer-intro">
        <Link className="brand site-footer-brand" to="/">
          <span className="brand-mark"><GraduationCap size={18} /></span>
          <span>syllabus<span className="brand-light">.study</span></span>
        </Link>
        <p className="site-footer-description">Plan your syllabus, keep track of your progress, and prepare for exams in one focused workspace.</p>
        <div className="site-footer-credit">
          <span className="site-footer-avatar" aria-hidden="true">P</span>
          <div>
            <span className="site-footer-eyebrow">CREATED BY</span>
            <strong>Pratyush Kumar Pandey</strong>
            <small>Creator of Syllabus Study · Building tools for focused learning.</small>
          </div>
        </div>
      </div>

      <nav className="site-footer-column" aria-label="Footer links">
        <h2>{variant === 'marketing' ? 'Explore' : 'Workspace'}</h2>
        {links.map(({ label, to }) => <Link key={to} to={to}>{label}</Link>)}
      </nav>

      <div className="site-footer-column site-footer-social">
        <h2>Connect</h2>
        <p>Find me and follow the project.</p>
        {socialLinks.map(({ label, href, icon: Icon }) => <a key={label} href={href} target="_blank" rel="noreferrer">
          <Icon size={16} /><span>{label}</span>
        </a>)}
      </div>
    </div>

    <div className="site-footer-bottom">
      <span>© {currentYear} Pratyush Kumar Pandey. All rights reserved.</span>
      {status && <span className="site-footer-status">{variant === 'workspace' ? <ShieldCheck size={14} /> : null}{status}</span>}
    </div>
  </footer>
}
