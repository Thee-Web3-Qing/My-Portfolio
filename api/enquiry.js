import { hireDestinations } from '../src/data/hire.js'

import { sanitizeHireAttribution } from '../src/data/hireAttribution.js'

const services = new Map(hireDestinations.map(({ key, title }) => [key, title]))
const budgets = new Set(['Not sure yet', 'Under $300', '$300–$750', '$750–$1,500', '$1,500–$3,000', '$3,000+'])
const allowedOrigins = new Set(['https://qingthecreator.xyz', 'https://www.qingthecreator.xyz'])
const windows = new Map()
const inbox = 'qinglidah@gmail.com'

function clean(value) { return typeof value === 'string' ? value.trim() : '' }

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Please use the enquiry form.' })
  }
  const origin = req.headers.origin
  const deployment = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : null
  if (!allowedOrigins.has(origin) && (!deployment || origin !== deployment)) return res.status(403).json({ error: 'Open the enquiry form on Qing’s portfolio and try again.' })
  if (!req.headers['content-type']?.startsWith('application/json')) return res.status(415).json({ error: 'Please use the enquiry form.' })
  let body = req.body
  if (typeof body === 'string') {
    try { body = JSON.parse(body) } catch { return res.status(400).json({ error: 'Please check the form and try again.' }) }
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return res.status(400).json({ error: 'Please check the form and try again.' })
  if (clean(body.companyWebsite)) return res.status(400).json({ error: 'Could not send the enquiry.' })
  const name = clean(body.name), email = clean(body.email), details = clean(body.details)
  const campaign = sanitizeHireAttribution(body.attribution)
  const trackingLines = campaign ? [
    'Ad campaign: ' + campaign.campaign,
    'Ad source: ' + campaign.source + (campaign.medium ? ' / ' + campaign.medium : ''),
    'Ad landing page: ' + campaign.path,
    ...(campaign.content ? ['Ad creative: ' + campaign.content] : []),
  ] : []
  const service = services.get(clean(body.service)), budget = clean(body.budget), id = clean(body.id)
  if (!service || !name || name.length > 100 || /[\r\n]/.test(name) || email.length > 254 ||
      !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || details.length < 15 || details.length > 2500 ||
      (budget && !budgets.has(budget)) || !/^[a-z0-9-]{16,64}$/i.test(id)) {
    return res.status(400).json({ error: 'Check your name, email, service and project details, then try again.' })
  }
  if (!process.env.RESEND_API_KEY) return res.status(503).json({ error: 'The form couldn’t send right now. You can email Qing directly below.' })
  const now = Date.now(), reset = 10 * 60_000
  for (const [key, value] of windows) if (now >= value.until) windows.delete(key)
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim().slice(0, 80)
  const current = windows.get(ip) || { count: 0, until: now + reset }
  if (current.count >= 5 || (!windows.has(ip) && windows.size >= 500)) {
    return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes or email Qing directly.' })
  }
  windows.set(ip, { ...current, count: current.count + 1 })
  try {
    const notification = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'portfolio-enquiry-' + id,
      },
      body: JSON.stringify({
        from: process.env.DECEMBER_EMAIL_FROM || 'Qing The Creator <classroom@qingthecreator.xyz>',
        to: [inbox],
        reply_to: email,
        subject: 'Portfolio enquiry: ' + service,
        text: ['Service: ' + service, 'Name: ' + name, 'Email: ' + email, 'Budget: ' + (budget || 'Not specified'), ...trackingLines, '', details].join('\n'),
      }),
      signal: AbortSignal.timeout(9000),
    })
    if (!notification.ok) throw new Error('Mail provider status ' + notification.status)
    return res.status(200).json({ ok: true })
  } catch (error) {
    console.error('Portfolio enquiry delivery failed:', error.message)
    return res.status(502).json({ error: 'The form couldn’t send right now. Your details are still here. Try again or email Qing directly below.' })
  }
}
