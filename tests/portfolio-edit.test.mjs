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
