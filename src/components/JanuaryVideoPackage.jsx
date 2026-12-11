import HireDirectContact from './HireDirectContact.jsx'
import EditorialArrow from './EditorialArrow.jsx'
import './JanuaryVideoPackage.css'
import {NG_VIDEO_WHATSAPP,NG_VIDEO_PACKAGES,formatNaira} from '../data/ngVideoPackages.js'
import NgVideoCheckout,{NgVideoBuy,ngVideoLive} from './NgVideoCheckout.jsx'

const WHATSAPP_URL = NG_VIDEO_WHATSAPP

const packages = [
  {
    key: 'starter',
    label: 'Monthly editing starter',
    price: '$120',
    period: '/ month',
    volume: '4 finished videos',
    description: 'Start with four edits a month from the footage you send. Each finished video is up to 60 seconds.',
  },
  {
    key: 'edit',
    label: 'You film. I edit.',
    price: '$300',
    volume: '12 finished videos',
    description: 'Send your raw talking-head clips. I’ll tighten the delivery, clean up the audio, and add captions, visuals and motion that fit your brand.',
  },
  {
    key: 'ai',
    label: 'AI video + editing',
    price: '$450',
    volume: '12 finished videos',
    description: 'Send your scripts. I’ll create the AI talking-head videos and edit them from start to finish. No filming needed.',
  },
  {
    key: 'retainer',
    label: 'Annual editing retainer',
    price: '$1,200',
    period: '/ year',
    volume: '52 videos, one per week',
    description: 'Send your footage throughout the year. You get four more videos than four 12-video packs, with each finished edit up to 60 seconds.',
  },
]

const focus = {
  edit: {
    title: 'Send your footage.',
    accent: 'I’ll edit it.',
    header: 'Video editing',
    intro: 'Send your raw clips and get short videos ready to post. I tighten the delivery, clean up the audio, and add captions, motion and visuals that suit your brand.',
    kicker: '12-video editing pack',
    price: '$300',
    note: '12 edits from footage you supply. Monthly and yearly options below.',
    keys: ['edit', 'starter', 'retainer'],
  },
  ai: {
    title: 'AI talking-head videos.',
    accent: 'No filming needed.',
    header: 'AI video creation + editing',
    intro: 'Send your scripts and I’ll create and edit the AI talking-head videos for you. You get 12 ready-to-post videos, each up to 60 seconds.',
    kicker: 'AI production + editing',
    price: '$450',
    note: '12 ready-to-post videos. No filming.',
    keys: ['ai'],
  },
}

const nigeriaPackages = NG_VIDEO_PACKAGES.map(plan=>({
  ...packages.find(p=>p.key===plan.key),
  ...plan,
  price:formatNaira(plan.amount),
  period:plan.term,
  volume:plan.key==='retainer'?'52 videos, one per week':plan.count+' finished videos',
  ...(plan.key==='six'?{description:'Send your footage across six months for 24 edited, captioned short videos of up to 60 seconds.'}:{}),
}))

export default function JanuaryVideoPackage({ variant = 'all', proof = null, nigeria = false, reference = null }) {
  const offer = focus[variant]
  const shownPackages = offer ? offer.keys.map((key) => packages.find((plan) => plan.key === key)) : nigeria ? nigeriaPackages : packages
  const deliveryInput = variant === 'edit' ? 'Send your footage.' : variant === 'ai' ? 'Send your scripts.' : 'Share your footage or scripts.'
  return (
    <section className={nigeria?'jan-video jan-video-ng':'jan-video'} id="january-video-pack" aria-labelledby="jan-video-title">
      <div className="jan-video-inner">
        <div className="jan-video-top">
          <div className="jan-video-lead">
            <p className="jan-video-kicker"><span /> {offer?.header || (nigeria?'January 2027 · Nigeria':'January 2027 · Video packages')}</p>
            <h1 id="jan-video-title">{offer?.title || 'Build your brand.'} <em>{offer?.accent || 'Post consistently.'}</em></h1>
            <p>{offer?.intro || 'Building a personal brand or keeping your business visible? Get polished short-form videos you can post every week. The 12-video pack covers three months, with each finished video up to 60 seconds.'}</p>
            <p className="jan-video-quick-price"><strong>{offer?.price || (nigeria?'₦300,000 editing / ₦450,000 AI creation + editing':'$300 editing / $450 AI creation + editing')}</strong><span>{offer ? ' USD · 12 videos' : ' · 12 videos'}</span></p>
            <p>For businesses, agencies, creatives, educators and mentors. Use the videos to teach, share your work, promote an offer or announce something new.</p>
            {nigeria&&<div role="note">
              <p>{ngVideoLive?'Pay once in naira for the package you choose. No auto-renewal.':'Paystack test preview. No real payment is taken.'}</p>
              <p>Paystack may add a processing fee; the exact total is shown before you pay.</p>
            </div>}
            <div className="hire-service-actions"><a className="hire-action" href={nigeria?'#ng-video-plans':'#hire-enquiry'}>{nigeria?'Choose a package':'Enquire about a package'} <EditorialArrow /></a><a className="hire-text-action" href="#hire-proof">Watch the edits <EditorialArrow /></a></div>
            {!nigeria&&<HireDirectContact whatsapp={WHATSAPP_URL} />}
          </div>
          <aside className="jan-video-preview" aria-label="Editing examples">
            <a href="#hire-proof" className="jan-video-preview-link">
              <div className="jan-video-preview-images">
                <img src="/hire-proof/qutline-editorial.webp" width="460" height="818" alt="Red Editorial example" />
                <img src="/hire-proof/showreel/creative-collage.webp" width="432" height="768" alt="Creative Collage example" />
              </div>
              <span>Red Editorial / Creative Collage <EditorialArrow /></span>
            </a>
          </aside>
        </div>
        {nigeria&&<NgVideoCheckout reference={reference} />}
        {proof}
        <div className="jan-video-options" id={nigeria?'ng-video-plans':undefined}>
          <div className="jan-video-section-label"><span>01</span><h2>Choose your package</h2></div>
          <div className="jan-video-grid">
            {shownPackages.map((plan) => {
              const {key, label, price, period, volume, description}=plan
              return (
              <article key={key} className={key === 'ai' ? 'jan-video-plan jan-video-plan-featured' : 'jan-video-plan'}>
                <h3>{label}</h3>
                <p className="jan-video-plan-price">{price}<small>{period && ` ${period}`}</small></p>
                <strong>{volume}</strong>
                <p>{description}</p>
                {nigeria&&<NgVideoBuy plan={plan} />}
              </article>
            )})}
          </div>
        </div>
        <div className="jan-video-process">
          <div className="jan-video-section-label"><span>02</span><h2>How it works</h2></div>
          <ol>
            <li><strong>Tell me what you’re working on.</strong><span>{nigeria?'Choose your package, then use the confirmed checkout details to start a WhatsApp chat about your goals and timeline.':'Send an enquiry with your goals, audience and the package you want. If you have a deadline, include it.'}</span></li>
            <li><strong>{deliveryInput}</strong><span>Send your brand assets and examples you like so the edits look and feel like your brand.</span></li>
            <li><strong>Get videos ready to post.</strong><span>We’ll agree your delivery dates and send edited, captioned videos for your posting calendar.</span></li>
          </ol>
        </div>
        {!nigeria&&<div className="jan-video-contact jan-video-contact-end">
          <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" aria-label="Open business WhatsApp for @qingthecreator_">
            <img src="/images/january-whatsapp-qr.png" width="116" height="116" loading="lazy" alt="QR code for Qing’s business WhatsApp" />
          </a>
          <div><strong>@qingthecreator_</strong><span>Prefer WhatsApp? Scan the code or tap it to chat.</span></div>
        </div>}
      </div>
    </section>
  )
}
