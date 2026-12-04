import { useEffect, useMemo, useState } from 'react'
import { DEFAULT_VIDEOS, validateVideos } from '../data/workflowVideos.js'

const collage = { id: 'creative-collage', title: 'Creative Collage · AI presenter', local: true, aspect: '9:16' }
const launch = [
  { id: '5P2f8rUQMGY', title: 'On My Way · Product Demo', aspect: '16:9' },
]
const excludedPromos = new Set(['kglhSvLNpjo', 'kmfdt33pQ9w'])
const displayTitles = { GhFWPw7bYNU: 'Red Editorial · AI-powered products', 'N5M08AA-pAI': 'TakeSort · Interface walkthrough' }
const groups = [
  { key: 'qutline', name: 'Talking-head edits', flow: 'Style 01', detail: 'Editorial and collage treatments built around the speaker.' },
  { key: 'qutline-motion', name: 'Motion graphics', flow: 'Style 02', detail: 'Interface animations that make the steps easy to follow.' },
  { key: 'qutline-launch', name: 'Ads & product demos', flow: 'Style 03', detail: 'Product stories, interface demos and launch films.' },
  { key: 'vox', name: 'Documentary', flow: 'Style 04', detail: 'Narrated stories edited with visual evidence and context.' },
]
const pinnedArtwork = {
  GhFWPw7bYNU: '/hire-proof/qutline-editorial.webp',
  '5P2f8rUQMGY': '/hire-proof/on-my-way.webp',
}
const localPosters = new Set(['CdsfK2FDrzE', 'N5M08AA-pAI', 'dFaD9_hj_kk', 'kglhSvLNpjo', 'kmfdt33pQ9w', 'creative-collage'])

export function hireShowreelSamples(list = DEFAULT_VIDEOS, preferAI = false) {
  const launchIds = new Set(launch.map(v => v.id))
  const shown = new Set()
  return groups.map(group => {
    const current = Array.isArray(list[group.key]) ? list[group.key] : []
    const valid = validateVideos(current) ?? []
    const defaults = validateVideos(DEFAULT_VIDEOS[group.key] || []) || []
    let items = group.key === 'qutline-launch'
      ? [...launch, ...valid]
      : [...defaults, ...valid].filter(v => !launchIds.has(v.id))
    if (group.key === 'qutline') {
      items = preferAI ? [collage, ...items] : [...items.slice(0, 1), collage, ...items.slice(1)]
    }
    items = items.filter(v => {
      if (shown.has(v.id) || excludedPromos.has(v.id)) return false
      shown.add(v.id)
      return true
    })
    return { ...group, items: items.map(v => ({ ...v, title: displayTitles[v.id] || v.title })) }
  })
}

function Preview({ sample }) {
  const [playing, setPlaying] = useState(false)
  const poster = pinnedArtwork[sample.id] || (localPosters.has(sample.id) ? '/hire-proof/showreel/' + sample.id + '.webp' : 'https://i.ytimg.com/vi/' + sample.id + '/hqdefault.jpg')
  const frameClass = 'hire-showreel-frame' + (sample.aspect === '16:9' ? ' is-wide' : '')
  return <figure className="hire-showreel-tile">
    {sample.local
      ? <div className={frameClass}>
        {playing ? <video src="/hire-proof/showreel/creative-collage.mp4" poster={poster} controls autoPlay playsInline preload="metadata" aria-label={sample.title} />
          : <button type="button" aria-label={'Play ' + sample.title} onClick={() => setPlaying(true)}><img src={poster} alt="" loading="lazy" decoding="async" /><Play /></button>}
      </div>
      : <a className={frameClass} href={'https://www.youtube.com/watch?v=' + sample.id} target="_blank" rel="noopener noreferrer" aria-label={'Watch ' + sample.title + ' on YouTube'}><img src={poster} alt="" loading="lazy" decoding="async" /><Play /></a>}
    <figcaption>{sample.title}</figcaption>
  </figure>
}
function Play() {
  return <span className="hire-proof-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="m9 5 11 7-11 7z" /></svg></span>
}
export default function HireShowreel({ preferAI = false }) {
  const [samples, setSamples] = useState(DEFAULT_VIDEOS)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/workflow', { cache: 'no-store', signal: controller.signal }).then(r => r.ok ? r.json() : null)
      .then(data => { if (data?.videos && typeof data.videos === 'object') setSamples(data.videos) }).catch(() => {})
    return () => controller.abort()
  }, [])
  const categories = useMemo(() => hireShowreelSamples(samples, preferAI), [samples, preferAI])
  return <section id="hire-proof" className="hire-proof hire-showreel" aria-labelledby="hire-proof-title">
    <div className="hire-proof-heading">
      <p className="hire-directory-eyebrow">Selected work</p>
      <h2 id="hire-proof-title">See what I make.</h2>
      <p>Watch finished videos in different editing styles.</p>
    </div>
    {categories.map(({ key, name, flow, detail, items }, index) => <details open={index === 0 ? true : undefined} className="hire-showreel-group" key={key}>
      <summary><div><span className="hire-directory-eyebrow">{flow}</span><h3>{name}</h3></div><span className="hire-showreel-count">{items.length} {items.length === 1 ? 'video' : 'videos'}</span></summary>
      <p>{detail}</p>
      <div className="hire-showreel-grid">{items.map(sample => <Preview key={sample.id} sample={sample} />)}</div>
    </details>)}
  </section>
}
