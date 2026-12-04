import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'
import { hireDestinations } from '../src/data/hire.js'

const { createElement: h } = React
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const warn = console.error
console.error = (...args) => { if (!String(args[0]).startsWith('Warning: useLayoutEffect')) warn(...args) }
try {
  const { default: Hire } = await vite.ssrLoadModule('/src/pages/Hire.jsx')
  const render = (path) => renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] },
    h(Routes, null, h(Route, { path: '/hire/:offer?', element: h(Hire) }))))
  const directory = render('/hire')
  assert.doesNotMatch(directory, /jan-video-top/)
  assert.match(directory, /id="january-video-pack"/)
  assert.doesNotMatch(directory, /href="\/workflow"/)
  assert.match(directory, /id="hire-enquiry"/)
  for (const { key, title } of hireDestinations) {
    const path = '/hire/' + key
    assert.ok(directory.includes(`href="${path}"`), path)
    const body = render(path)
    assert.ok(body.includes('All services'), path)
    assert.match(body, /id="hire-enquiry"/, path)
    assert.ok(body.includes('<option value="'+key+'" selected="">'), path)
    assert.match(body, /name="email" type="email"/, path)
    assert.doesNotMatch(body, /clay-artifact|rounded-blob|noise-card|\p{Extended_Pictographic}|\uFE0F/u, path)
    const html = await readFile(`dist/hire/${key}.html`, 'utf8').catch(() => readFile(`dist/hire/${key}/index.html`, 'utf8'))
    assert.ok(html.includes(path), title)
  }
  const edit = render('/hire/video-editing')
  const ai = render('/hire/ai-videos')
  const packages = render('/hire/video-packages')
  for (const v of [edit, ai, packages]) {
    assert.match(v, /wa\.me\/qr\/RXOOOIDIHPHUD1/)
    assert.match(v, /january-whatsapp-qr\.png/)
    assert.doesNotMatch(v, /\+234/)
    assert.match(v, /https:\/\/t\.me\/QingTheCreator_/)
    assert.match(v, /iMessage/)
    for (const label of ['Creative Collage','Motion graphics','Ads &amp; product demos','Documentary']) assert.ok(v.includes(label), label)
    assert.equal((v.match(/class="hire-showreel-tile"/g)||[]).length, 6)

  }
  assert.doesNotMatch(edit, /kglhSvLNpjo|kmfdt33pQ9w|href="\/workflow"/)
  assert.match(edit, /\$120/)
  assert.match(edit, /\$300/)
  assert.match(edit, /\$1,200/)
  assert.doesNotMatch(edit, /\$450/)
  assert.match(ai, /\$450/)
  assert.doesNotMatch(ai.split('id="hire-enquiry"')[0], /\$120|\$300|\$1,200/)
  assert.match(packages, /\$300/)
  assert.match(packages, /\$450/)
  assert.match(render('/hire/websites'), /A business website designed for the phone/)
  for (const demo of ['fashioneditorial', 'foodcatalogue', 'hospitalityeditorial']) assert.ok(render('/hire/websites').includes('href="/'+demo+'"'), demo)
  for (const image of ['fashion','food','apartment','qutline-editorial','ai-presenter','on-my-way']) await readFile('dist/hire-proof/'+image+'.webp')
  assert.match(render('/hire/video-production'), /\$1,500/)
  console.log('All 10 Hire destinations link, prerender, and render their own offer; pricing and WhatsApp verified.')
} finally { console.error = warn; await vite.close() }
