import { chromium, expect, test, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureApi } from '../e2e/wave-0-fixtures';
import type { Redemption } from '../src/features/loyalty/types/loyalty.types';
import type {
  OperationsCapabilities, OperationsCommand, RedemptionOperations, ReportRow, ReportSnapshot,
} from '../src/features/loyalty/types/loyaltyOperations.types';

const id = '63000000-0000-4000-8000-000000000001';
const staff = '63000000-0000-4000-8000-000000000002';
const manager = '63000000-0000-4000-8000-000000000003';
const cycle = '63000000-0000-4000-8000-000000000004';
const at = '2026-12-26T17:00:00.123456Z';
const detailUrl = '/loyalty/redemptions/' + id;
const reportUrl = '/loyalty/reports';
const redemption: Redemption = {
  redemptionId: id, rewardId: id, programId: id, customerId: id, rewardName: 'Quà mẫu Indigo',
  rewardVersion: 1, points: 80, availablePoints: 420, status: 'ACCEPTED',
  acceptedAt: at, targetAt: '2026-12-30T17:00:00Z', receivedAt: null, reviewRequired: false,
  events: [], restockPending: false,
};
const paginated = <T,>(items: T[], page = 0, size = 20, total = items.length) => ({
  items, page, size, totalItems: total, totalPages: Math.ceil(total / size), hasNext: (page+1)*size < total, hasPrevious: page > 0,
});

/** Synthetic UI/geometry fixture only. Actual API proof is run separately on MariaDB/Redis. */
async function setup(page: Page, role: 'ADMIN' | 'STAFF' = 'ADMIN', options: { unknown?: boolean; report?: boolean; history?: boolean } = {}) {
  await fixtureApi(page, role);
  const principal = role === 'ADMIN' ? manager : staff;
  let capability: OperationsCapabilities = { assignmentManage: role === 'ADMIN', preparationWrite: true, reportRead: role === 'ADMIN' && options.report !== false };
  let state: RedemptionOperations = { redemptionId: id, revision: 0, cycleId: options.unknown ? null : cycle, assigneeId: role === 'STAFF' ? staff : null,
    assignmentKnown: !options.unknown, assigneeEligible: role === 'STAFF', preparation: options.unknown ? null : 'NOT_STARTED',
    allowedActions: role === 'ADMIN' ? ['ASSIGN', 'PREPARE'] : ['PREPARE'] };
  const writes: { key: string; body: OperationsCommand['body'] }[] = [];
  const receipts=new Map<string,RedemptionOperations>();
  let lose = false, stale = false, denyRows = false, expireRows = false, overflow = false;
  const detailCalls: { token: string; section: string; page: number }[] = [];
  let reportPosts=0;
  await page.route(url=>url.pathname==='/api/v1/admin/permissions/me', route=>route.fulfill({json:{success:true,data:{
    userId:principal,active:true,roles:[role],scope:{type:'GLOBAL',key:''},version:'1',permissions:[],
  }}}));
  await page.route(url=>url.pathname.startsWith('/api/v1/admin/loyalty/'), async route=>{
    const url=new URL(route.request().url());const path=url.pathname.replace('/api/v1/admin/loyalty','');
    const ok=(data:unknown)=>route.fulfill({json:{success:true,data}});
    const error=(code:string,status:number)=>route.fulfill({status,json:{success:false,code,message:code,path:url.pathname,timestamp:at}});
    if(path==='/capabilities')return ok(options.history===false?['READ']:['READ','HISTORY']);
    if(path==='/redemptions')return ok(paginated([redemption]));
    if(path==='/redemptions/'+id)return ok(redemption);
    if(path==='/operations/capabilities')return ok(capability);
    if(path==='/operations/redemptions')return ok([state]);
    if(path==='/operations/assignees')return capability.assignmentManage ? ok([{id:staff,displayName:'Nhân viên kho mẫu'}]) : error('FORBIDDEN',403);
    if(path==='/redemptions/'+id+'/operations')return ok(state);
    if(path.endsWith('/operations/history'))return ok(paginated([]));
    if(path.endsWith('/assignment')||path.endsWith('/preparation')){
      const key=route.request().headers()['idempotency-key']??'';
      const body=route.request().postDataJSON() as OperationsCommand['body'];
      writes.push({key,body});
      if(('assigneeId' in body && !capability.assignmentManage) || ('preparation' in body && !capability.preparationWrite))return error('FORBIDDEN',403);
      const existing=receipts.get(key);if(existing)return ok(existing);
      if(stale||body.revision!==state.revision)return error('CONCURRENT_MODIFICATION',409);
      state={...state,revision:state.revision+1};
      if('assigneeId' in body){state={...state,assigneeId:body.assigneeId,assignmentKnown:true,assigneeEligible:!!body.assigneeId};}
      else state={...state,preparation:body.preparation};
      state.allowedActions=role==='ADMIN'?['ASSIGN',...(state.assigneeId?['UNASSIGN' as const]:[]),state.preparation==='READY'?'REOPEN':state.preparation==='PREPARING'?'READY':'PREPARE']:[state.preparation==='PREPARING'?'READY':'PREPARE'];
      receipts.set(key,{...state});
      if(lose){lose=false;return route.abort('failed');}
      return ok(state);
    }
    if(path==='/operations/report-snapshots'){
      reportPosts++;
      if(!capability.reportRead)return error('FORBIDDEN',403);
      if(overflow)return error('VALIDATION_ERROR',422);
      const body=route.request().postDataJSON() as ReportSnapshot['filter'];
      const report:ReportSnapshot={token:'fixture-token-'+reportPosts,asOf:at,expiresAt:new Date(Date.now()+300000).toISOString(),
        filter:{fromDate:body.fromDate,toDate:body.toDate,programId:body.programId??null,rewardId:body.rewardId??null},
        summary:{acceptedCount:22,recordedWorkloadCount:24,fulfilledCount:2,replacementFulfilledCount:1,backlogCount:4,ledgerEntryCount:23,debitPoints:-1760,reversalPoints:80,netPoints:-1680,workloadAssignmentKnownCount:23,workloadAssignmentUnknownCount:1,workloadByAction:{FULFILL:2,FULFILL_REPLACEMENT:1},backlogByStatus:{ACCEPTED:4},backlogByAssignee:{UNASSIGNED:4},backlogByStatusAndAssignee:{ACCEPTED:{UNASSIGNED:4}}}};
      return ok(report);
    }
    if(path.endsWith('/rows')){
      const section=url.searchParams.get('section')??'',pageNo=Number(url.searchParams.get('page')),size=Number(url.searchParams.get('size'));
      detailCalls.push({token:path.split('/').at(-2)??'',section,page:pageNo});
      if(denyRows||!capability.reportRead)return error('FORBIDDEN',403);
      if(expireRows)return error('CONCURRENT_MODIFICATION',409);
      const row:ReportRow={id:'row-'+pageNo,redemptionId:id,programId:id,rewardId:id,occurredAt:at,action:section==='LEDGER'?'REDEMPTION_DEBIT':'FULFILL',status:null,assigneeId:null,assignmentKnown:false,cycleId:null,pointsDelta:section==='LEDGER'?-80:null};
      return ok(paginated([row],pageNo,size,22));
    }
    return error('NOT_FOUND',404);
  });
  return {writes,detailCalls,reportPosts:()=>reportPosts,lose:()=>{lose=true;},stale:()=>{stale=true;},denyReport:()=>{denyRows=true;},
    expire:()=>{expireRows=true;},overflow:()=>{overflow=true;}, revoke:()=>{capability={assignmentManage:false,preparationWrite:false,reportRead:false};}};
}
async function openDetail(page:Page){await page.goto(detailUrl);await expect(page.getByTestId('loy-operations-panel')).toBeVisible();await expect(page.getByTestId('loy-preparation')).toBeVisible();}
async function startAssign(page:Page){await page.getByTestId('loy-action-ASSIGN').click();await page.locator('#loy-assignee-select').selectOption(staff);await page.locator('#loy-operations-reason').fill('Lý do fixture');await page.getByRole('button',{name:'Xem lại',exact:true}).click();}
async function openReport(page:Page){await page.goto(reportUrl);await page.getByTestId('loy-report-create').click();await expect(page.getByTestId('loy-summary-accepted')).toHaveText('22');await expect(page.getByTestId('loy-report-rows')).toBeVisible();}
async function fit(page:Page){await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);}

test('F12 assignment uses same idempotency key after actual UI reload and recovers original revision',async({page})=>{
  const fixture=await setup(page);await openDetail(page);
  fixture.lose();await startAssign(page);await page.getByTestId('loy-operation-confirm').click();
  await expect(page.getByRole('button',{name:'Kiểm tra lại đúng yêu cầu'})).toBeVisible();
  await page.reload();await expect(page.getByTestId('loy-recover')).toBeVisible();
  await page.getByTestId('loy-recover').click();await page.locator('#loy-operations-reason').fill('Lý do fixture');
  await page.getByRole('button',{name:'Xem lại',exact:true}).click();await page.getByTestId('loy-operation-confirm').click();
  await expect(page.getByTestId('loy-assignee')).toHaveText(staff);await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(fixture.writes).toHaveLength(2);expect(fixture.writes[0]).toEqual(fixture.writes[1]);
  expect(fixture.writes[0].body.revision).toBe(0);
});
test('F12 stale, legacy UNKNOWN and staff role deny',async({page})=>{
  const f=await setup(page,'ADMIN',{unknown:true});await openDetail(page);
  await expect(page.getByTestId('loy-preparation')).toContainText('UNKNOWN');
  await expect(page.getByTestId('loy-assignee')).toContainText('UNKNOWN');
  await startAssign(page);f.stale();await page.getByTestId('loy-operation-confirm').click();
  await expect(page.getByRole('button',{name:'Tải lại phiên bản'})).toBeVisible();
  await page.getByRole('button',{name:'Tải lại phiên bản'}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  const staffPage=await page.context().newPage();await setup(staffPage,'STAFF');await openDetail(staffPage);
  await expect(staffPage.getByTestId('loy-action-ASSIGN')).toHaveCount(0);await expect(staffPage.getByTestId('loy-action-PREPARE')).toBeVisible();
  await staffPage.goto(reportUrl);await expect(staffPage.getByText('Không có quyền truy cập')).toBeVisible();await staffPage.close();
});
test('F12 report same snapshot across section/page, no ledger link without HISTORY and revoke',async({page})=>{
  const f=await setup(page,'ADMIN',{history:false});await openReport(page);
  await expect(page.getByTestId('loy-summary-net')).toHaveText('−1.680');
  await page.getByTestId('loy-report-section-LEDGER').click();
  await expect(page.getByTestId('loy-report-rows')).toContainText('−80');
  await expect(page.getByRole('link',{name:'Xem sổ điểm',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Trang sau'}).click();
  await expect.poll(()=>f.detailCalls.at(-1)?.page).toBe(1);
  expect(new Set(f.detailCalls.map(x=>x.token)).size).toBe(1);expect(f.reportPosts()).toBe(1);
  expect(page.url()).not.toContain('fixture-token');
  f.denyReport();await page.getByRole('button',{name:'Trang trước'}).click();
  await expect(page.getByText('Không có quyền truy cập')).toBeVisible();
  await expect(page.getByTestId('loy-summary-net')).toHaveCount(0);
});
test('F12 period validation, explicit overflow and expiry recovery',async({page})=>{
  const f=await setup(page);await page.goto(reportUrl);
  await page.locator('#loy-report-from').fill('2026-01-01');await page.locator('#loy-report-to').fill('2026-04-01');
  await page.getByTestId('loy-report-create').click();await expect(page.getByRole('alert')).toContainText('90 ngày');expect(f.reportPosts()).toBe(0);
  await page.locator('#loy-report-to').fill('2026-03-31');
  f.overflow();await page.getByTestId('loy-report-create').click();await expect(page.getByRole('alert')).toContainText('vượt giới hạn');
  await expect(page.getByTestId('loy-summary-net')).toHaveCount(0);
  // Recovery is tested from a fresh authorized report, never auto POST.
  const other=await page.context().newPage();const next=await setup(other);await openReport(other);next.expire();
  await other.getByTestId('loy-report-section-LEDGER').click();await expect(other.getByRole('alert')).toContainText('hết hạn');
  await expect(other.getByTestId('loy-summary-net')).toHaveCount(0);expect(next.reportPosts()).toBe(1);
  await other.close();
});

for(const [width,height] of [[1440,900],[1280,800],[1024,768],[768,1024],[390,844],[360,780],[844,390]]){
  test(`F12 LOY107 UI fixture responsive ${width}x${height}`,async({page},info)=>{
    await page.setViewportSize({width,height});await setup(page);await openDetail(page);await fit(page);
    await page.locator('[data-testid="loy-operations-panel"]').scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath(`LOY-107-detail-${width}x${height}.png`),animations:'disabled'});
    const trigger=page.getByTestId('loy-action-ASSIGN');
    await trigger.focus();await page.keyboard.press('Enter');await expect(page.getByRole('dialog')).toBeVisible();await fit(page);
    await expect(page.getByRole('button',{name:'Xem lại',exact:true})).toBeInViewport();
    await page.screenshot({path:info.outputPath(`LOY-107-assignment-${width}x${height}.png`),animations:'disabled'});
    await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
    await openReport(page);await fit(page);
    await page.screenshot({path:info.outputPath(`LOY-107-report-${width}x${height}.png`),fullPage:width===1440,animations:'disabled'});
  });
}
test('F12 native Chromium zoom125 and keyboard focus',async({baseURL},info)=>{
  const profile=await mkdtemp(join(tmpdir(),'loy107-native-'));
  try{
    const context=await chromium.launchPersistentContext(profile,{baseURL,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,channel:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?undefined:'chromium',locale:'en-US',viewport:{width:1440,height:900},reducedMotion:'reduce'});
    try{
      const settings=await context.newPage();await settings.goto('chrome://settings/appearance');
      const zoom=settings.getByRole('combobox',{name:/page zoom/i});await zoom.selectOption('1.25');await expect(zoom).toHaveValue('1.25');
      const page=await context.newPage();await setup(page);await openDetail(page);
      await expect.poll(()=>page.evaluate(()=>[innerWidth,innerHeight])).toEqual([1152,720]);await fit(page);
      await page.getByTestId('loy-action-ASSIGN').focus();await page.keyboard.press('Enter');await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.getByRole('button',{name:'Xem lại',exact:true})).toBeInViewport();
      await page.screenshot({path:info.outputPath('LOY-107-assignment-native-125.png'),animations:'disabled'});
      await page.keyboard.press('Escape');await expect(page.getByTestId('loy-action-ASSIGN')).toBeFocused();
      await openReport(page);await fit(page);
      await page.screenshot({path:info.outputPath('LOY-107-report-native-125.png'),animations:'disabled'});
    }finally{await context.close();}
  }finally{await rm(profile,{recursive:true,force:true});}
});
