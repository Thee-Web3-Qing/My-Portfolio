import HireEnquiry from '../components/HireEnquiry.jsx'
import HireShowreel from '../components/HireShowreel.jsx'
import HireProof from '../components/HireProof.jsx'
import EditorialArrow from '../components/EditorialArrow.jsx'
import { useEffect } from 'react'
import JanuaryVideoPackage from '../components/JanuaryVideoPackage'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { hireDestinations } from '../data/hire.js'
import Service from './Service.jsx'
import './HireDirectory.css'
  const offers = [
    {
      title: 'Creative Director',
      desc: 'I help shape the campaign, the story, the creative direction, and the reason people should care.',
      badge: 'Retainer / Project',
      subject: 'Creative Director inquiry',
    },
    {
      title: 'Content Ambassador',
      desc: 'I create educational content, threads, videos, explainers, and campaign stories that make your product easier to understand.',
      badge: 'Monthly / Campaign',
      subject: 'Content Ambassador inquiry',
    },
    {
      title: 'Creative Ambassador',
      desc: 'I represent your brand through content, culture, community engagement, events, music, and story-led campaigns.',
      badge: 'Partnership',
      subject: 'Creative Ambassador inquiry',
    },
    {
      title: 'Event or Twitter Space Host',
      desc: 'I host AMAs, panels, fireside chats, launches, ecosystem conversations, and live events people actually stay for.',
      badge: 'Per event',
      subject: 'Event Hosting inquiry',
    },
    {
      title: 'Hackathon Idea Partner',
      desc: 'I help teams sharpen the idea, pitch, story, product angle, demo flow, and final submission.',
      badge: 'Prize split / Team',
      subject: 'Hackathon inquiry',
    },
    {
      title: 'Website & Landing Page Builder',
      desc: 'I design and build responsive websites and high-converting landing pages for brands, businesses, campaigns, and product launches.',
      badge: 'Fixed fee / Scope',
      subject: 'Website or landing page inquiry',
    },
    {
      title: 'Product Builder',
      desc: 'I help build and shape MVPs, AI tools, landing pages, vibecoded products, and product narratives.',
      badge: 'Fixed fee / Scope',
      subject: 'Product Build inquiry',
    },
  ]
  const consultations = [
    {
      title: 'Project Creative Direction',
      price: '$300',
      desc: 'A pick-my-brain hour for founders and product builders who need positioning, storytelling, launch angles, or campaign direction from someone who has been in the trenches.',
      subject: 'Creative Direction session booking',
    },
    {
      title: 'Creative to Creative',
      price: '$30/hr',
      desc: 'For creators who need help with personal branding, content strategy, storytelling, and positioning your audience the right way.',
      subject: 'Creative consultation booking',
    },
    {
      title: 'Vibecoding Products',
      price: '$50/hr',
      desc: 'For builders using AI tools to ship MVPs, hackathon products, landing pages, or early-stage product ideas. I help you think clearer and move faster.',
      subject: 'Vibecoding session booking',
    },
  ]
  const contentPackages = [
    { term: 'Monthly', price: '$700', detail: '4 videos every month' },
    { term: '3 months', price: '$1,500', detail: '12 videos across three months', featured: true },
    { term: '6 months', price: '$2,800', detail: '24 videos across six months' },
  ]

const serviceKeys = {
  websites: 'mobile-first-websites',
  'ai-products': 'ai-product-development',
  automation: 'ai-business-automation',
  'content-strategy': 'web3-content-strategy',
}
const videoKeys = { 'video-packages': 'all', 'video-editing': 'edit', 'ai-videos': 'ai' }

export default function Hire() {
  const { offer } = useParams()
  const { hash, search } = useLocation()
  const nigeria = offer === 'video-packages-ng'
  const query = new URLSearchParams(search)
  const reference = query.get('reference') || query.get('trxref')
  useEffect(() => {
    if (nigeria && reference && !hash) document.getElementById('ng-video-confirmation')?.scrollIntoView({block:'start'})
    else if (['#january-video-pack', '#hire-enquiry', '#hire-proof', '#ng-video-plans'].includes(hash)) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
    else if (!hash) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [offer, hash, reference, nigeria])
  if (offer && !nigeria && !hireDestinations.some(({ key }) => key === offer)) return <Navigate to="/hire" replace />

  if (nigeria) return (
    <div className="portfolio-hire hire-editorial hire-focused">
      <nav className="hire-back-wrap" aria-label="Hire navigation"><Link to="/hire" className="hire-back"><EditorialArrow back /> All services</Link></nav>
      <JanuaryVideoPackage nigeria reference={reference} proof={<HireShowreel />} />
    </div>
  )

  if (!offer) return (
    <div className="portfolio-hire hire-editorial">
      <section className="hire-directory" aria-labelledby="hire-directory-title">
        <header>
          <p className="hire-directory-eyebrow">Work with Qing · Remote worldwide</p>
          <h1 id="hire-directory-title">What do you need help with?</h1>
          <p>Pick a service to see what’s included, or <a className="hire-text-action" href="#hire-enquiry">send an enquiry <EditorialArrow /></a>.</p>
        </header>
        <ul className="hire-directory-grid">
          {hireDestinations.map(({ key, title, detail, price }, index) => (
            <li key={key} id={index === 0 ? 'january-video-pack' : undefined}>
              <Link className="hire-destination" to={`/hire/${key}`} data-featured={index === 0 ? '' : undefined}>
                <span><strong>{title}</strong><small>{detail}{price && <> · <b>{price}</b></>}</small></span>
                <EditorialArrow />
              </Link>
            </li>
          ))}
        </ul>
        </section>
      <HireEnquiry key="all" />
    </div>
  )

  return (
    <div className="portfolio-hire hire-editorial hire-focused">
      <nav className="hire-back-wrap" aria-label="Hire navigation"><Link to="/hire" className="hire-back"><EditorialArrow back /> All services</Link></nav>
      {serviceKeys[offer] && <Service slug={serviceKeys[offer]} />}
      {videoKeys[offer] && <JanuaryVideoPackage variant={videoKeys[offer]} proof={<HireShowreel key={offer} preferAI={offer === 'ai-videos'} />} />}
      {offer === 'video-production' && (
        <section className="hire-packages">
          <div className="hire-packages-intro">
            <p>Full-service production</p>
            <h1>Full video production</h1>
            <span>I handle the research, scripting, and full production for every video.</span>
          </div>
          <HireProof type={offer} />
          <div className="hire-package-grid">
            {contentPackages.map((contentPackage) => (
              <article key={contentPackage.term} className={contentPackage.featured ? 'hire-package-card is-featured' : 'hire-package-card'}>
                <p>{contentPackage.term}</p>
                <h3>{contentPackage.price}</h3>
                <span>{contentPackage.detail}</span>
                <ul><li>Research</li><li>Scripting</li><li>Full production</li></ul>
                <a href="#hire-enquiry">Ask about this package <EditorialArrow /></a>
              </article>
            ))}
          </div>
        </section>
      )}
      {offer === 'collaborations' && (
        <section className="hire-editorial-section hire-roles-section">
          <div className="hire-section-heading"><p>Ways to work together</p><h1>Collaborations &amp; hosting</h1></div>
          <div className="hire-role-list">
          {offers.map((offer) => (
            <div
              key={offer.title}
              className="hire-role-row"
            >
              <span>{offer.badge}</span>
              <h3>{offer.title}</h3>
              <p>{offer.desc}</p>
              <a href="#hire-enquiry">
                Send an enquiry <EditorialArrow />
              </a>
            </div>
          ))}
          </div>
        </section>
      )}
      {offer === 'consultations' && (
        <section className="hire-consultations">
          <div className="hire-section-heading"><p>Consultations</p><h1>Consultations</h1></div>
          <div className="hire-consult-grid">
            {consultations.map((session) => (
              <div
                key={session.title}
                className="hire-consult-card"
              >
                <p>{session.price}</p>
                <h3>{session.title}</h3>
                <span>{session.desc}</span>
                <a href="#hire-enquiry">Ask about this session <EditorialArrow /></a>
              </div>
            ))}
          </div>
        </section>
      )}
      <HireEnquiry key={offer} offer={offer} />
    </div>
  )
}
