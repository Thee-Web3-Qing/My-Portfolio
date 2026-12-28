import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cutPlan,parseSrt,STYLES} from '../src/edit/settings.js'
import editArtwork from '../api/_lib/editArtwork.js'

test('caption reader accepts SRT and VTT, normalizes captions and rejects invalid cues',()=>{
 const file='1\r\n00:00:01,250 --> 00:00:03,500\r\n<i>Hello</i> there.\r\nGeneral Kenobi.\r\n\r\n00:07.000 --> 00:08.100 align:start\r\nSecond cue.\r\n\r\n00:09.000 --> 00:08.000\r\nInvalid.'
 assert.deepEqual(parseSrt(file),[{start:1.25,end:3.5,text:'Hello there. General Kenobi.'},{start:7,end:8.1,text:'Second cue.'}])
})
test('trimming preserves caption words and Startup can preserve the entire clip',()=>{
 const cues=[{start:1,end:2},{start:2.4,end:3},{start:5,end:7}]
 const plan=cutPlan(cues,6.9,true)
 assert.equal(plan.length,2)
 assert.deepEqual(plan.map(pair=>pair.map(x=>+x.toFixed(2))),[[.8,3.22],[4.8,6.9]])
 assert.deepEqual(cutPlan(cues,6.9,false),[[0,6.9]])
 assert.equal(new Set(STYLES.map(s=>s.id)).size,3)
})
test('artwork endpoint fails closed when disabled and rejects incorrect invites before a database call',async()=>{
 let code,body
 const res={setHeader(){},status(v){code=v;return this},json(v){body=v;return this}}
 const cfg=['QUTLINE_OPENAI_API_KEY','QUTLINE_ART_INVITE','DATABASE_URL']
 const old=cfg.map(k=>process.env[k])
 try{
  cfg.forEach(k=>delete process.env[k])
  await editArtwork({method:'GET'},res)
  assert.equal(code,200);assert.deepEqual(body,{available:false})
  await editArtwork({method:'POST'},res);assert.equal(code,503)
  cfg.forEach((k,i)=>process.env[k]='example-configuration-value-'+i)
  await editArtwork({method:'POST',body:{invite:'invalid',brief:'A blue square',preset:'collage'}},res);assert.equal(code,403)
  await editArtwork({method:'POST',body:{invite:process.env.QUTLINE_ART_INVITE,brief:'A blue square',preset:'constructor'}},res);assert.equal(code,400)
 }finally{cfg.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i]})}
})

import paidEdit, {matchesPayment,QUTLINE_PRICE_MINOR} from '../api/_lib/paidEdit.js'
import {sanitizeSettings} from '../server/qutline/validate.mjs'

test('per-video payment accepts exact verified NGN amount plus a valid provider fee only',()=>{
 assert.equal(QUTLINE_PRICE_MINOR,3000000)
 const order={reference:'QEDIT-sample',environment:'live',amount_kobo:QUTLINE_PRICE_MINOR,currency:'NGN',email:'buyer@example.com'}
 const tx={status:'success',reference:order.reference,domain:'live',amount:QUTLINE_PRICE_MINOR,currency:'NGN',customer:{email:order.email},metadata:{product:'qutline-single-edit'}}
 assert.equal(matchesPayment(tx,order),true)
 assert.equal(matchesPayment({...tx,amount:QUTLINE_PRICE_MINOR+5000,requested_amount:QUTLINE_PRICE_MINOR,fees:5000},order),true)
 for(const change of [{status:'failed'},{domain:'test'},{currency:'USD'},{reference:'another-order'},{amount:2000},{metadata:{product:'qing-workflow'}},{customer:{email:'other@example.com'}}]){
  assert.equal(matchesPayment({...tx,...change},order),false)
 }
})

test('checkout is off without the explicit live switch and renderer config',async()=>{
 const result={};const response={setHeader(){},status(v){result.code=v;return this},json(v){result.body=v;return this}}
 const oldRef=process.env.VERCEL_GIT_COMMIT_REF
 try{
  process.env.VERCEL_GIT_COMMIT_REF='ordinary-preview'
  await paidEdit({method:'GET',headers:{host:'invalid.local'}},response)
  assert.deepEqual(result,{code:200,body:{available:false,amountMinor:3000000,currency:'NGN'}})
  await paidEdit({method:'POST',headers:{host:'invalid.local'},body:{action:'start'}},response)
  assert.equal(result.code,503)
 }finally{if(oldRef===undefined)delete process.env.VERCEL_GIT_COMMIT_REF;else process.env.VERCEL_GIT_COMMIT_REF=oldRef}
})

test('renderer accepts local raster assets and safe presets only',()=>{
 const s=sanitizeSettings({look:{id:'startup',accent:'#aa4455',font:'Georgia',emphasis:'url(https://test.invalid)'},cues:[{start:0,end:1,text:'Caption'}],assets:[{id:'spark',at:2},{at:1,data:'https://test.invalid/source.png'}],trim:true})
 assert.equal(s.look.accent,'#aa4455')
 assert.equal(s.look.font,'Georgia')
 assert.equal(s.look.emphasis,'Courier New')
 assert.equal(s.trim,false)
 assert.equal(s.assets.length,1)
 assert.equal(s.assets[0].symbol,'✦')
})

import {getEditSamples} from '../api/_lib/editSamples.js'
import {sanitizeStandardOrder} from '../server/qutline/validate.mjs'
test('private reel links are isolated to the intended preview branch',()=>{
 const config=JSON.stringify({'scene-warm':'https://drive.google.com/file/d/owner-file/view'})
 const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'qutline-edit-studio',QUTLINE_PREVIEW_REELS:config}
 assert.match(getEditSamples(env)[0].url,/owner-file/)
 assert.equal(getEditSamples({...env,VERCEL_GIT_COMMIT_REF:'main'})[0].url,null)
 assert.equal(getEditSamples({...env,VERCEL_ENV:'production',QUTLINE_PUBLIC_REELS:config})[0].url,null)
 assert.match(getEditSamples({VERCEL_ENV:'production',QUTLINE_PUBLIC_REELS:JSON.stringify({'scene-warm':'https://www.youtube.com/shorts/example'})})[0].url,/youtube.com/)
})
test('a standard order uses the purchased sample, not browser-side custom styling or assets',()=>{
 const payload={look:{id:'collage',ink:'#000000'},assets:[{id:'stamp',at:0}],cues:[{start:0,end:4,text:'My video editing tool'}],trim:true}
 const a=sanitizeStandardOrder(payload,'scene-warm')
 assert.equal(a.look.sample,'scene-warm');assert.equal(a.look.ink,'#fff0df')
 assert.equal(a.look.entrance,'type');assert.equal(a.assets[0].symbol,'✦')
 assert.equal(a.trim,false)
 const b=sanitizeStandardOrder(payload,'piggy-blue')
 assert.equal(b.look.entrance,'rise');assert.notEqual(b.look.font,b.look.emphasis)
 assert.throws(()=>sanitizeStandardOrder(payload,'custom'))
})

test('sample API labels describe edits without using client names',()=>{
 const expected=['Warm Product Editorial','Cobalt Milestone Editorial','Green Founder Editorial','Route-led Editorial']
 const samples=getEditSamples({})
 assert.deepEqual(samples.map(s=>s.name),expected)
 assert.deepEqual(samples.map(s=>s.label),expected)
})

test('browser-proof preview cannot initialize checkout or deliver a paid order',async()=>{
 const keys=['VERCEL_ENV','VERCEL_GIT_COMMIT_REF']
 const old=keys.map(k=>process.env[k])
 const result={};const res={setHeader(){},status(v){result.code=v;return this},json(v){result.body=v;return this}}
 try{
  process.env.VERCEL_ENV='preview';process.env.VERCEL_GIT_COMMIT_REF='qutline-browser-proof'
  await paidEdit({method:'GET'},res)
  assert.deepEqual(result,{code:200,body:{available:false,amountMinor:3000000,currency:'NGN',localDemo:true}})
  for(const action of ['start','verify','delivery']){
   await paidEdit({method:'POST',body:{action}},res);assert.equal(result.code,503)
  }
  process.env.VERCEL_ENV='production'
  await paidEdit({method:'GET'},res);assert.deepEqual(result,{code:200,body:{available:false,amountMinor:3000000,currency:'NGN'}})
  await paidEdit({method:'POST',body:{action:'start'}},res);assert.equal(result.code,503)
 }finally{keys.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i]})}
})
