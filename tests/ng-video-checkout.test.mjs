import test from 'node:test'
import assert from 'node:assert/strict'
import {processNgVideoCheckout} from '../api/_lib/ngVideoCheckout.js'
const env={VERCEL_ENV:'preview',PAYSTACK_TEST_API_KEY:'sk_test_fixture_not_real',VERCEL_URL:'fixture.vercel.app',VERCEL_BRANCH_URL:'fixture-branch.vercel.app'}
const json=(data,ok=true)=>({ok,json:async()=>data})
async function init(sku='edit'){
  let sent
  const checkout=await processNgVideoCheckout({env,method:'POST',body:{email:'qa@example.com',sku},fetchImpl:async(url,opt)=>{
    assert.equal(url,'https://api.paystack.co/transaction/initialize')
    sent=JSON.parse(opt.body)
    return json({status:true,data:{reference:sent.reference,authorization_url:'https://checkout.paystack.com/test'}})
  }})
  return {checkout,sent}
}
test('all approved packages initialize as naira kobo, use the preview callback, and carry no PII in the reference',async()=>{
  for(const [sku,amount] of Object.entries({starter:12000000,edit:30000000,six:60000000,retainer:120000000,ai:45000000})){
    const {checkout,sent}=await init(sku)
    assert.equal(checkout.status,200)
    assert.equal(sent.amount,amount)
    assert.equal(sent.currency,'NGN')
    assert.equal(sent.callback_url,'https://fixture.vercel.app/hire/video-packages-ng')
    assert.match(sent.reference,new RegExp('^ngvideo-'+sku+'-[a-f0-9]{32}-[a-f0-9]{32}$'))
    assert.equal(sent.metadata.sku,sku)
    assert.equal(checkout.body.mode,'test')
  }
})
test('amount from requester is ignored and unsupported SKU rejected before provider call',async()=>{
  const out=await processNgVideoCheckout({env,method:'POST',body:{sku:'invalid',email:'qa@example.com',amount:1},fetchImpl:()=>{throw new Error('must not call')}})
  assert.equal(out.status,400)
})
test('live or unsupported environments never reach Paystack',async()=>{
  for(const fixture of [{...env,VERCEL_ENV:'production'},{...env,PAYSTACK_TEST_API_KEY:'sk_live_fixture'},{...env,VERCEL_URL:'untrusted.example'}]){
    const a=await processNgVideoCheckout({env:fixture,method:'POST',body:{sku:'ai',email:'qa@example.com'},fetchImpl:()=>{throw new Error('must not call')}})
    assert.ok([404,503].includes(a.status))
  }
})
test('only the exact signed, successful test transaction confirms; no customer details returned',async()=>{
  const {sent}=await init('ai')
  const t={reference:sent.reference,currency:'NGN',domain:'test',status:'success',amount:sent.amount,metadata:sent.metadata,customer:{email:'qa@example.com'}}
  const verify=(patch={},ref=sent.reference)=>processNgVideoCheckout({env,method:'GET',query:{reference:ref},fetchImpl:async(url)=>{
    assert.equal(url,'https://api.paystack.co/transaction/verify/'+ref)
    return json({status:true,data:{...t,...patch}})
  }})
  const good=await verify()
  assert.deepEqual(good.body,{paid:true,mode:'test',sku:'ai',reference:sent.reference,amount:450000})
  for(const patch of [{amount:1},{domain:'live'},{currency:'USD'},{reference:'other'},{metadata:{}}])assert.equal((await verify(patch)).status,409)
  for(const status of ['ongoing','pending','failed','reversed'])assert.deepEqual((await verify({status})).body,{paid:false,mode:'test'})
  assert.equal((await verify({},sent.reference.replace('-ai-','-edit-'))).status,400)
})
