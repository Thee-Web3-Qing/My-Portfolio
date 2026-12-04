import HireProof from '../components/HireProof.jsx'
import EditorialArrow from '../components/EditorialArrow.jsx'
import { Link, Navigate, useParams } from 'react-router-dom'
import { services } from '../data/services'
import './HireDirectory.css'

const BOOKING_URL = 'https://askbookie.xyz/store/qingthecreator'

export default function Service({ slug } = {}) {
  const { serviceSlug } = useParams()
  const key = slug || serviceSlug
  const service = services[key]
  const hireRoutes = { 'mobile-first-websites': 'websites', 'ai-product-development': 'ai-products', 'ai-business-automation': 'automation', 'web3-content-strategy': 'content-strategy' }
  const enquiryLink = slug ? '#hire-enquiry' : (hireRoutes[key] ? '/hire/' + hireRoutes[key] : '/hire') + '#hire-enquiry'

  if (!service || !Object.hasOwn(services, slug || serviceSlug)) return <Navigate to="/hire" replace />

  return (
    <div className="hire-editorial hire-service-editorial">
      {!slug && <nav className="hire-service-index" aria-label="Service navigation"><Link to="/hire" className="hire-back"><EditorialArrow back /> All services</Link></nav>}
      <header className="hire-service-lead">
        <div>
          <p className="hire-directory-eyebrow">{service.eyebrow}</p>
          <h1>{service.title}</h1>
          <p className="hire-service-summary">{service.summary}</p>
          <div className="hire-service-actions">
            <a className="hire-action" href={enquiryLink}>Get a quote <EditorialArrow /></a>
            <a className="hire-text-action" href={hireRoutes[key] ? "#hire-proof" : "/products"}>See the work <EditorialArrow /></a>
          </div>
        </div>
        <aside className="hire-service-fit-list" aria-label="Who this is for">
          <p className="hire-directory-eyebrow">A good fit for</p>
          <ul>{service.idealFor.map((item) => <li key={item}>{item}</li>)}</ul>
        </aside>
      </header>

      <HireProof type={key} />
      <section className="hire-service-spread">
        <div><p className="hire-directory-eyebrow">01 / Scope</p><h2>What you get</h2></div>
        <ol className="hire-service-rule-list">
          {service.deliverables.map((item, index) => <li key={item}><span aria-hidden="true">{String(index+1).padStart(2,'0')}</span><div>{item}</div></li>)}
        </ol>
      </section>
      <section className="hire-service-spread">
        <div><p className="hire-directory-eyebrow">02 / Process</p><h2>How we work</h2></div>
        <ol className="hire-service-rule-list">
          {service.process.map(([title, copy], index) => <li key={title}><span aria-hidden="true">{String(index+1).padStart(2,'0')}</span><div><h3>{title}</h3><p>{copy}</p></div></li>)}
        </ol>
      </section>
      {!hireRoutes[key] && <section className="hire-service-spread">
        <div><p className="hire-directory-eyebrow">03 / Selected work</p><h2>See the work</h2></div>
        <div>
          <ul className="hire-service-rule-list">
            {service.proof.map((item) => <li key={item}><EditorialArrow /><div>{item}</div></li>)}
          </ul>
          <Link className="hire-text-action" to="/products">View project case studies <EditorialArrow /></Link>
        </div>
      </section>}
      <section className="hire-service-spread">
        <div><p className="hire-directory-eyebrow">{hireRoutes[key] ? "03" : "04"} / FAQs</p><h2>Common questions</h2></div>
        <div className="hire-service-questions">
          {service.faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
        </div>
      </section>
      <section className="hire-service-end">
        <p className="hire-directory-eyebrow">Next step</p>
        <h2>Tell me what you want to build.</h2>
        <a className="hire-action" href={enquiryLink}>Send an enquiry <EditorialArrow /></a>
        <a className="hire-text-action hire-service-book" href={BOOKING_URL} target="_blank" rel="noopener noreferrer">Prefer to book a call? <EditorialArrow /></a>
      </section>
    </div>
  )
}
