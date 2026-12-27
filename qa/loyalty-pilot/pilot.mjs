import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const out=process.env.PILOT_OUT;
const api='http://127.0.0.1:8080/api/v1', A='http://127.0.0.1:4174', C='http://127.0.0.1:4173';
const log=(name,method,path,status)=>fs.appendFileSync(out+'/http.tsv', [name,method,path,status].join('\t')+'\n');
function account(role){return {email:process.env['E2E_'+role+'_EMAIL'],password:process.env['E2E_'+role+'_PASSWORD']}}
async function call(role,method,path,status,body,key){
  const headers={'Content-Type':'application/json'};
  if(role) headers.Authorization='Bearer '+role;
  if(key) headers['Idempotency-Key']=key;
  const res=await fetch(api+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
  log('direct',method,path,res.status);
  assert.equal(res.status,status,method+' '+path);
  if(status>=400)return;
  const json=await res.json(); return json.data;
}
async function login(role){const data=await call(null,'POST','/auth/login',200,account(role));assert.ok(data.tokens?.accessToken);return data.tokens.accessToken}
async function seed(){
  const token=await login('ADMIN');
  let program=await call(token,'POST','/admin/loyalty/programs',201,{name:'Pilot QA program',provinceCodes:['79'],startsAt:new Date(Date.now()-864e5).toISOString(),endsAt:new Date(Date.now()+864e5).toISOString()},randomUUID());
  await call(token,'PUT','/admin/loyalty/programs/'+program.id+'/publication',200,{version:program.version,published:true},randomUUID());
  let reward=await call(token,'POST','/admin/loyalty/rewards',201,{programId:program.id,name:'Pilot QA gift',points:80,availableStock:2,customerLimit:2},randomUUID());
  reward=await call(token,'PUT','/admin/loyalty/rewards/'+reward.id+'/publication',200,{version:reward.version,published:true},randomUUID());
  fs.writeFileSync(out+'/fixture.json',JSON.stringify({programId:program.id,rewardId:reward.id,version:reward.version,addressId:process.env.PILOT_ADDRESS},null,2));
}
async function run(){
 const f=JSON.parse(fs.readFileSync(out+'/fixture.json','utf8'));
 const browser=await chromium.launch({headless:true});
 const results=[], ledgerEvidence=[], historyEvidence=[];
 let current='init';
 async function step(name,fn){
  current=name; const start=Date.now();
  try{const v=await fn();results.push({name,status:'PASS',milliseconds:Date.now()-start}); return v}
  catch(e){results.push({name,status:'FAIL',milliseconds:Date.now()-start});throw e}
 }
 const context=async(role,admin)=>{
  const ctx=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Ho_Chi_Minh'});
  const page=await ctx.newPage();
  page.on('response',r=>{try{const u=new URL(r.url()); if(u.origin==='http://127.0.0.1:8080'&&u.pathname.startsWith('/api/v1/'))log(role,r.request().method(),u.pathname.replace('/api/v1',''),r.status())}catch{}});
  await page.goto((admin?A:C)+'/login');
  await page.getByLabel(admin?'Email address':'Địa chỉ email',{exact:false}).fill(account(role).email);
  await page.getByLabel(admin?'Password':'Mật khẩu',{exact:false}).first().fill(account(role).password);
  const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/auth/login')&&r.request().method()==='POST');
  await page.getByRole('button',{name:admin?'Sign in':'Đăng nhập',exact:true}).click();
  assert.equal((await response).status(),200);
  await page.waitForURL(u=>!u.pathname.includes('/login'));
  return page;
 }
 const shot=async(page,label)=>{await page.screenshot({path:out+'/'+label+'.png',fullPage:true});const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);assert.equal(overflow,false,'page horizontal overflow '+label)};
 const waitVisible=async(loc)=>loc.waitFor({state:'visible',timeout:30000});
 const receipt=async(page,path,status,fn)=>{
  const p=page.waitForResponse(r=>r.url().endsWith('/api/v1'+path)&&r.request().method()==='POST');
  await fn();const res=await p;assert.equal(res.status(),status);return (await res.json()).data;
 }
 const getPage=async(page,path,fn)=>{
  const promise=page.waitForResponse(r=>{const u=new URL(r.url());return u.origin==='http://127.0.0.1:8080'&&u.pathname==='/api/v1'+path&&r.request().method()==='GET'&&r.status()===200;},{timeout:30000});
  await fn();const res=await promise;assert.equal(res.status(),200,'actual GET '+path);
  const data=(await res.json()).data;assert.ok(Array.isArray(data?.items),'paged actual API '+path);return data;
 };
 const ledgerRows=(data,id,reversed)=>{
  const rows=data.items.filter(r=>r.redemptionId===id);
  assert.equal(rows.length,reversed?2:1,'canonical entries '+id);
  const debit=rows.find(r=>r.type==='REDEMPTION_DEBIT');
  assert.ok(debit,'missing debit '+id);
  const verify=(row,type,delta,before,after)=>{
   assert.equal(row.type,type);assert.equal(row.redemptionId,id);assert.equal(row.availableDelta,delta);
   assert.equal(row.availableBefore,before);assert.equal(row.availableAfter,after);
   assert.equal(row.qualifyingDelta,0);assert.equal(row.recoveryDelta,0);
   assert.equal(row.tierBefore,'SILVER');assert.equal(row.tierAfter,'SILVER');
  };
  verify(debit,'REDEMPTION_DEBIT',-80,500,420);assert.equal(debit.originalDebitId,null);
  if(reversed){const reversal=rows.find(r=>r.type==='REDEMPTION_REVERSAL');assert.ok(reversal,'missing reversal '+id);verify(reversal,'REDEMPTION_REVERSAL',80,420,500);assert.equal(reversal.originalDebitId,debit.id);}
  return rows.map(r=>Object.fromEntries(['id','redemptionId','type','availableDelta','availableBefore','availableAfter','qualifyingDelta','recoveryDelta','originalDebitId','tierBefore','tierAfter'].map(k=>[k,r[k]])));
 };
 const adminLedger=async(page,id,customerId,label,reversed)=>{
  // Fresh detail then actual ledger GET; header ID alone is not a loaded ledger.
  await page.goto(A+'/loyalty/redemptions/'+id);
  await waitVisible(page.getByRole('heading',{name:'Chi tiết lượt đổi quà'}));
  await waitVisible(page.getByText(id,{exact:true}).first());
  const data=await getPage(page,'/admin/customers/'+customerId+'/membership/ledger',()=>page.getByRole('button',{name:'Sổ điểm',exact:true}).click());
  const rows=ledgerRows(data,id,reversed);
  const section=page.locator('section[aria-label="Sổ điểm liên kết"]');
  const assertRow=async(label,before,delta,after)=>{
   const row=section.getByRole('row').filter({hasText:label});
   await waitVisible(row);assert.equal(await row.count(),1);
   const cells=row.getByRole('cell');
   assert.equal((await cells.nth(2).innerText()).trim(),String(before));
   assert.equal((await cells.nth(3).innerText()).trim(),delta);
   assert.equal((await cells.nth(4).innerText()).trim(),String(after));
  };
  await assertRow('Trừ điểm đổi quà',500,'-80',420);
  if(reversed)await assertRow('Hoàn điểm đổi quà',420,'+80',500);
  else assert.equal(await section.getByRole('row').filter({hasText:'Hoàn điểm đổi quà'}).count(),0);
  assert.equal(await section.getByRole('row').count(),rows.length+1,'header plus exact loaded ledger rows');
  await shot(page,label);
  ledgerEvidence.push({surface:'admin',screenshot:label+'.png',redemptionId:id,rows});
 };
 const redeem=async(c,label,lost=false)=>{
  await c.goto(C+'/profile/loyalty');
  const choose=c.getByTestId('loyalty-reward-'+f.rewardId);
  await waitVisible(choose);await choose.getByRole('button',{name:'Chọn quà',exact:true}).click();
  await waitVisible(c.getByText(/Shop chịu phí giao trong vùng thí điểm/));
  await c.locator('#loyalty-address').selectOption(f.addressId);
  await c.getByText('Tôi xác nhận một quà vật lý với giá điểm trên.',{exact:true}).click();
  let r;
  if(lost){
   let observed,originalKey,dropResolve;
   const dropDone=new Promise(resolve=>{dropResolve=resolve;});
   const pattern='**/api/v1/loyalty/redemptions';
   const handler=async route=>{if(route.request().method()!=='POST')return route.fallback(); const real=await route.fetch(); originalKey=route.request().headers()['idempotency-key']; assert.equal(real.status(),201); observed=(await real.json()).data; log('lost-response','POST','/loyalty/redemptions',real.status()); await route.abort('failed'); dropResolve();};
   await c.route(pattern,handler);await c.getByTestId('loyalty-confirm').click(); await Promise.race([dropDone,new Promise((_,reject)=>setTimeout(()=>reject(new Error('actual dropped HTTP response timeout')),30000))]); await waitVisible(c.getByTestId('loyalty-retry')); await c.unroute(pattern,handler); await c.reload(); await waitVisible(c.getByTestId('loyalty-retry'));
   const retry=c.waitForRequest(q=>q.url().endsWith('/api/v1/loyalty/redemptions')&&q.method()==='POST');
   r=await receipt(c,'/loyalty/redemptions',201,()=>c.getByTestId('loyalty-retry').click()); assert.equal(r.redemptionId,observed.redemptionId);assert.ok(originalKey);assert.equal((await retry).headers()['idempotency-key'],originalKey);
  }else r=await receipt(c,'/loyalty/redemptions',201,()=>c.getByTestId('loyalty-confirm').click());
  assert.ok(r.redemptionId);
  await c.waitForURL('**/profile/loyalty/redemptions/'+r.redemptionId);
  await waitVisible(c.getByTestId('loyalty-redemption-id'));
  assert.ok((await c.getByTestId('loyalty-redemption-id').innerText()).includes(r.redemptionId));
  await shot(c,label);
  return r.redemptionId;
 }
 const adminAction=async(page,id,label,document,received=false,restock=false)=>{
  await page.goto(A+'/loyalty/redemptions/'+id);
  await waitVisible(page.getByRole('heading',{name:'Chi tiết lượt đổi quà'}));
  assert.ok((await page.getByText(id,{exact:true}).first().innerText()).includes(id));
  await page.getByRole('button',{name:label,exact:true}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('Lý do',{exact:false}).fill('synthetic pilot verified operation');
  await dialog.getByLabel('Mã chứng từ',{exact:false}).fill(document);
  if(received){
   const now=new Date(Date.now()+7*3600000).toISOString().slice(0,16);
   await dialog.locator('input[type=datetime-local]').fill(now);
  }
  if(restock)await dialog.getByText('Đã kiểm tra và xác nhận nhập lại quà',{exact:true}).click();
  await dialog.getByRole('button',{name:'Xem lại',exact:true}).click();
  const r=await receipt(page,'/admin/loyalty/redemptions/'+id+'/actions',200,()=>dialog.getByRole('button',{name:'Xác nhận',exact:true}).click());
  assert.equal(r.redemptionId,id);await dialog.waitFor({state:'hidden'});
  return r;
 }
 try {
  const c=await step('Customer actual UI login',()=>context('CUSTOMER',false));
  const a=await step('Admin actual UI login',()=>context('ADMIN',true));
  const w=await step('Warehouse actual UI login',()=>context('WAREHOUSE',true));
  const s=await step('Support actual UI login',()=>context('SUPPORT',true));
  const token=await login('CUSTOMER'), adminToken=await login('ADMIN'), otherToken=await login('OTHER'), deniedToken=await login('DENIED');
  const first=await step('Customer redeem actual UI 201',()=>redeem(c,'01-customer-accepted',true));
  await step('Admin reads same redemptionId and ledger',async()=>{
   await a.goto(A+'/loyalty/redemptions/'+first);
   await waitVisible(a.getByRole('heading',{name:'Chi tiết lượt đổi quà'}));
   await waitVisible(a.getByText(first,{exact:true}).first());await shot(a,'02-admin-accepted');
   const actual=await call(adminToken,'GET','/admin/loyalty/redemptions/'+first,200);
   await adminLedger(a,first,actual.customerId,'03a-admin-ledger-accepted-debit',false);
  });
  await step('Owner isolation and denied STAFF HTTP',async()=>{
   const res=await fetch(api+'/loyalty/redemptions/'+first,{headers:{Authorization:'Bearer '+otherToken}});log('other','GET','/loyalty/redemptions/'+first,res.status);assert.ok([403,404].includes(res.status));
   await call(deniedToken,'GET','/admin/loyalty/redemptions/'+first,403);
  });
  await step('Customer cancel actual UI and immutable readback',async()=>{
   await c.getByTestId('loyalty-cancel').click();
   await c.locator('#loyalty-reason').fill('synthetic pre-handover cancel');
   const r=await receipt(c,'/loyalty/redemptions/'+first+'/cancel',200,()=>c.getByTestId('loyalty-action-confirm').click());
   assert.equal(r.status,'CANCELLED'); await c.reload(); await waitVisible(c.getByTestId('loyalty-redemption-id')); await shot(c,'04-customer-cancelled');
   const actual=await call(adminToken,'GET','/admin/loyalty/redemptions/'+first,200);
   assert.equal(actual.status,'CANCELLED');
  });
  await step('Admin ledger renders cancellation debit and reversal',async()=>{
   const actual=await call(adminToken,'GET','/admin/loyalty/redemptions/'+first,200);
   await adminLedger(a,first,actual.customerId,'03-admin-ledger',true);
  });
  const second=await step('Customer second redemption actual UI',()=>redeem(c,'05-customer-second-accepted'));
  await step('Support capabilities and warehouse action actual UI',async()=>{
   await s.goto(A+'/loyalty/redemptions/'+second);
   await waitVisible(s.getByRole('heading',{name:'Chi tiết lượt đổi quà'}));
   await waitVisible(s.getByRole('button',{name:'Hủy lượt đổi',exact:true}));
   assert.equal(await s.getByRole('button',{name:'Bắt đầu bàn giao',exact:true}).count(),0);
   await shot(s,'06-support-authorized');
   const hand=await adminAction(w,second,'Bắt đầu bàn giao','PILOT-QA-HANDOVER');
   assert.equal(hand.status,'HANDOVER_PENDING');
  });
  await step('Warehouse records real receipt actual UI',async()=>{
   // datetime-local precision: wait for at least one complete second after acceptance for a valid receipt
   await new Promise(r=>setTimeout(r,61000-Date.now()%60000));
   const done=await adminAction(w,second,'Xác nhận khách nhận quà','PILOT-QA-RECEIPT',true);
   assert.equal(done.status,'FULFILLED');
   await w.reload();await waitVisible(w.getByRole('heading',{name:'Chi tiết lượt đổi quà'}));await shot(w,'07-warehouse-fulfilled');
  });
  await step('Customer sees fulfillment and claims actual UI',async()=>{
   await c.goto(C+'/profile/loyalty/redemptions/'+second);
   await waitVisible(c.getByTestId('loyalty-claim'));await shot(c,'08-customer-fulfilled');
   await c.getByTestId('loyalty-claim').click();
   await c.locator('#claim-type').selectOption('DEFECTIVE');
   await c.locator('#loyalty-reason').fill('synthetic defective item');
   await c.locator('#loyalty-document').fill('PILOT-QA-CLAIM');
   const r=await receipt(c,'/loyalty/redemptions/'+second+'/claims',200,()=>c.getByTestId('loyalty-action-confirm').click());
   assert.equal(r.redemptionId,second);
  });
  await step('Admin resolves refund and customer reads final state',async()=>{
   const r=await adminAction(a,second,'Hoàn điểm','PILOT-QA-REFUND');
   assert.equal(r.status,'REFUNDED');
   await a.reload();await waitVisible(a.getByRole('heading',{name:'Chi tiết lượt đổi quà'}));await shot(a,'09-admin-refunded');
   await c.goto(C+'/profile/loyalty/redemptions/'+second);
   await waitVisible(c.getByTestId('loyalty-redemption-id'));await shot(c,'10-customer-refunded');
   const read=await call(token,'GET','/loyalty/redemptions/'+second,200);assert.equal(read.status,'REFUNDED');
   fs.writeFileSync(out+'/redemption-ids.json',JSON.stringify({cancelled:first,refunded:second},null,2));
   await c.setViewportSize({width:390,height:844});await a.setViewportSize({width:390,height:844});
   await shot(c,'11-customer-mobile-same-redemption');await shot(a,'12-admin-mobile-same-redemption');
  });
  await step('Admin ledger renders refunded debit and reversal',async()=>{
   await a.setViewportSize({width:1440,height:900});
   const actual=await call(adminToken,'GET','/admin/loyalty/redemptions/'+second,200);
   await adminLedger(a,second,actual.customerId,'13-admin-ledger-refunded',true);
  });
  await step('Customer history actual API and both canonical redemptions',async()=>{
   const nav=c.getByRole('navigation',{name:'Loyalty'});
   await c.setViewportSize({width:1440,height:900});
   const data=await getPage(c,'/loyalty/redemptions',async()=>{
    await nav.getByRole('link',{name:'Lịch sử lượt đổi',exact:true}).focus();
    await c.keyboard.press('Enter');await c.waitForURL('**/profile/loyalty/redemptions');
   });
   assert.equal(data.items.length,2);
   for(const [id,status,label] of [[first,'CANCELLED','Đã hủy'],[second,'REFUNDED','Đã hoàn điểm']]){
    const row=data.items.find(r=>r.redemptionId===id);assert.ok(row);assert.equal(row.status,status);assert.equal(row.points,80);
    const card=c.locator('article').filter({has:c.getByText(id,{exact:true})});
    await waitVisible(card);assert.equal(await card.count(),1);
    assert.ok((await card.innerText()).includes(label+' · 80 điểm'));
    assert.equal(await card.getByRole('link',{name:'Pilot QA gift',exact:true}).getAttribute('href'),'/profile/loyalty/redemptions/'+id);
    historyEvidence.push({redemptionId:id,status:row.status,points:row.points});
   }
   await shot(c,'14-customer-history');
  });
  await step('Customer Sổ điểm actual API and both canonical ledger pairs',async()=>{
   const nav=c.getByRole('navigation',{name:'Loyalty'});
   const data=await getPage(c,'/loyalty/ledger',()=>nav.getByRole('link',{name:'Sổ điểm',exact:true}).click());
   assert.equal(data.items.length,4);
   for(const id of [first,second]){
    const rows=ledgerRows(data,id,true);
    const linkName='Lượt đổi '+id;
    const cards=c.locator('article').filter({has:c.getByRole('link',{name:linkName,exact:true})});
    const assertCard=async(label,balance)=>{
     const card=cards.filter({has:c.getByText(new RegExp('^'+label+' ·'))});await waitVisible(card);assert.equal(await card.count(),1);
     await waitVisible(card.getByText('Biến động khả dụng: '+balance,{exact:true}));
     await waitVisible(card.getByText('Điểm xét hạng: 0 · Thu hồi: 0',{exact:true}));
     assert.equal(await card.getByRole('link',{name:linkName,exact:true}).getAttribute('href'),'/profile/loyalty/redemptions/'+id);
    };
    await assertCard('Điểm đổi quà','-80 · 500 → 420');
    await assertCard('Hoàn điểm đổi quà','80 · 420 → 500');
    assert.equal(await cards.count(),2);
    ledgerEvidence.push({surface:'customer',screenshot:'15-customer-ledger.png',redemptionId:id,rows});
   }
   await shot(c,'15-customer-ledger');
  });
  await step('Current role revoke with existing warehouse token',async()=>{
   const old=await login('WAREHOUSE');
   await call(old,'GET','/admin/loyalty/capabilities',200);
   const statement="DELETE ur FROM user_roles ur JOIN users u ON u.id=ur.user_id JOIN roles r ON r.id=ur.role_id WHERE u.email='pilot-warehouse@example.test' AND r.name='STAFF'";
   execFileSync('docker',['compose','-p',process.env.PILOT_PROJECT,'-f',process.env.PILOT_COMPOSE,'exec','-T','db','sh','-c','MYSQL_PWD=\"$MARIADB_PASSWORD\" exec mariadb --user=\"$MARIADB_USER\" \"$MARIADB_DATABASE\" -e \"$1\"','sh',statement],{stdio:'ignore'});
   for(const path of ['/admin/loyalty/capabilities','/admin/loyalty/redemptions/'+second]){
    const res=await fetch(api+path,{headers:{Authorization:'Bearer '+old}});log('revoked-warehouse','GET',path,res.status);assert.ok([401,403].includes(res.status),'old token retained authority');
   }
  });
 }catch(e){
  // Avoid raw errors that may contain typed credential values.
  let detail=String(e?.message||'').slice(0,1500);
  for(const [k,v] of Object.entries(process.env)) if(/PASSWORD|SECRET|TOKEN|EMAIL/.test(k)&&v?.length>3) detail=detail.split(v).join('[redacted]');
  detail=detail.replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[redacted]');
  fs.writeFileSync(out+'/failure.txt',current+' '+e?.name+'\n'+detail);
  console.error('Pilot blocked/failed at stage:',current,e?.name||'Error');process.exitCode=1;
 }finally{
  await browser.close();
  fs.writeFileSync(out+'/ui-results.json',JSON.stringify(results,null,2));
  fs.writeFileSync(out+'/ui-ledger-readback.json',JSON.stringify({ledger:ledgerEvidence,history:historyEvidence},null,2));
 }
}
async function tiers(){
 const f=JSON.parse(fs.readFileSync(out+'/fixture.json','utf8'));
 const token=await login('ADMIN');
 let reward=await call(token,'POST','/admin/loyalty/rewards',201,{programId:f.programId,name:'All tier pilot fixture',points:80,availableStock:4,customerLimit:1},randomUUID());
 reward=await call(token,'PUT','/admin/loyalty/rewards/'+reward.id+'/publication',200,{version:reward.version,published:true},randomUUID());
 const results=[];
 for(const tier of ['BRONZE','SILVER','GOLD','DIAMOND']){
  const auth=await login(tier);
  const profile=await call(auth,'GET','/me',200);
  assert.equal(profile.membership.tier,tier);
  const id=process.env['PILOT_'+tier+'_ADDRESS'];
  const r=await call(auth,'POST','/loyalty/redemptions',201,{rewardId:reward.id,rewardVersion:reward.version,addressId:id},randomUUID());
  const next=await call(auth,'GET','/me',200);
  assert.equal(next.membership.tier,tier);assert.equal(next.membership.qualifyingPoints,profile.membership.qualifyingPoints);
  const cancelled=await call(auth,'POST','/loyalty/redemptions/'+r.redemptionId+'/cancel',200,{reason:'synthetic all-tier test'},randomUUID());
  assert.equal(cancelled.availablePoints,500);results.push({tier,redemptionId:r.redemptionId,status:'PASS'});
 }
 fs.writeFileSync(out+'/all-tier-results.json',JSON.stringify(results,null,2));
}
if(process.argv[2]==='seed')await seed();else if(process.argv[2]==='tiers')await tiers();else await run();
