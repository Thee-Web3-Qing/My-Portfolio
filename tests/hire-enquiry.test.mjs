import test from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/enquiry.js'
import { hireDestinations } from '../src/data/hire.js'

test('Validate, deliver all services to the owner only, and fail honestly', async t => {
  const token = process.env.RESEND_API_KEY
  process.env.RESEND_API_KEY = 'unit-only'
  t.after(() => token === undefined ? delete process.env.RESEND_API_KEY : process.env.RESEND_API_KEY = token)
  const sent = []
  const mock = t.mock.method(globalThis, 'fetch', async (url, config) => {
    assert.equal(url, 'https://api.resend.com/emails')
    assert.match(config.headers['Idempotency-Key'], /^portfolio-enquiry-/)
    sent.push(JSON.parse(config.body))
    return { ok: true }
  })
  const good = { name: 'Sample Lead', email: 'lead@example.com', service: 'websites', details: 'I need a portfolio website.', budget: '$300–$750', id: '87dd4bea-8f5f-4ffc-ba8f-3c435f2e2468' }
  async function req(props = {}) {
    const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
    await handler({ method: 'POST', headers: { origin: 'https://www.qingthecreator.xyz', 'content-type': 'application/json' }, body: good, ...props }, response)
    return response.code
  }
  assert.equal(await req({ method: 'GET' }), 405)
  assert.equal(await req({ headers: { origin: 'https://other.example' } }), 403)
  assert.equal(await req({ body: { ...good, service: 'other' } }), 400)
  assert.equal(await req({ body: { ...good, companyWebsite: 'spam' } }), 400)
  assert.equal(await req({ body: { ...good, email: 'no' } }), 400)
  assert.equal(sent.length, 0)
  for (const [index, { key, title }] of hireDestinations.entries()) {
    assert.equal(await req({ body: { ...good, service: key }, socket: { remoteAddress: '192.0.2.' + index } }), 200, key)
    assert.deepEqual(sent.at(-1).to, ['qinglidah@gmail.com'])
    assert.equal(sent.at(-1).reply_to, good.email)
    assert.equal(sent.at(-1).subject, 'Portfolio enquiry: ' + title)
  }
  assert.equal(await req({ body: { ...good, attribution: { source: 'instagram', medium: 'paid_social', campaign: 'editing_us', path: '/hire/video-editing' } }}), 200)
  assert.match(sent.at(-1).text, /Ad campaign: editing_us/)
  assert.match(sent.at(-1).text, /Ad landing page: \/hire\/video-editing/)
  assert.equal(await req({ body: { ...good, attribution: { source: 'instagram', campaign: 'invalid\nlabel', path: '/hire/video-editing' } }}), 200)
  assert.doesNotMatch(sent.at(-1).text, /Ad campaign:/)
  mock.mock.mockImplementationOnce(async () => ({ ok: false, status: 503 }))
  assert.equal(await req(), 502)
  delete process.env.RESEND_API_KEY
  assert.equal(await req(), 503)
})
