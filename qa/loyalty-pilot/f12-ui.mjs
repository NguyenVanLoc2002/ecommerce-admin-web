import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = process.env.PILOT_OUT;
const api = 'http://127.0.0.1:8080/api/v1';
const A = 'http://127.0.0.1:4174';
const OPS = '/admin/loyalty/operations';
const permission = { assign:'loyalty.assignment.manage', prep:'loyalty.preparation.write', report:'loyalty.report.read' };
const reason = 'Synthetic F12 actual UI QA';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const results = [], evidence = {};
const safePath=path=>path.replace(/(\/report-snapshots\/)[^/?\s]+/g,'$1[snapshot]');
const log = (actor,method,path,status) => fs.appendFileSync(out+'/http.tsv',[actor,method,safePath(path),status].join('\t')+'\n');
const account = role => ({email:process.env['E2E_'+role+'_EMAIL'],password:process.env['E2E_'+role+'_PASSWORD']});
const save = (name,data) => fs.writeFileSync(out+'/'+name,JSON.stringify(data,null,2)+'\n');
const idSafe = id => {assert.match(id,uuid);return id;};
const visible = locator => locator.waitFor({state:'visible',timeout:30000});

async function call(token,method,path,status,body,key){
 const headers={'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 if(key)headers['Idempotency-Key']=key;
 const r=await fetch(api+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 log('direct',method,path,r.status);
 assert.equal(r.status,status,method+' '+safePath(path));
 if(status>=400)return;
 return (await r.json()).data;
}
async function auth(role){
 const d=await call(null,'POST','/auth/login',200,account(role));
 assert.ok(d.tokens?.accessToken);
 return d.tokens.accessToken;
}
async function actorId(token){return idSafe((await call(token,'GET','/admin/permissions/me',200)).userId);}
async function grant(superToken,target,code,mode='ALLOW'){
 const current=await call(superToken,'GET','/admin/users/'+idSafe(target)+'/permissions',200);
 const changed=await call(superToken,'PUT','/admin/users/'+target+'/permissions/'+code+'/override',200,{scope:{type:'GLOBAL',key:''},mode,version:current.version,reason});
 const decision=changed.permissions.find(p=>p.code===code);
 assert.ok(decision);assert.equal(decision.allowed,mode==='ALLOW',code+' grant '+mode);
 return {code,mode,allowed:decision.allowed};
}

function sqlRows(statement){
 assert.match(statement,/^SELECT\s/i);
 const raw=execFileSync('docker',['compose','-p',process.env.PILOT_PROJECT,'-f',process.env.PILOT_COMPOSE,'exec','-T','db','sh','-c','MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb --user="$MARIADB_USER" --batch "$MARIADB_DATABASE" -e "$1"','sh',statement],{encoding:'utf8'});
 const [header,...lines]=raw.trimEnd().split('\n');const names=header.split('\t');
 return lines.filter(Boolean).map(l=>Object.fromEntries(l.split('\t').map((v,i)=>[names[i],v==='NULL'?null:v])));
}
const opsPath=id=>'/admin/loyalty/redemptions/'+idSafe(id)+'/operations';
async function ops(token,id){return call(token,'GET',opsPath(id),200);}
async function seed(managerToken,customerToken){
 const now=Date.now();
 let program=await call(managerToken,'POST','/admin/loyalty/programs',201,{name:'F12 QA program',provinceCodes:['79'],startsAt:new Date(now-864e5).toISOString(),endsAt:new Date(now+864e5).toISOString()},randomUUID());
 await call(managerToken,'PUT','/admin/loyalty/programs/'+idSafe(program.id)+'/publication',200,{version:program.version,published:true},randomUUID());
 let reward=await call(managerToken,'POST','/admin/loyalty/rewards',201,{programId:program.id,name:'F12 QA gift',points:80,availableStock:2,customerLimit:2},randomUUID());
 reward=await call(managerToken,'PUT','/admin/loyalty/rewards/'+idSafe(reward.id)+'/publication',200,{version:reward.version,published:true},randomUUID());
 const redeem=()=>call(customerToken,'POST','/loyalty/redemptions',201,{rewardId:reward.id,rewardVersion:reward.version,addressId:idSafe(process.env.PILOT_ADDRESS)},randomUUID());
 const first=await redeem();const second=await redeem();
 await call(customerToken,'POST','/loyalty/redemptions/'+idSafe(second.redemptionId)+'/cancel',200,{reason},randomUUID());
 const fixture={programId:program.id,rewardId:reward.id,first:idSafe(first.redemptionId),second:idSafe(second.redemptionId)};
 save('fixture.json',fixture);return fixture;
}
function snapshot(f){
 const ids="('"+idSafe(f.first)+"','"+idSafe(f.second)+"')";
 return {
  redemption:sqlRows('SELECT id,program_id,reward_id,status,points,accepted_at,target_at,received_at,restock_pending FROM loyalty_redemptions WHERE id IN '+ids+' ORDER BY id'),
  operations:sqlRows('SELECT redemption_id,revision,cycle_id,assignee_id,assignment_known,preparation FROM loyalty_redemption_operations WHERE redemption_id IN '+ids+' ORDER BY redemption_id'),
  history:sqlRows('SELECT id,redemption_id,revision,action,actor_id,occurred_at,permission_scope,reason,before_cycle_id,before_assignee_id,before_assignment_known,before_preparation,after_cycle_id,after_assignee_id,after_assignment_known,after_preparation FROM loyalty_operations_history WHERE redemption_id IN '+ids+' ORDER BY id'),
  events:sqlRows('SELECT id,redemption_id,action,occurred_at,available_before,available_after,operations_cycle_id,operations_assignee_id,operations_assignment_known FROM loyalty_redemption_events WHERE redemption_id IN '+ids+' ORDER BY id'),
  ledger:sqlRows('SELECT id,redemption_id,source_type,available_before,available_delta,available_after,qualifying_delta,recovery_delta,original_debit_id,tier_before,tier_after FROM customer_membership_ledger WHERE redemption_id IN '+ids+' ORDER BY id'),
  reward:sqlRows("SELECT id,available_stock,customer_limit,version FROM loyalty_rewards WHERE id='"+idSafe(f.rewardId)+"'"),
  customer:sqlRows('SELECT c.loyalty_points,c.qualifying_points,c.membership_recovery_points FROM customers c JOIN loyalty_redemptions r ON c.id=r.customer_id WHERE r.id=\''+idSafe(f.first)+'\''),
  orders:sqlRows('SELECT COUNT(*) AS order_count FROM orders')
 };
}
function compareReport(report,f,db){
 const s=report.summary;
 assert.ok(s);
 const ids=new Set([f.first,f.second]);
 assert.equal(db.redemption.length,2);assert.ok(db.redemption.every(r=>ids.has(r.id)));
 assert.equal(s.acceptedCount,db.redemption.length);
 assert.equal(s.recordedWorkloadCount,db.events.length);
 assert.equal(s.fulfilledCount,db.events.filter(r=>r.action==='FULFILL').length);
 assert.equal(s.replacementFulfilledCount,db.events.filter(r=>r.action==='FULFILL_REPLACEMENT').length);
 const workloadByAction={};for(const r of db.events)workloadByAction[r.action]=(workloadByAction[r.action]??0)+1;
 for(const [k,v] of Object.entries(workloadByAction))assert.equal(s.workloadByAction[k],v);
 assert.equal(Object.values(s.workloadByAction).reduce((a,b)=>a+b,0),db.events.length);
 const known=db.events.filter(r=>r.operations_assignment_known==='1').length;
 assert.equal(s.workloadAssignmentKnownCount,known);assert.equal(s.workloadAssignmentUnknownCount,db.events.length-known);
 assert.equal(s.backlogCount,1);assert.equal(s.backlogByStatus.HANDOVER_PENDING,1);
 const assigned=db.operations.find(x=>x.redemption_id===f.first).assignee_id;
 assert.ok(assigned);assert.equal(s.backlogByAssignee[assigned],1);
 assert.equal(s.backlogByStatusAndAssignee.HANDOVER_PENDING[assigned],1);
 assert.equal(Object.values(s.backlogByAssignee).reduce((a,b)=>a+b,0),1);
 assert.equal(Object.values(s.backlogByStatus).reduce((a,b)=>a+b,0),1);
 const d=db.ledger.filter(r=>r.source_type==='REDEMPTION_DEBIT').reduce((a,b)=>a+Number(b.available_delta),0);
 const r=db.ledger.filter(r=>r.source_type==='REDEMPTION_REVERSAL').reduce((a,b)=>a+Number(b.available_delta),0);
 assert.equal(d,-160);assert.equal(r,80);assert.equal(s.debitPoints,d);assert.equal(s.reversalPoints,r);assert.equal(s.netPoints,d+r);assert.equal(s.ledgerEntryCount,db.ledger.length);
 assert.ok(db.ledger.every(r=>r.qualifying_delta==='0'&&r.recovery_delta==='0'&&r.tier_before===r.tier_after));
 assert.equal(db.customer[0].loyalty_points,'420');assert.equal(db.customer[0].qualifying_points,'600');assert.equal(db.customer[0].membership_recovery_points,'0');assert.equal(db.orders[0].order_count,'0');
 return {status:'PASS',accepted:db.redemption.length,workload:db.events.length,backlog:1,debitPoints:d,reversalPoints:r,netPoints:d+r,ledgerEntryCount:db.ledger.length,backlogAssignee:assigned,assignmentKnown:known,assignmentUnknown:db.events.length-known};
}
function assertMinimal(value){
 if(!value||typeof value!=='object')return;
 for(const [k,v] of Object.entries(value)){
  assert.doesNotMatch(k,/email|phone|address|receiver|reason|document|evidence|customerId|name/i,'report prohibited key');
  assertMinimal(v);
 }
}

async function loginUi(context,role){
 const page=await context.newPage();
 page.on('response',r=>{try{const u=new URL(r.url());if(u.origin==='http://127.0.0.1:8080'&&u.pathname.startsWith('/api/v1/'))log(role,r.request().method(),u.pathname.replace('/api/v1',''),r.status())}catch{}});
 await page.goto(A+'/login');
 await page.getByLabel('Email address',{exact:false}).fill(account(role).email);
 await page.getByLabel('Password',{exact:false}).first().fill(account(role).password);
 const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/auth/login')&&r.request().method()==='POST');
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 assert.equal((await response).status(),200);
 await page.waitForURL(u=>!u.pathname.includes('/login'));
 return page;
}
async function apiResponse(page,path,method,status,action){
 const wait=page.waitForResponse(r=>{const u=new URL(r.url());return u.origin==='http://127.0.0.1:8080'&&u.pathname==='/api/v1'+path&&r.request().method()===method&&r.status()===status;},{timeout:30000});
 await action();const r=await wait;return (await r.json()).data;
}
async function fit(page,label){
 await page.screenshot({path:out+'/'+label+'.png',fullPage:true});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'page overflow '+label);
}
async function step(name,fn){
 const start=Date.now();try{const v=await fn();results.push({name,status:'PASS',milliseconds:Date.now()-start});return v;}
 catch(e){results.push({name,status:'FAIL',milliseconds:Date.now()-start});throw e;}
}

async function openDetail(page,id){
 await page.goto(A+'/loyalty/redemptions/'+idSafe(id));
 await visible(page.getByRole('heading',{name:'Chi tiết lượt đổi quà'}));
 await visible(page.getByTestId('loy-operations-panel'));
}
async function readMeta(page,expected){
 await visible(page.getByTestId('loy-preparation'));
 const prepLabels={NOT_STARTED:'Chưa bắt đầu',PREPARING:'Đang chuẩn bị',READY:'Sẵn sàng'};
 // Wait for refetch/render of the exact committed server state, not mere visibility.
 const wanted={prep:prepLabels[expected.preparation],assignee:expected.assigneeId??'Chưa phân công',revision:String(expected.revision)};
 await page.waitForFunction(w=>{
  const text=id=>document.querySelector('[data-testid="'+id+'"]')?.textContent??'';
  return text('loy-preparation').includes(w.prep)&&text('loy-assignee').includes(w.assignee)&&text('loy-operations-revision').trim()===w.revision;
 },wanted,{timeout:30000});
}
async function operation(page,id,action,options={}){
 const testId='loy-action-'+action;
 await visible(page.getByTestId(testId));
 await page.getByTestId(testId).click();
 const dialog=page.getByRole('dialog');await visible(dialog);
 if(action==='ASSIGN')await dialog.locator('#loy-assignee-select').selectOption(idSafe(options.assignee));
 await dialog.locator('#loy-operations-reason').fill(reason+' '+action);
 await dialog.getByRole('button',{name:'Xem lại',exact:true}).click();
 const path=opsPath(id)+(action==='ASSIGN'||action==='UNASSIGN'?'/assignment':'/preparation');
 const confirm=()=>dialog.getByTestId('loy-operation-confirm').click();
 if(!options.lost){
  const result=await apiResponse(page,path,'PUT',200,confirm);
  await dialog.waitFor({state:'hidden'});
  return result;
 }
 // Simulate one lost response only after actual committed Backend mutation.
 let committed,key,finish;
 const done=new Promise(resolve=>{finish=resolve;});
 const pattern='**/api/v1'+path;
 const handler=async route=>{
  if(route.request().method()!=='PUT')return route.fallback();
  const real=await route.fetch();assert.equal(real.status(),200);
  key=route.request().headers()['idempotency-key'];assert.ok(key);
  committed=(await real.json()).data;log('lost-response','PUT',path,real.status());
  await route.abort('failed');finish();
 };
 await page.route(pattern,handler);
 await confirm();
 await Promise.race([done,new Promise((_,reject)=>setTimeout(()=>reject(Error('actual F12 lost response timeout')),30000))]);
 await visible(dialog.getByRole('button',{name:'Kiểm tra lại đúng yêu cầu',exact:true}));
 await page.unroute(pattern,handler);
 // Close the retained uncertain dialog to exercise durable recovery UI.
 await dialog.getByText('Đóng',{exact:true}).click();await dialog.waitFor({state:'hidden'});
 await visible(page.getByTestId('loy-recover'));
 await page.getByTestId('loy-recover').click();
 await visible(dialog);
 // Recovery must use the exact original reason, payload and key.
 const input=dialog.locator('#loy-operations-reason');
 await visible(input);await input.fill(reason+' '+action);
 await dialog.getByRole('button',{name:'Xem lại',exact:true}).click();
 const request=page.waitForRequest(q=>new URL(q.url()).pathname==='/api/v1'+path&&q.method()==='PUT');
 const result=await apiResponse(page,path,'PUT',200,confirm);
 assert.equal((await request).headers()['idempotency-key'],key);
 assert.equal(result.revision,committed.revision);assert.equal(result.assigneeId,committed.assigneeId);
 assert.equal(result.cycleId,committed.cycleId);
 await dialog.waitFor({state:'hidden'});
 evidence.lostResponse={status:'PASS',action,redemptionId:id,revision:result.revision,sameKey:true};
 return result;
}
async function handover(page,id){
 await openDetail(page,id);
 const label='Bắt đầu bàn giao';
 await visible(page.getByRole('button',{name:label,exact:true}));
 await page.getByRole('button',{name:label,exact:true}).click();
 const dialog=page.getByRole('dialog');await visible(dialog);
 await dialog.getByLabel('Lý do',{exact:false}).fill(reason+' READY not required');
 await dialog.getByLabel('Mã chứng từ',{exact:false}).fill('F12-QA-HANDOVER');
 await dialog.getByRole('button',{name:'Xem lại',exact:true}).click();
 const result=await apiResponse(page,'/admin/loyalty/redemptions/'+id+'/actions','POST',200,()=>dialog.getByRole('button',{name:'Xác nhận',exact:true}).click());
 assert.equal(result.status,'HANDOVER_PENDING');
 await dialog.waitFor({state:'hidden'});return result;
}
async function waitRows(page,section,token){
 const prefix='/api/v1'+OPS+'/report-snapshots/';
 const response=await page.waitForResponse(r=>{const u=new URL(r.url());return u.origin==='http://127.0.0.1:8080'&&u.pathname.startsWith(prefix)&&u.pathname.endsWith('/rows')&&(!token||decodeURIComponent(u.pathname.slice(prefix.length,-5))===token)&&u.searchParams.get('section')===section&&r.request().method()==='GET'&&r.status()===200;},{timeout:30000});
 const actual=decodeURIComponent(new URL(response.url()).pathname.slice(prefix.length,-5));
 return {data:(await response.json()).data,token:actual};
}
async function setFilter(page,selector,value){
 const field=page.locator(selector);await visible(field);
 const tag=await field.evaluate(el=>el.tagName);
 if(tag==='SELECT')await field.selectOption(value);else await field.fill(value);
}
async function reportCreate(page,f){
 await page.goto(A+'/loyalty/reports');
 await visible(page.getByTestId('loy-report-create'));
 await setFilter(page,'#loy-report-program',f.programId);
 await setFilter(page,'#loy-report-reward',f.rewardId);
 const initial=waitRows(page,'ACCEPTED');
 const result=await apiResponse(page,OPS+'/report-snapshots','POST',200,()=>page.getByTestId('loy-report-create').click());
 assert.ok(result.token);assert.equal(result.filter.programId,f.programId);assert.equal(result.filter.rewardId,f.rewardId);
 assertMinimal(result);
 const first=await initial;assert.ok(first.token===result.token,'rows use exact created snapshot token');
 return {result,firstRows:first.data};
}
async function renderedReportRows(page,data,expectedCount,section){
 assert.ok(Array.isArray(data.items));assert.equal(data.items.length,expectedCount);assert.equal(data.totalItems,expectedCount);assertMinimal(data);
 const list=page.getByTestId('loy-report-rows');await visible(list);
 await page.waitForFunction(n=>document.querySelector('[data-testid="loy-report-rows"]')?.querySelectorAll('li').length===n,expectedCount);
 const marker={ACCEPTED:'Tiếp nhận',WORKLOAD:'Người phụ trách lúc ghi nhận',BACKLOG:'Người phụ trách tại snapshot',LEDGER:'Không áp dụng quy gán người phụ trách.'}[section];
 if(marker)await visible(list.getByText(marker,{exact:true}).first());
 for(const item of data.items)assert.ok((await list.innerText()).includes(item.redemptionId));
 if(section==='LEDGER')for(const item of data.items){const delta=item.pointsDelta>0?'+'+item.pointsDelta:item.pointsDelta<0?'−'+(-item.pointsDelta):'0';assert.ok((await list.innerText()).includes(delta));}
}
async function inspectReport(page,report,initial,f,db){
 const summary=compareReport(report,f,db);
 for(const [field,value] of [['accepted',summary.accepted],['workload',summary.workload],['backlog',summary.backlog],['net',summary.netPoints]]){
  const displayed=page.getByTestId('loy-summary-'+field);await visible(displayed);
  assert.ok((await displayed.innerText()).replaceAll('−','-').includes(String(value)),field+' rendered total');
 }
 await visible(page.getByText('Số bút toán ghi nhận: '+db.ledger.length+'.',{exact:true}));
 await renderedReportRows(page,initial,db.redemption.length,'ACCEPTED');
 const sections={ACCEPTED:initial};
 for(const [section,count] of [['WORKLOAD',db.events.length],['BACKLOG',1],['LEDGER',db.ledger.length]]){
  const wait=waitRows(page,section,report.token);
  const btn=page.getByTestId('loy-report-section-'+section);
  if(section==='WORKLOAD'){await btn.focus();await page.keyboard.press('Enter');}else await btn.click();
  const rows=await wait;assert.ok(rows.token===report.token,'drilldown uses exact snapshot token');sections[section]=rows.data;
  await renderedReportRows(page,sections[section],count,section);
 }
 for(const r of sections.ACCEPTED.items)assert.ok(db.redemption.some(x=>x.id===r.redemptionId));
 assert.equal(sections.BACKLOG.items[0].redemptionId,f.first);
 assert.equal(sections.BACKLOG.items[0].status,'HANDOVER_PENDING');
 for(const r of sections.WORKLOAD.items){
  const event=db.events.find(x=>String(x.id)===String(r.id));assert.ok(event,'canonical event id');
  assert.equal(r.redemptionId,event.redemption_id);assert.equal(r.action,event.action);
  assert.equal(r.assigneeId,event.operations_assignee_id);
  assert.equal(r.assignmentKnown,event.operations_assignment_known==='1');
  assert.equal(r.cycleId,event.operations_cycle_id);
 }
 for(const r of sections.LEDGER.items){
  const entry=db.ledger.find(x=>String(x.id)===String(r.id));assert.ok(entry,'canonical ledger id');
  assert.equal(r.redemptionId,entry.redemption_id);assert.equal(r.pointsDelta,Number(entry.available_delta));
 }
 // The proof excludes the opaque snapshot token and all credentials.
 evidence.report={summary,asOf:report.asOf,expiresAt:report.expiresAt,filter:report.filter,sections};
}
async function responsive(page,prefix){
 for(const [w,h] of [[1440,900],[768,1024],[390,844],[360,800],[844,390]]){
  await page.setViewportSize({width:w,height:h});
  await fit(page,prefix+'-'+w+'x'+h);
 }
 await page.setViewportSize({width:1440,height:900});
}

async function main(){
 const profile=await mkdtemp(join(tmpdir(),'loy-f12-native-'));
 let regular,managerContext;
 let current='startup';
 async function execute(name,fn){current=name;return step(name,fn);}
 try{
  const superToken=await auth('SUPER'),managerToken=await auth('ADMIN'),supportToken=await auth('SUPPORT'),warehouseToken=await auth('WAREHOUSE'),deniedToken=await auth('DENIED'),customerToken=await auth('CUSTOMER');
  const manager=await actorId(managerToken),support=await actorId(supportToken),warehouse=await actorId(warehouseToken);
  evidence.grants=await execute('SUPER_ADMIN grants explicit per-account F12 rights',async()=>{
   return [await grant(superToken,manager,permission.assign),await grant(superToken,manager,permission.prep),await grant(superToken,manager,permission.report),await grant(superToken,support,permission.prep)];
  });
  const f=await execute('Customer actual HTTP seeds two canonical redemptions with cancellation',()=>seed(managerToken,customerToken));
  const initial=await ops(managerToken,f.first);
  assert.equal(initial.revision,0);assert.match(initial.cycleId,uuid);assert.equal(initial.assigneeId,null);
  assert.equal(initial.assignmentKnown,true);assert.equal(initial.assigneeEligible,false);assert.equal(initial.preparation,'NOT_STARTED');
  assert.ok(initial.allowedActions.includes('ASSIGN'));assert.ok(initial.allowedActions.includes('PREPARE'));
  const unassigned=await ops(supportToken,f.first);assert.ok(!unassigned.allowedActions.includes('PREPARE'));
  await call(deniedToken,'GET',opsPath(f.first),403);
  save('before.json',snapshot(f));
  regular=await chromium.launch({headless:true});
  managerContext=await chromium.launchPersistentContext(profile,{headless:true,channel:'chromium',locale:'en-US',viewport:{width:1440,height:900},timezoneId:'Asia/Ho_Chi_Minh',reducedMotion:'reduce'});
  const m=await execute('Manager Admin authenticates in actual Chromium',()=>loginUi(managerContext,'ADMIN'));
  const sp=await execute('Operational Support authenticates',async()=>loginUi(await regular.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Ho_Chi_Minh'}),'SUPPORT'));
  const wh=await execute('Warehouse authenticates',async()=>loginUi(await regular.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Ho_Chi_Minh'}),'WAREHOUSE'));
  await execute('Operational STAFF cannot open report route',async()=>{
   await sp.goto(A+'/loyalty/reports');await visible(sp.getByText(/không có quyền|không được phép|truy cập bị từ chối/i).first());
   assert.equal(await sp.getByTestId('loy-report-create').count(),0);await fit(sp,'F12-staff-report-denied');
  });
  await execute('Initial metadata renders; assignment dialog keyboard Escape restores focus',async()=>{
   await openDetail(m,f.first);await readMeta(m,initial);
   const action=m.getByTestId('loy-action-ASSIGN');await action.focus();await m.keyboard.press('Enter');
   const dialog=m.getByRole('dialog');await visible(dialog);
   const select=dialog.locator('#loy-assignee-select');await visible(select);
   await m.waitForFunction(id=>Array.from(document.querySelectorAll('#loy-assignee-select option')).some(o=>o.value===id),support);
   const candidates=await select.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value).filter(Boolean));
   assert.ok(candidates.includes(support)&&candidates.includes(warehouse));assert.ok(!candidates.includes(manager));
   await m.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   await m.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='loy-action-ASSIGN');
   await fit(m,'F12-detail-initial');
  });
  const assigned=await execute('Manager assigns support; actual committed response lost then same-key recovery',async()=>{
   const a=await operation(m,f.first,'ASSIGN',{assignee:support,lost:true});
   assert.equal(a.assigneeId,support);assert.equal(a.preparation,'NOT_STARTED');assert.equal(a.cycleId,initial.cycleId);assert.equal(a.revision,initial.revision+1);
   await readMeta(m,a);await fit(m,'F12-assigned-support');return a;
  });
  const preparing=await execute('Assigned Support with explicit prep starts preparation; assignment does not grant handover',async()=>{
   await openDetail(sp,f.first);await readMeta(sp,assigned);
   assert.equal(await sp.getByRole('button',{name:'Bắt đầu bàn giao',exact:true}).count(),0);
   assert.equal(await sp.getByTestId('loy-action-ASSIGN').count(),0);
   const a=await operation(sp,f.first,'PREPARE');assert.equal(a.preparation,'PREPARING');
   assert.equal(a.assigneeId,support);assert.equal(a.revision,assigned.revision+1);await readMeta(sp,a);await fit(sp,'F12-support-preparing');
   return a;
  });
  await execute('SUPER_ADMIN revokes support preparation-write; open session loses action and grant restores it',async()=>{
   const revoked=await grant(superToken,support,permission.prep,'INHERIT');
   assert.equal(revoked.allowed,false);
   await call(supportToken,'PUT',opsPath(f.first)+'/preparation',403,{revision:preparing.revision,preparation:'READY',reason},randomUUID());
   await openDetail(sp,f.first);await readMeta(sp,preparing);
   await visible(sp.getByText('Không có thao tác phân công hoặc chuẩn bị được phép ở trạng thái hiện tại.',{exact:true}));
   assert.equal(await sp.getByTestId('loy-action-READY').count(),0);
   await grant(superToken,support,permission.prep,'ALLOW');
   await openDetail(sp,f.first);await visible(sp.getByTestId('loy-action-READY'));
  });
  const ready=await execute('Assigned Support transitions to READY',async()=>{
   const a=await operation(sp,f.first,'READY');assert.equal(a.preparation,'READY');assert.equal(a.revision,preparing.revision+1);
   await readMeta(sp,a);await fit(sp,'F12-support-ready');return a;
  });
  const reopened=await execute('Manager REOPEN with reason restores PREPARING',async()=>{
   await openDetail(m,f.first);await readMeta(m,ready);
   const a=await operation(m,f.first,'REOPEN');assert.equal(a.preparation,'PREPARING');assert.equal(a.revision,ready.revision+1);await readMeta(m,a);
   return a;
  });
  const unassigned2=await execute('Manager unassigns without resetting preparation',async()=>{
   const a=await operation(m,f.first,'UNASSIGN');assert.equal(a.assigneeId,null);
   assert.equal(a.preparation,'PREPARING');assert.equal(a.revision,reopened.revision+1);
   await readMeta(m,a);await fit(m,'F12-manager-unassigned');
   const old=await ops(supportToken,f.first);assert.ok(!old.allowedActions.includes('READY'));return a;
  });
  const reassign=await execute('Manager assigns warehouse; same cycle/preparation retained',async()=>{
   const a=await operation(m,f.first,'ASSIGN',{assignee:warehouse});assert.equal(a.assigneeId,warehouse);
   assert.equal(a.preparation,'PREPARING');assert.equal(a.revision,unassigned2.revision+1);
   assert.equal(a.cycleId,initial.cycleId);await readMeta(m,a);await fit(m,'F12-assigned-warehouse');
   await responsive(m,'F12-detail');
   return a;
  });
  await execute('Actual queue renders assigned warehouse and preparation',async()=>{
   await m.goto(A+'/loyalty/redemptions');
   const row=m.getByTestId('loy-queue-operations-'+f.first);await visible(row);
   await m.waitForFunction(v=>{const e=document.querySelector('[data-testid="'+v.testId+'"]');return e?.textContent?.includes(v.assignee)&&e?.textContent?.includes('Đang chuẩn bị');},{testId:'loy-queue-operations-'+f.first,assignee:warehouse});
   await fit(m,'F12-queue-operations');
  });
  await execute('Warehouse actual handover succeeds despite preparation not READY; metadata freezes',async()=>{
   await handover(wh,f.first);
   const frozen=await ops(managerToken,f.first);assert.equal(frozen.preparation,'PREPARING');assert.equal(frozen.assigneeId,warehouse);assert.equal(frozen.cycleId,reassign.cycleId);assert.equal(frozen.allowedActions.length,0);
   await openDetail(m,f.first);await readMeta(m,frozen);assert.equal(await m.getByTestId('loy-action-ASSIGN').count(),0);await fit(m,'F12-handover-frozen');
  });
  await execute('Manager actual operations history renders every command and initial cycle',async()=>{
   const data=await apiResponse(m,opsPath(f.first)+'/history','GET',200,()=>m.getByRole('button',{name:'Xem lịch sử phân công và chuẩn bị',exact:true}).click());
   assert.equal(data.items.length,7);assert.equal(data.totalItems,7);
   const section=m.locator('section[aria-label="Lịch sử phân công và chuẩn bị"]');await visible(section);
   await m.waitForFunction(()=>document.querySelector('section[aria-label="Lịch sử phân công và chuẩn bị"]')?.querySelectorAll('li').length===7);
   const rendered=await section.innerText();
   for(const row of data.items.filter(r=>r.action!=='CREATE_CYCLE')){
    assert.ok(rendered.includes(row.actorId));assert.ok(rendered.includes(row.reason));
   }
   evidence.operationsHistory=data.items;
   await fit(m,'F12-operations-history');
  });
  const db=await execute('Read-only canonical V88 metadata/history plus business ledger proof',async()=>{
   const b=snapshot(f);save('after.json',b);
   const before=JSON.parse(fs.readFileSync(out+'/before.json','utf8'));
   assert.deepEqual(b.ledger,before.ledger);assert.deepEqual(b.reward,before.reward);assert.deepEqual(b.customer,before.customer);assert.deepEqual(b.orders,before.orders);
   const history=b.history.filter(x=>x.redemption_id===f.first);
   assert.equal(history.filter(x=>x.action==='CREATE_CYCLE').length,1);
   const commands=history.filter(x=>['ASSIGN','REASSIGN','PREPARE','READY','REOPEN','UNASSIGN'].includes(x.action));
   assert.equal(commands.length,6,'exactly one command audit per successful metadata mutation');
   assert.equal(history.length,7,'one initial cycle record plus six metadata commands');
   assert.deepEqual(commands.map(x=>x.action),['ASSIGN','PREPARE','READY','REOPEN','UNASSIGN','ASSIGN']);
   assert.deepEqual(commands.map(x=>x.actor_id),[manager,support,support,manager,manager,manager]);
   assert.deepEqual(commands.map(x=>Number(x.revision)),[1,2,3,4,5,6]);
   assert.ok(commands.every(x=>x.reason?.startsWith(reason)));
   for(const row of evidence.operationsHistory){
    const canonical=history.find(x=>Number(x.revision)===row.revision&&x.action===row.action);assert.ok(canonical);
    assert.equal(row.actorId,canonical.actor_id);assert.equal(row.reason,canonical.reason);assert.equal(row.scope,canonical.permission_scope);
    assert.equal(row.scope,row.action==='CREATE_CYCLE'?'LIFECYCLE':'GLOBAL');
    if(row.action!=='CREATE_CYCLE'){
     for(const [read,prefix] of [[row.before,'before_'],[row.after,'after_']]){
      assert.equal(read.cycleId,canonical[prefix+'cycle_id']);assert.equal(read.assigneeId,canonical[prefix+'assignee_id']);
      assert.equal(read.assignmentKnown,canonical[prefix+'assignment_known']==='1');assert.equal(read.preparation,canonical[prefix+'preparation']);
     }
    }
   }
   const e=b.events.filter(x=>x.redemption_id===f.first);
   const acceptedEvent=e.find(x=>x.action==='ACCEPTED'),handoverEvent=e.find(x=>x.action==='BEGIN_HANDOVER');
   assert.ok(acceptedEvent&&handoverEvent);assert.equal(acceptedEvent.operations_assignee_id,null);assert.equal(handoverEvent.operations_assignee_id,warehouse);
   assert.equal(acceptedEvent.operations_assignment_known,'1');assert.equal(handoverEvent.operations_assignment_known,'1');
   assert.equal(handoverEvent.operations_cycle_id,initial.cycleId);
   return b;
  });
  const report=await execute('Manager actual report snapshot and all four sections match canonical SQL and immutable event assignment',async()=>{
   const {result,firstRows}=await reportCreate(m,f);await inspectReport(m,result,firstRows,f,db);await fit(m,'F12-report');
   await responsive(m,'F12-report');
   return result;
  });
  await execute('Native Chromium Page Zoom 125% actual detail + report',async()=>{
   const settings=await managerContext.newPage();await settings.goto('chrome://settings/appearance');
   const zoom=settings.getByRole('combobox',{name:/page zoom/i});await zoom.selectOption('1.25');assert.equal(await zoom.inputValue(),'1.25');
   await settings.screenshot({path:out+'/F12-native-125-settings.png'});
   const zoomDetail=await managerContext.newPage();await openDetail(zoomDetail,f.first);
   await zoomDetail.waitForFunction(()=>innerWidth===1152&&innerHeight===720,undefined,{timeout:15000});
   await fit(zoomDetail,'F12-detail-native-125');
   const zoomReport=await managerContext.newPage();
   const secondSnapshot=await reportCreate(zoomReport,f);assert.ok(secondSnapshot.result.token!==report.token,'second independent snapshot');
   compareReport(secondSnapshot.result,f,db);
   await renderedReportRows(zoomReport,secondSnapshot.firstRows,db.redemption.length,'ACCEPTED');
   await zoomReport.waitForFunction(()=>innerWidth===1152&&innerHeight===720,undefined,{timeout:15000});
   await fit(zoomReport,'F12-report-native-125');
   evidence.nativeZoom={setting:1.25,layoutViewport:[1152,720],physicalViewport:[1440,900]};
   await zoomDetail.close();await zoomReport.close();await settings.close();
  });
  await execute('SUPER_ADMIN revokes report; current snapshot read and reopened UI reject without stale rows',async()=>{
   const path=OPS+'/report-snapshots/'+encodeURIComponent(report.token)+'/rows?section=ACCEPTED&page=0&size=20';
   await call(managerToken,'GET',path,200);
   await grant(superToken,manager,permission.report,'INHERIT');
   await call(managerToken,'GET',path,403);
   await m.reload();await visible(m.getByText(/không có quyền|không được phép|truy cập bị từ chối/i).first());
   assert.equal(await m.getByTestId('loy-report-rows').count(),0);assert.equal(await m.getByTestId('loy-report-create').count(),0);
   await fit(m,'F12-report-revoked');
  });
 }catch(e){
  let detail=String(e?.message||'').slice(0,1500);
  for(const [k,v] of Object.entries(process.env))if(/PASSWORD|SECRET|TOKEN|EMAIL/.test(k)&&v?.length>3)detail=detail.split(v).join('[redacted]');
  detail=detail.replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[redacted]');
  detail=safePath(detail);
  fs.writeFileSync(out+'/failure.txt',current+' '+e?.name+'\n'+detail);
  console.error('F12 actual UI blocked/failed at stage:',current,e?.name||'Error');process.exitCode=1;
 }finally{
  if(managerContext)await managerContext.close();
  if(regular)await regular.close();
  await rm(profile,{recursive:true,force:true});
  save('ui-results.json',results);save('f12-evidence.json',evidence);
 }
}
await main();
