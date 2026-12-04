import { useEffect, useRef, useState } from 'react'
import { hireDestinations } from '../data/hire.js'
import { useLocation } from 'react-router-dom'
import { readHireAttribution } from '../data/hireAttribution.js'
import HireDirectContact from './HireDirectContact.jsx'
import EditorialArrow from './EditorialArrow.jsx'

const email = 'qinglidah@gmail.com'
const budgets = ['Not sure yet', 'Under $300', '$300–$750', '$750–$1,500', '$1,500–$3,000', '$3,000+']
export default function HireEnquiry({ offer = '' }) {
  const [result, setResult] = useState({ state: 'ready' })
  const request = useRef({})
  const attribution = useRef(null)
  const location = useLocation()
  useEffect(() => { attribution.current = readHireAttribution(location, { getItem: (key) => sessionStorage.getItem(key), setItem: (key, value) => sessionStorage.setItem(key, value), removeItem: (key) => sessionStorage.removeItem(key) }) }, [location.pathname, location.search])
  async function submit(event) {
    event.preventDefault()
    if (result.state === 'sending' || result.state === 'sent') return
    const payload = { ...Object.fromEntries(new FormData(event.currentTarget)), attribution: attribution.current }
    const signature = JSON.stringify(payload)
    if (request.current.signature !== signature) request.current = { signature, id: crypto.randomUUID() }
    setResult({ state: 'sending' })
    try {
      const response = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, id: request.current.id }),
      })
      const data = await response.json()
      if (!response.ok || data.ok !== true) throw new Error(data.error || 'Could not send. Please try again or use the email below.')
      setResult({ state: 'sent' })
    } catch (error) {
      setResult({ state: 'error', message: error instanceof SyntaxError ? 'Could not send. Please try again or use the email below.' : error.message })
    }
  }

  return <section id="hire-enquiry" className="hire-enquiry" aria-labelledby="hire-enquiry-title">
    <div className="hire-enquiry-intro">
      <p className="hire-directory-eyebrow">Work with Qing</p>
      <h2 id="hire-enquiry-title">Tell me what you need.</h2>
      <p>Share a little about your project. I’ll reply by email so we can talk through the work and pricing.</p>
      <a className="hire-text-action" href={'mailto:' + email + '?subject=Project%20enquiry'}>Prefer to email me? <EditorialArrow /></a>
      <HireDirectContact />
    </div>
    <div>
      {result.state === 'sent' ? <p className="hire-enquiry-status" role="status">Enquiry sent. I’ll reply to the email you provided.</p> :
        <form className="hire-enquiry-form" onSubmit={submit}>
          <div className="hire-enquiry-pair">
            <label>Your name<input name="name" autoComplete="name" required maxLength={100} /></label>
            <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          </div>
          <div className="hire-enquiry-pair">
            <label>Service<select name="service" required defaultValue={offer}><option value="" disabled>Select a service</option>{hireDestinations.map(({ key, title }) => <option key={key} value={key}>{title}</option>)}</select></label>
            <label>Budget (optional)<select name="budget" defaultValue=""><option value="">Select a range (USD)</option>{budgets.map(budget => <option key={budget}>{budget}</option>)}</select></label>
          </div>
          <label>What are you working on?<textarea name="details" rows={4} required minLength={15} maxLength={2500} placeholder="A bit about your project and when you need it." /></label>
          <div className="hire-enquiry-trap" aria-hidden="true"><label>Leave blank<input name="companyWebsite" tabIndex={-1} autoComplete="off" /></label></div>
          <button className="hire-action" type="submit" disabled={result.state === 'sending'}>{result.state === 'sending' ? 'Sending…' : 'Send enquiry'} <EditorialArrow /></button>
          <p className="hire-enquiry-privacy">I’ll use these details to reply to your enquiry.</p>
          {result.state === 'error' && <p className="hire-enquiry-status" role="alert">{result.message}</p>}
        </form>}
    </div>
  </section>
}
