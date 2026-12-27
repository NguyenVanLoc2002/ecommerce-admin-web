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
const log = (actor,method,path,status) => fs.appendFileSync(out+'/http.tsv',[actor,method,path,status].join('\t')+'\n');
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
 assert.equal(r.status,status,method+' '+path);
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
  history:sqlRows('SELECT id,redemption_id,revision,action,actor_id,occurred_at,reason,before_cycle_id,before_assignee_id,before_assignment_known,before_preparation,after_cycle_id,after_assignee_id,after_assignment_known,after_preparation FROM loyalty_operations_history WHERE redemption_id IN '+ids+' ORDER BY id'),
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
 assert.equal(Object.values(s.backlogByStatus).reduce((a,b)=>a+b,0),1);
 const d=db.ledger.filter(r=>r.source_type==='REDEMPTION_DEBIT').reduce((a,b)=>a+Number(b.available_delta),0);
 const r=db.ledger.filter(r=>r.source_type==='REDEMPTION_REVERSAL').reduce((a,b)=>a+Number(b.available_delta),0);
 assert.equal(d,-160);assert.equal(r,80);assert.equal(s.debitPoints,d);assert.equal(s.reversalPoints,r);assert.equal(s.netPoints,d+r);
 assert.ok(db.ledger.every(r=>r.qualifying_delta==='0'&&r.recovery_delta==='0'&&r.tier_before===r.tier_after));
 assert.equal(db.customer[0].loyalty_points,'420');assert.equal(db.customer[0].qualifying_points,'600');assert.equal(db.customer[0].membership_recovery_points,'0');assert.equal(db.orders[0].order_count,'0');
 return {status:'PASS',accepted:db.redemption.length,workload:db.events.length,backlog:1,debitPoints:d,reversalPoints:r,netPoints:d+r,assignmentKnown:known,assignmentUnknown:db.events.length-known};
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
