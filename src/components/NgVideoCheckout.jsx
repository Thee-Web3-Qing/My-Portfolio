import {useEffect,useRef,useState} from 'react'
import {NG_VIDEO_API,NG_VIDEO_WHATSAPP,formatNaira,getNgVideoPackage} from '../data/ngVideoPackages.js'

// Vite sets this from Vercel's build environment; the API independently enforces mode and origin.
export const ngVideoLive = typeof __NG_VIDEO_LIVE__ !== 'undefined' && __NG_VIDEO_LIVE__
const expectedMode = ngVideoLive ? 'live' : 'test'

export default function NgVideoCheckout({reference}){
  const [state,setState]=useState({status:'checking'})
  const [attempt,retry]=useState(0)
  const [copied,setCopied]=useState(false)
  const [copyError,setCopyError]=useState(false)

  useEffect(()=>{
    if(!reference)return undefined
    let active=true
    const controller=new AbortController()
    setState({status:'checking'})
    fetch(NG_VIDEO_API+'?reference='+encodeURIComponent(reference),{signal:controller.signal,cache:'no-store'})
      .then(async (r)=>{
        const data=await r.json()
        if(!active)return
        if(!r.ok){setState({status:'error',error:data.error||'Could not verify payment.'});return}
        if(data.mode!==expectedMode){setState({status:'error',error:'The payment environment does not match this page.'});return}
        if(!data.paid){setState({status:'pending'});return}
        const plan=getNgVideoPackage(data.sku)
        const count=ngVideoLive?data.count:plan?.count
        if(data.reference!==reference||!plan||!Number.isSafeInteger(data.amount)||data.amount<1||!Number.isSafeInteger(count)||count<1||(!ngVideoLive&&plan.amount!==data.amount)){
          setState({status:'error',error:'This payment does not match a package.'});return
        }
        const extraFee = data.customerFeeKobo
        const gross = data.chargedKobo
        if((extraFee!==undefined||gross!==undefined)&&(!Number.isSafeInteger(extraFee)||extraFee<1||!Number.isSafeInteger(gross)||gross!==data.amount*100+extraFee)){
          setState({status:'error',error:'The payment total could not be confirmed.'});return
        }
        setState({status:'confirmed',plan:{...plan,amount:data.amount,count},reference:data.reference,extraFee,gross})
      }).catch(()=>{if(active)setState({status:'error',error:'Could not check payment. Please try again.'})})
    return ()=>{active=false;controller.abort()}
  },[reference,attempt])

  if(!reference)return null
  const recorded=state.status==='confirmed'
  const packageType=state.plan?.key==='ai'?'AI video + editing':'editing'
  const message=recorded
    ? ngVideoLive
      ? `Hi Qing! I paid ${formatNaira(state.plan.amount)} for the ${state.plan.term} ${packageType} package (${state.plan.count} videos). My Paystack reference is ${state.reference}. I’d like to get started.`
      : `TEST ONLY — no real payment. I tested the ${state.plan.term} ${packageType} package (${state.plan.count} videos), ${formatNaira(state.plan.amount)}. Paystack test reference: ${state.reference}.`
    : ''
  async function copy(){
    try{await navigator.clipboard.writeText(message);setCopied(true);setCopyError(false)}
    catch{setCopied(false);setCopyError(true)}
  }
  return <section className="jan-video-options" id="ng-video-confirmation" aria-labelledby="ng-video-confirmation-title">
    <div className="jan-video-section-label"><h2 id="ng-video-confirmation-title">{recorded?(ngVideoLive?'Payment confirmed':'Test payment confirmed'):(ngVideoLive?'Check your payment':'Check your test payment')}</h2></div>
    <article className="jan-video-plan">
      <div aria-live="polite">
        {state.status==='checking'&&<p>{ngVideoLive?'Verifying payment with Paystack…':'Checking Paystack test mode…'}</p>}
        {state.status==='error'&&<p>{state.error}</p>}
        {state.status==='pending'&&<p>{ngVideoLive?'Your payment isn’t confirmed yet. If you just paid, check again before starting another payment.':'The test payment isn’t confirmed yet.'}</p>}
      </div>
      {recorded&&<>
        <p><strong>{state.plan.label} · {state.plan.term} · {formatNaira(state.plan.amount)}</strong></p>
        {state.extraFee!==undefined&&<p>{ngVideoLive?'Total paid':'Test total'}: {formatNaira(state.gross/100)} (includes a {formatNaira(state.extraFee/100)} Paystack processing fee).</p>}
        <p>{ngVideoLive?'Copy your payment details, open WhatsApp and paste them to start your project. Nothing is sent automatically.':'Preview only. No money was collected. Copy the test details to see how the WhatsApp handoff works; no message is sent automatically.'}</p>
        <label htmlFor="ng-video-test-details">{ngVideoLive?'Payment details to copy':'Test details to copy'}</label>
        <textarea id="ng-video-test-details" readOnly value={message} rows={4} style={{display:'block',width:'100%',marginBlock:'8px'}}/>
        <div className="hire-service-actions">
          <button type="button" className="hire-action" onClick={copy}>{copied?'Copied':ngVideoLive?'Copy payment details':'Copy test details'}</button>
          <a className="hire-text-action" href={NG_VIDEO_WHATSAPP} target="_blank" rel="noopener noreferrer">Open business WhatsApp</a>
        </div>
        {ngVideoLive&&<a href={NG_VIDEO_WHATSAPP} target="_blank" rel="noopener noreferrer" aria-label="Open Qing’s business WhatsApp from the QR code">
          <img src="/images/january-whatsapp-qr.png" width="116" height="116" loading="lazy" alt="QR code for Qing’s business WhatsApp"/>
        </a>}
        {copyError&&<p role="status">Copy the message from the text box, then open WhatsApp.</p>}
      </>}
      {(state.status==='error'||state.status==='pending')&&<button type="button" className="hire-action" onClick={()=>retry(n=>n+1)}>Check again</button>}
    </article>
  </section>
}

export function NgVideoBuy({plan}){
  const [open,setOpen]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const emailRef=useRef(null)
  useEffect(()=>{if(open)emailRef.current?.focus()},[open])
  async function pay(e){
    e.preventDefault()
    if(busy)return
    setBusy(true)
    setError('')
    try{
      const r=await fetch(NG_VIDEO_API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sku:plan.key,email:emailRef.current.value})})
      const data=await r.json()
      if(!r.ok)throw new Error(data.error||'Could not start checkout.')
      const checkout=new URL(data.authorization_url)
      if(data.mode!==expectedMode||checkout.origin!=='https://checkout.paystack.com')throw new Error('This checkout does not match the page environment.')
      window.location.assign(checkout.href)
    }catch(e){setError(e.message||'Try again.');setBusy(false)}
  }
  return <div className="ng-video-buy">
    {!open?<button type="button" className="hire-action" onClick={()=>setOpen(true)}>{ngVideoLive?'Pay with Paystack':'Test checkout'}</button>:(
      <form onSubmit={pay}>
        <p>Paystack may add a processing fee; the exact total is shown before you pay.</p>
        <label htmlFor={'ng-checkout-'+plan.key}>{ngVideoLive?'Email for your Paystack receipt':'Email for this test checkout'}</label>
        <input ref={emailRef} id={'ng-checkout-'+plan.key} type="email" required maxLength={160} autoComplete={ngVideoLive?"email":"off"}
          placeholder={ngVideoLive?"you@example.com":"test@example.com"} style={{display:'block',width:'100%',marginBlock:'8px'}}/>
        <button type="submit" className="hire-action" disabled={busy}>{busy?'Opening Paystack…':ngVideoLive?'Continue to Paystack':'Continue to Paystack test'}</button>
        {error&&<p role="alert">{error}</p>}
      </form>
    )}
  </div>
}
