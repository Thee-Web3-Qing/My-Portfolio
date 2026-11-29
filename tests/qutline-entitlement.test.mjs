import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {buildBridge} from '../api/_lib/qutline/core.mjs';
import {postgresStore} from '../api/_lib/qutline/store.mjs';
import {makeHandlers} from '../api/_lib/qutline/handler.mjs';

test('real PostgreSQL, checkout fixtures, OTP, signed access, quotas, replay and revocation',async(t)=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec(`CREATE TABLE public.workflow_orders (reference text PRIMARY KEY, product text, environment text, status text, paid_at timestamptz, configuration jsonb, customer_email text);`);
  await db.exec(await readFile(new URL('../migrations/20261129_qutline_entitlements.sql',import.meta.url),'utf8'));
  const emails=[];
  let now=Date.parse('2026-11-29T17:00:00Z');
  const tokenSecret='exampleToken-3456789012345678901234567890';
  const bridge=buildBridge({store:postgresStore(db.query.bind(db)), now:()=>now, authSecret:'exampleAuth-34567890123456789012345678901',tokenSecret, deliverOtp:async x=>emails.push(x),limits:{dailyJobs:2}});
  const siteOrigin='https://www.qingthecreator.xyz',consumeKey='exampleConsume-34567890123456789012345678901';
  const handlers=makeHandlers({bridge,siteOrigin,consumeKey,clientIp:req=>req.headers['x-vercel-forwarded-for']});
  const run=async(method,body={},headers={},verb='POST')=>{
    const out={headers:{}};
    const req={method:verb,headers:{origin:siteOrigin,'content-type':'application/json','x-vercel-forwarded-for':'192.0.2.10',...headers},body};
    await handlers[method](req,{setHeader(k,v){out.headers[k]=v;},status(s){out.status=s;return this;},json(x){out.body=x;}});
    return out;
  };
  const seed=async(ref,email,ids,status='paid',environment='live',product='qing-workflow')=>{
    await db.query('INSERT INTO workflow_orders VALUES($1,$2,$3,$4,$5,$6,$7)',[ref,product,environment,status,status==='paid'? new Date(now):null,{workflow_ids:ids},email]);
  };
  await seed('QWORK-pending','pending@example.test',['qutline'],'pending');
  await seed('QWORK-test','test@example.test',['qutline'],'paid','test');
  await seed('QWORK-motion','motion@example.test',['qutline-motion','qutline-launch']);
  await seed('QWORK-malformed','malformed@example.test','qutline');
  await seed('QWORK-wrong-product','wrongproduct@example.test',['qutline'],'paid','live','qing-class');
  await seed('QWORK-buyer','BUYER@example.test',['qutline','qutline-motion']);
  await seed('QWORK-other','other@example.test',['qutline']);
  for (const local of ['pending','test','motion','malformed','wrongproduct','unlisted']) {
    const r=await run('start',{email:local+'@example.test'});
    assert.equal(r.status,200);
    assert.match(r.body.challenge,/^[a-f\d-]{36}$/);
  }
  assert.equal(emails.length,0);
  assert.equal((await run('start',{email:'buyer@example.test'},{origin:'https://elsewhere.test'})).status,403);
  assert.equal((await run('start',{}, {},'GET')).status,405);
  assert.equal((await run('start',{})).status,400);
  assert.equal((await run('token')).status,401);
  const started=await run('start',{email:' Buyer@example.test '});
  assert.equal(started.status,200);
  const {challenge}=started.body, {code}=emails.at(-1);
  assert.equal(emails.at(-1).email,'buyer@example.test');
  const bad=code==='123456'?'123457':'123456';
  assert.equal((await run('verify',{challenge,email:'buyer@example.test',code:bad})).status,401);
  assert.equal((await run('verify',{challenge,email:'other@example.test',code})).status,401);
  const verifications=await Promise.all([run('verify',{challenge,email:'buyer@example.test',code}), run('verify',{challenge,email:'buyer@example.test',code})]);
  assert.deepEqual(verifications.map(x=>x.status).sort(),[200,401]);
  const setCookie=verifications.find(x=>x.status===200).headers['Set-Cookie'];
  assert.match(setCookie,/; Path=\/; Secure; HttpOnly; SameSite=Strict/);
  const cookie=setCookie.split(';')[0];
  const issued=await Promise.all([run('token',{}, {cookie}),run('token',{}, {cookie}),run('token',{}, {cookie})]);
  assert.deepEqual(issued.map(x=>x.status).sort(),[200,200,429]);
  const [a,b]=issued.filter(x=>x.status===200);
  const [header,claims,sig]=a.body.access_token.split('.');
  const contents=JSON.parse(Buffer.from(claims,'base64url'));
  assert.deepEqual(JSON.parse(Buffer.from(header,'base64url')),{alg:'HS256',typ:'JWT'});
  assert.equal(sig,createHmac('sha256',tokenSecret).update(header+'.'+claims).digest('base64url'));
  assert.equal(contents.iss,'qutline-portfolio');
  assert.equal(contents.aud,'qutline-transcription');
  assert.equal(contents.scope,'qutline:transcribe');
  assert.equal(contents.exp-contents.iat,300);
  assert.equal(contents.nbf,contents.iat);
  assert.match(contents.sub,/^[\w-]{43}$/);
  assert.ok(!JSON.stringify(contents).includes('buyer@example.test'));
  assert.equal((await run('consume',contents)).status,401);
  assert.equal((await run('consume',{...contents,sub:'x'.repeat(43)},{authorization:'Bearer '+consumeKey})).status,403);
  const consume=(body)=>run('consume',body,{authorization:'Bearer '+consumeKey,origin:undefined});
  assert.deepEqual((await Promise.all([consume(contents),consume(contents)])).map(x=>x.status).sort(),[200,403]);
  await db.query('INSERT INTO qutline_revocations(order_ref,reason) VALUES ($1,$2)',['QWORK-buyer','refund']);
  const later=JSON.parse(Buffer.from(b.body.access_token.split('.')[1],'base64url'));
  assert.equal((await consume(later)).status,403);
  assert.equal((await run('token',{}, {cookie})).status,403);
  assert.equal((await db.query('SELECT count FROM qutline_daily_usage')).rows[0].count,2);
  const purchase=await db.query('SELECT status FROM workflow_orders WHERE reference=$1',['QWORK-buyer']);
  assert.equal(purchase.rows[0].status,'paid');
  const fresh=await run('start',{email:'other@example.test'});
  const otherCode=emails.at(-1).code;
  for(let i=0;i<5;i++)assert.equal((await run('verify',{challenge:fresh.body.challenge,email:'other@example.test',code:otherCode==='000000'?'000001':'000000'})).status,401);
  assert.equal((await run('verify',{challenge:fresh.body.challenge,email:'other@example.test',code:otherCode})).status,401);
  const late=await run('start',{email:'other@example.test'});
  const lateCode=emails.at(-1).code;
  now+=600_001;
  assert.equal((await run('verify',{challenge:late.body.challenge,email:'other@example.test',code:lateCode})).status,401);
});

test('the API ships disabled; preview has no fallback to production database', async () => {
  const {default: mounted} = await import('../api/qutline-access.js')
  const names=['QUTLINE_ENTITLEMENTS_ENABLED','VERCEL_ENV','QUTLINE_DATABASE_URL','QUTLINE_PREVIEW_DATABASE_URL']
  const old=Object.fromEntries(names.map(n=>[n,process.env[n]]))
  const invoke=async(operation)=>{
    const out={headers:{}}
    await mounted({query:{operation}}, {setHeader(k,v){out.headers[k]=v}, status(s){out.status=s;return this}, json(body){out.body=body}})
    return out
  }
  try {
    delete process.env.QUTLINE_ENTITLEMENTS_ENABLED
    assert.equal((await invoke('start')).status,404)
    assert.equal((await invoke('bogus')).status,404)
    process.env.QUTLINE_ENTITLEMENTS_ENABLED='true'
    process.env.VERCEL_ENV='preview'
    process.env.QUTLINE_DATABASE_URL='postgresql://fixture:never-send@example.test/fictional'
    delete process.env.QUTLINE_PREVIEW_DATABASE_URL
    assert.equal((await invoke('start')).status,503)
    process.env.QUTLINE_PREVIEW_DATABASE_URL=process.env.QUTLINE_DATABASE_URL
    assert.equal((await invoke('start')).status,503)
  } finally {
    for(const [name,value] of Object.entries(old)) {
      if(value===undefined)delete process.env[name]
      else process.env[name]=value
    }
  }
})
