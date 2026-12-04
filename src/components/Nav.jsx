import { useState } from 'react'
import { useLocation } from 'react-router-dom'
  import { NavLink } from 'react-router-dom'
  const links = [
    { to: '/', label: 'Home' },
    { to: '/content', label: 'Content' },
    { to: '/products', label: 'Products' },
    { to: '/hire', label: 'Hire Me' },
    { to: '/experience', label: 'Experience' },
    { to: '/class', label: 'Class' },
    { to: '/workflow', label: 'Workflow' },
    { to: '/december', label: 'December Sale' },
  ]
  export default function Nav() {
    const [open, setOpen] = useState(false)
    const { pathname } = useLocation()
    const visibleLinks = pathname === '/hire' || pathname.startsWith('/hire/') ? links.filter(link => link.to !== '/workflow') : links
    const section = pathname === '/' ? 'home' : pathname.startsWith('/products') ? 'products' : pathname.startsWith('/class') ? 'class' : pathname.startsWith('/experience') ? 'experience' : pathname.startsWith('/content') ? 'content' : pathname.startsWith('/december') ? 'december' : 'other'
    return (
      <header className={`portfolio-nav portfolio-nav-${section} sticky top-0 z-50 bg-paper/90 backdrop-blur border-b border-line`}>
        <div className="portfolio-nav-inner max-w-6xl mx-auto px-5 sm:px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <NavLink
              to="/"
              onClick={() => setOpen(false)}
              className="portfolio-brand font-display text-xl sm:text-2xl font-bold tracking-tight leading-tight"
            >
              Giwa Oluwasheedah<span className="text-electric">.</span>
            </NavLink>
            <button
              onClick={() => setOpen(!open)}
              className="portfolio-menu-button sm:hidden"
              aria-label={open ? 'Close navigation' : 'Open navigation'}
              aria-expanded={open}
            >
              <span className="portfolio-menu-icon" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="sr-only">{open ? 'Close' : 'Menu'}</span>
            </button>
            <nav className="portfolio-desktop-nav hidden sm:flex gap-2 font-mono text-sm uppercase">
              {visibleLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    `portfolio-nav-link ${link.to === '/december' ? 'portfolio-nav-december' : ''} px-4 py-3 rounded-full transition-colors ${
                      isActive ? 'bg-ink text-paper' : 'hover:bg-line text-ink'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
            <NavLink to="/hire" className="portfolio-nav-cta hidden sm:inline-flex">Book a project <span>→</span></NavLink>
          </div>
          {open && (
            <nav className="portfolio-mobile-nav sm:hidden mt-4 grid gap-2 font-mono text-xs uppercase">
              {visibleLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    `portfolio-nav-link ${link.to === '/december' ? 'portfolio-nav-december' : ''} px-4 py-3 rounded-full transition-colors ${
                      isActive ? 'bg-ink text-paper' : 'bg-white/60 text-ink'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
          )}
        </div>
      </header>
    )
  }
