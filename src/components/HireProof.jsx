import EditorialArrow from './EditorialArrow.jsx'

const demoNote = 'December website demo'
const web = [
  { title: 'Fashion storefront', label: demoNote, detail: 'Browse the lookbook, shop by outfit and add pieces to a bag.', href: '/fashioneditorial', image: '/hire-proof/fashion.webp' },
  { title: 'Bakery storefront', label: demoNote, detail: 'Explore the menu, open a product and build an order.', href: '/foodcatalogue', image: '/hire-proof/food.webp' },
  { title: 'Apartment & short-stay site', label: demoNote, detail: 'Browse stays, see the rooms and enquire about dates.', href: '/hospitalityeditorial', image: '/hire-proof/apartment.webp' },
  { title: 'The Dragon Universe', label: 'Client website', detail: 'An editorial website for a creative technology company.', href: 'https://www.thedragonuniverse.io/', image: '/project-thumbs/dragon-universe-interface.webp' },
]
const editorial = { title: 'Editorial talking-head edit', label: 'Edited sample', detail: 'See how paced cuts, designed type and graphics support what the speaker says.', href: 'https://youtube.com/shorts/GhFWPw7bYNU', image: '/hire-proof/qutline-editorial.webp', video: true }
const presenter = { title: 'An AI presenter, edited to post', label: 'AI production sample', detail: 'See an AI presenter go from raw footage to a finished edit.', href: 'https://www.youtube.com/watch?v=kglhSvLNpjo', image: '/hire-proof/ai-presenter.webp', video: true }
const launch = { title: 'On My Way', label: 'Product demo', detail: 'A product walkthrough built around the interface and its key interactions.', href: 'https://www.youtube.com/watch?v=5P2f8rUQMGY', image: '/hire-proof/on-my-way.webp', wide: true, video: true }
const bookie = { title: 'Bookie', label: 'Live product', detail: 'An AI receptionist for appointment-based businesses.', href: 'https://askbookie.xyz/', image: '/project-thumbs/bookie-interface.webp' }
const gi = { title: 'Gigga', label: 'Product design', detail: 'A task marketplace for students, built around posting and finding work.', href: '/products', image: '/project-thumbs/gigga-interface.webp' }
const collections = {
  'mobile-first-websites': web,
  'ai-product-development': [bookie, gi],
  'ai-business-automation': [bookie],
  'web3-content-strategy': [launch],
  'video-packages': [editorial, presenter],
  'video-editing': [editorial],
  'ai-videos': [presenter, editorial],
  'video-production': [launch, editorial],
}

export default function HireProof({ type }) {
  const items = collections[type]
  if (!items) return null
  return <section id="hire-proof" className="hire-proof" aria-labelledby="hire-proof-title">
    <div className="hire-proof-heading">
      <p className="hire-directory-eyebrow">Selected work</p>
      <h2 id="hire-proof-title">See what I make.</h2>
      {items === web && <p>Try the interactive demos or open a live client build.</p>}
    </div>
    <div className={'hire-proof-grid'+(items.length === 1 ? ' hire-proof-single' : '')}>
      {items.map(({ title, label, detail, image, href, video, wide }, i) => <article key={title} className={'hire-proof-card'+(video ? (wide ? ' hire-proof-wide' : ' hire-proof-video') : '')}>
        <a href={href} target="_blank" rel="noopener noreferrer" className="hire-proof-link">
          <div className="hire-proof-media">
            <img src={image} alt="" loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
            {video && <span className="hire-proof-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="m9 5 11 7-11 7z" /></svg></span>}
          </div>
          <div className="hire-proof-caption">
            <div><p className="hire-directory-eyebrow">{label}</p><h3>{title}</h3></div>
            <EditorialArrow />
          </div>
        </a>
        <p className="hire-proof-detail">{detail}</p>
      </article>)}
    </div>
  </section>
}
