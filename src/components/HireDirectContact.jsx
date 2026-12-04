import { useState } from 'react'
import EditorialArrow from './EditorialArrow.jsx'

const address = 'qinglidah@gmail.com'
const telegram = 'https://t.me/QingTheCreator_'
export default function HireDirectContact({ whatsapp }) {
  const [copyState, setCopyState] = useState('')
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address)
      setCopyState('Address copied.')
    } catch {
      setCopyState('Select and copy the address above.')
    }
  }
  return <div className="hire-direct-contact" aria-label="Direct contact options">
    <div className="hire-direct-links">
      <a className="hire-text-action" href={telegram} target="_blank" rel="noopener noreferrer">Telegram <EditorialArrow /></a>
      {whatsapp && <a className="hire-text-action" href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp <EditorialArrow /></a>}
    </div>
    <details className="hire-imessage">
      <summary>iMessage</summary>
      <div>
        <p>On iPhone, iPad or Mac, start a new message to:</p>
        <strong>{address}</strong>
        <button type="button" onClick={copyAddress}>Copy address</button>
        <span role="status">{copyState}</span>
      </div>
    </details>
  </div>
}
