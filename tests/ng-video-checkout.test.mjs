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

const liveOrigin='https://www.qingthecreator.xyz'
const liveEnv={...env,VERCEL_ENV:'production',PAYSTACK_LIVE_API_KEY:'sk_live_fixture_not_real'}
const liveHeaders={host:'www.qingthecreator.xyz',origin:liveOrigin}
async function startLive(opts={}){
  let sent
  const checkout=await processNgVideoCheckout({env:liveEnv,headers:liveHeaders,method:'POST',body:{sku:'edit',email:'qa@example.com',amount:1},fetchImpl:async(url,opt)=>{
    assert.equal(opt.headers.Authorization,'Bearer '+liveEnv.PAYSTACK_LIVE_API_KEY)
    sent=JSON.parse(opt.body)
    return json({status:true,data:{reference:sent.reference,authorization_url:'https://checkout.paystack.com/testfixture'}})
  },...opts})
  return {checkout,sent}
}
test('live orders use exact canonical origin, server catalogue, signed kobo and merchant reconciliation metadata',async()=>{
  const {checkout,sent}=await startLive()
  assert.equal(checkout.body.mode,'live')
  assert.match(sent.reference,/^ngvl-edit-30000000-12-[a-f0-9]{32}-[a-f0-9]{32}$/)
  assert.equal(sent.amount,30000000)
  assert.equal(sent.callback_url,liveOrigin+'/hire/video-packages-ng')
  assert.equal(sent.currency,'NGN')
  assert.equal(sent.metadata.video_count,12)
  assert.equal(sent.metadata.term,'3 months')
  assert.equal(sent.metadata.product,'qing-ng-video-live-v1')
  assert.equal(sent.metadata.custom_fields.length,2)
})
test('live rejects noncanonical host, cross-origin POST and wrong key before calling provider',async()=>{
  const mock=()=>assert.fail('must not call provider')
  const cases=[
    [{headers:{host:'example.vercel.app',origin:liveOrigin}},404],
    [{headers:{host:liveHeaders.host,origin:'https://other.example'}},403],
    [{env:{...liveEnv,PAYSTACK_LIVE_API_KEY:env.PAYSTACK_TEST_API_KEY}},503]
  ]
  for(const [patch,status] of cases) {
    assert.equal((await startLive({...patch,fetchImpl:mock})).checkout.status,status)
  }
})
test('live confirmation excludes sandbox, mismatches, pending and reversed payments; response is not a fulfillment write',async()=>{
  const {sent}=await startLive()
  const data={status:'success',amount:sent.amount,currency:'NGN',domain:'live',reference:sent.reference,metadata:JSON.stringify(sent.metadata),customer:{email:'qa@example.com'}}
  const verify=(patch={},ref=sent.reference,envPatch={})=>processNgVideoCheckout({
    env:{...liveEnv,...envPatch},headers:liveHeaders,method:'GET',query:{reference:ref},fetchImpl:async(url,opt)=>{
      assert.equal(url,'https://api.paystack.co/transaction/verify/'+ref)
      assert.equal(opt.method,undefined)
      return json({status:true,data:{...data,...patch}})
    }
  })
  const paid={paid:true,mode:'live',reference:sent.reference,sku:'edit',amount:300000,count:12}
  assert.deepEqual((await verify()).body,paid)
  assert.deepEqual((await verify()).body,paid)
  for(const patch of [{domain:'test'},{currency:'USD'},{amount:1},{reference:'other'},{metadata:{...sent.metadata,video_count:9}}]){
    assert.equal((await verify(patch)).status,409)
  }
  for(const status of ['pending','failed','reversed'])assert.deepEqual((await verify({status})).body,{paid:false,mode:'live'})
  assert.equal((await verify({},sent.reference.replace('-30000000-','-100-'))).status,400)
  assert.equal((await verify({},(await init()).sent.reference)).status,400)
  assert.equal((await verify({},sent.reference,{VERCEL_ENV:'preview'})).status,400)
})

test('pass-fees is accepted only when the attested base and exact fee reconcile in both modes',async()=>{
  for(const testMode of [true,false]){
    const {sent}=testMode?await init('edit'):await startLive()
    const t={status:'success',amount:30200000,currency:'NGN',domain:testMode?'test':'live',reference:sent.reference,metadata:sent.metadata,requested_amount:30000000,fees:200000}
    const verify=(patch={})=>processNgVideoCheckout({
      env:testMode?env:liveEnv,headers:testMode?undefined:liveHeaders,method:'GET',query:{reference:sent.reference},
      fetchImpl:async()=>json({status:true,data:{...t,...patch}})
    })
    const receipt=await verify()
    assert.equal(receipt.body.paid,true)
    assert.equal(receipt.body.amount,300000)
    assert.equal(receipt.body.chargedKobo,30200000)
    assert.equal(receipt.body.customerFeeKobo,200000)
    for(const patch of [
      {requested_amount:undefined},{requested_amount:30200000},{fees:199999},{fees:0},{fees:-1},
      {fees:200000.1},{fees:'200000'},{amount:30200001},{amount:29999999}
    ]) assert.equal((await verify(patch)).status,409)
    assert.equal((await verify({amount:30000000,fees:200000})).body.customerFeeKobo,undefined)
    assert.deepEqual((await verify({status:'pending'})).body,{paid:false,mode:testMode?'test':'live'})
  }
})
