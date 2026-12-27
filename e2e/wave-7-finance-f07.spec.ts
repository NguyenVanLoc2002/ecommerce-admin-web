import { chromium, expect, test, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureApi } from './wave-0-fixtures';
import { metricKeys, type Detail, type DetailMethod, type Metric, type MetricKey, type Row, type Summary } from '../src/features/finance/financeTypes';
const base='/finance?fromDate=2025-03-03&toDate=2025-03-05&method=ALL';
const asOf='2025-03-05T10:00:00Z';
const cashRows: Row[] = Array.from({length:25},(_,i)=>({
  kind:'COLLECTION',id:'collect-'+i,orderCode:'FIN-'+String(10000+i),paymentCode:'PAY-'+i,refundCode:null,
  method:i<5?'COD':'ONLINE',recordedAt:i<12?'2025-03-03T08:00:00Z':i<23?'2025-03-04T08:00:00Z':'2025-03-05T08:00:00Z',
  source:i<5?'PAYMENT_COD_V1':'PAYMENT_CALLBACK_V1',sourceStatus:'PAID',
  signedAmount:'400000.00',metricContribution:'400000.00',coverage:'AVAILABLE',
}));
cashRows.push({kind:'REFUND',id:'refund-1',orderCode:'FIN-10000',paymentCode:'PAY-0',refundCode:'RF-FIN-001',
  method:'ONLINE',recordedAt:'2025-03-05T09:00:00Z',source:'REFUND_FINALIZE_V1',sourceStatus:'COMPLETED',
  signedAmount:'-1500000.00',metricContribution:'-1500000.00',coverage:'AVAILABLE'});
cashRows.sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt)||b.id.localeCompare(a.id));
const dayOf=(iso:string)=>iso.slice(0,10);
const value=(n:bigint)=>String(n)+'.00';
const metric=(amount:string,count=0,basis='RECORDED_EVENT'):Metric=>({coverage:'AVAILABLE',value:amount,knownSubtotal:amount,knownCount:count,missingCount:0,undatedEvidence:false,reason:null,basis});
const noReconciliation:Metric={coverage:'NOT_AVAILABLE',value:null,knownSubtotal:null,knownCount:0,missingCount:null,undatedEvidence:false,reason:'NO_AUTHORITATIVE_RECONCILIATION_SOURCE',basis:'RECONCILIATION'};
const cashAmount=(rows:Row[],key:MetricKey)=>{
  const relevant=rows.filter(r=>key==='NET_RECORDED'||(key==='RECORDED_COLLECTED'?r.kind==='COLLECTION':r.kind==='REFUND'));
  const total=relevant.reduce((a,r)=>a+BigInt(r.signedAmount!.split('.')[0])*(key==='RECORDED_REFUNDED'?-1n:1n),0n);
  return metric(value(total),relevant.length);
};
function metrics(rows:Row[],partial=false):Record<MetricKey,Metric>{
  const collected=cashAmount(rows,'RECORDED_COLLECTED'),net=cashAmount(rows,'NET_RECORDED');
  const result:Record<MetricKey,Metric>={RECORDED_COLLECTED:collected,RECORDED_REFUNDED:cashAmount(rows,'RECORDED_REFUNDED'),NET_RECORDED:net,
    ORDER_GROSS:metric('1500000.00',5,'ORDER_CREATION_COHORT'),CANCELLED_VALUE:metric('200000.00',1,'ORDER_CREATION_COHORT'),
    OUTSTANDING:metric('800000.00',2,'ORDER_CREATION_COHORT_AS_OF'),COD_AWAITING_COLLECTION:metric('300000.00',1,'ORDER_CREATION_COHORT_AS_OF'),COD_RECONCILIATION:noReconciliation};
  if(partial)for(const k of ['RECORDED_COLLECTED','NET_RECORDED'] as const)result[k]={...result[k],coverage:'PARTIAL',value:null,missingCount:null,undatedEvidence:true,reason:'UNDATED_SOURCE'};
  return result;
}
async function setup(page:Page, options:{partial?:boolean;read?:boolean;staff?:boolean;limit?:boolean}={}) {
  const role=options.staff?'STAFF':'ADMIN';
  await fixtureApi(page,role);
  let allowed=options.read!==false,stale=false,limit=options.limit===true,calls=0;
  const detailCalls:{token:string;page:number;metric:string}[]=[];
  const summaries=new Map<string,{summary:Summary;rows:Row[]}>();
  await page.route(url=>url.pathname==='/api/v1/admin/permissions/me',route=>route.fulfill({json:{success:true,data:{
    userId:'1',active:true,roles:[role],scope:{type:'GLOBAL',key:''},version:'1:1',
    permissions:[{code:'finance.read',allowed},{code:'order.read',allowed:true}],
  }}}));
  await page.route(url=>url.pathname.startsWith('/api/v1/admin/finance/'),async route=>{
    const url=new URL(route.request().url());
    const reject=(status:number,code:string)=>route.fulfill({status,json:{success:false,code,message:code,path:url.pathname,timestamp:asOf}});
    if(!allowed)return reject(403,'FORBIDDEN');
    if(url.pathname.endsWith('/summary')){
      calls++;
      if(limit)return reject(422,'VALIDATION_ERROR');
      const fromDate=url.searchParams.get('fromDate')!,toDate=url.searchParams.get('toDate')!,method=(url.searchParams.get('method')??'ALL') as Summary['method'];
      const rows=cashRows.filter(r=>dayOf(r.recordedAt)>=fromDate&&dayOf(r.recordedAt)<=toDate&&(method==='ALL'||r.method===method));
      const token='TEST_TOKEN_'+calls.toString().padStart(32,'0');
      const days=['2025-03-03','2025-03-04','2025-03-05'].filter(d=>d>=fromDate&&d<=toDate);
      const methods:DetailMethod[]=method==='ALL'?['COD','ONLINE','EXCHANGE']:[method];
      const summary:Summary={fromDate,toDate,method,reportToken:token,expiresAt:new Date(Date.now()+300000).toISOString(),asOf,
        fromInclusive:fromDate+'T00:00:00+07:00',toExclusive:'2025-03-06T00:00:00+07:00',zone:'Asia/Ho_Chi_Minh',scope:'GLOBAL',basis:'RECORDED',currency:'VND',
        metrics:metrics(rows,options.partial),series:days.map(date=>({date,method:null,metrics:metrics(rows.filter(r=>dayOf(r.recordedAt)===date),options.partial)})),
        byMethod:methods.map(m=>({date:null,method:m,metrics:metrics(rows.filter(r=>r.method===m),options.partial)}))};
      summaries.set(token,{summary,rows});
      return route.fulfill({json:{success:true,data:summary}});
    }
    const token=url.searchParams.get('reportToken')!,pageNo=Number(url.searchParams.get('page')),key=url.searchParams.get('metricKey') as MetricKey;
    detailCalls.push({token,page:pageNo,metric:key});
    if(stale){stale=false;return reject(409,'CONCURRENT_MODIFICATION');}
    const s=summaries.get(token);
    if(!s||!metricKeys.includes(key))return reject(409,'CONCURRENT_MODIFICATION');
    const day=url.searchParams.get('day'),group=url.searchParams.get('method');
    const sub=s.rows.filter(r=>(!day||dayOf(r.recordedAt)===day)&&(!group||r.method===group));
    const rows=sub.filter(r=>key==='NET_RECORDED'||key==='RECORDED_COLLECTED'&&r.kind==='COLLECTION'||key==='RECORDED_REFUNDED'&&r.kind==='REFUND')
      .map(r=>key==='RECORDED_REFUNDED'?{...r,metricContribution:r.signedAmount!.replace('-','')}:r);
    const detail:Detail={reportToken:token,metricKey:key,asOf:s.summary.asOf,metric:metrics(sub,options.partial)[key],
      page:pageNo,size:25,totalRows:rows.length,rows:rows.slice(pageNo*25,pageNo*25+25)};
    return route.fulfill({json:{success:true,data:detail}});
  });
  return {calls:()=>calls,detailCalls,revoke:()=>{allowed=false;},stale:()=>{stale=true;},recover:()=>{limit=false;}};
}
async function open(page:Page){
  await page.goto(base);
  await expect(page.locator('[data-frame="FIN-101"]')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Tổng quan tài chính'})).toBeVisible();
  await expect(page.getByTestId('finance-value-NET_RECORDED')).toBeVisible();
}
async function fit(page:Page) {
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
}
async function enterNet(page:Page) {
  const card=page.getByRole('link').filter({has:page.getByTestId('finance-value-NET_RECORDED')});
  await card.focus();await page.keyboard.press('Enter');
  await expect(page.locator('[data-frame="FIN-102"]')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Thu ròng'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Giao dịch · 26 kết quả'})).toBeVisible();
}
test('F07 summary, signed negative chart, same snapshot pagination, back and stale recovery',async({page})=>{
  const f=await setup(page);await open(page);
  await expect(page.getByTestId('finance-value-RECORDED_COLLECTED')).toHaveText('10.000.000 ₫');
  await expect(page.getByLabel('Từ ngày',{exact:true})).toHaveValue('03/03/2025');
  await expect(page.getByLabel('Đến ngày',{exact:true})).toHaveValue('05/03/2025');
  await expect(page.getByTestId('finance-value-NET_RECORDED')).toHaveText('8.500.000 ₫');
  await expect(page.getByTestId('finance-value-COD_RECONCILIATION')).toHaveText('—');
  const negative=page.getByRole('link',{name:'05/03/2025, Thu ròng: −700.000 ₫'});
  await expect(negative).toBeVisible();
  await negative.click();
  await expect(page.getByRole('heading',{name:'Giao dịch · 3 kết quả'})).toBeVisible();
  await expect(page.getByText('Tổng chỉ số trong kỳ −700.000 ₫')).toBeVisible();
  await page.getByRole('link',{name:'Về tổng quan tài chính'}).click();
  await expect(page.getByTestId('finance-value-NET_RECORDED')).toHaveText('8.500.000 ₫');
  expect(f.calls()).toBe(1);
  await enterNet(page);
  await expect(page.getByText('−1.500.000 ₫',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Trang sau'}).click();
  await expect(page.getByText('Trang 2/2')).toBeVisible();
  expect(f.detailCalls.slice(-2).map(x=>x.page)).toEqual([0,1]);
  expect(new Set(f.detailCalls.map(x=>x.token)).size).toBe(1);
  expect(page.url()).not.toContain('reportToken');
  f.stale();
  await page.getByRole('button',{name:'Trang trước'}).click();
  await expect(page.getByText('Báo cáo đã hết hạn hoặc không còn trong phiên.',{exact:false})).toBeVisible();
  await expect(page.getByText('−1.500.000 ₫',{exact:true})).toHaveCount(0);
  await page.getByRole('link',{name:'Tải lại tổng quan'}).click();
  await expect(page.getByTestId('finance-value-NET_RECORDED')).toHaveText('8.500.000 ₫');
  expect(f.calls()).toBe(2);
});
test('F07 partial unknown and API revoke never retains old financial content',async({page})=>{
  const f=await setup(page,{partial:true});await open(page);
  await expect(page.getByTestId('finance-value-NET_RECORDED')).toHaveText('—');
  await expect(page.getByText('Phần đã xác định: 8.500.000 ₫')).toBeVisible();
  await enterNet(page);
  f.revoke();
  await page.getByRole('button',{name:'Trang sau'}).click();
  await expect(page).toHaveURL(/\/403$/);
  await expect(page.locator('[data-frame="FIN-102"]')).toHaveCount(0);
});
test('F07 explicit permission, STAFF denial, 422 and filter changes',async({page})=>{
  await setup(page,{read:false});await page.goto(base);await expect(page).toHaveURL(/\/403$/);
  const other=await page.context().newPage();await setup(other,{staff:true});await other.goto(base);await expect(other).toHaveURL(/\/403$/);await other.close();
  const p=await page.context().newPage();const f=await setup(p,{limit:true});await p.goto(base);
  await expect(p.getByText('Báo cáo vượt giới hạn',{exact:false})).toBeVisible();
  f.recover();await p.getByRole('button',{name:'Tải lại báo cáo'}).click();
  await expect(p.getByTestId('finance-value-NET_RECORDED')).toHaveText('8.500.000 ₫');
  await p.getByLabel('Phương thức').selectOption('COD');await p.getByRole('button',{name:'Áp dụng'}).click();
  await expect(p.getByTestId('finance-value-RECORDED_COLLECTED')).toHaveText('2.000.000 ₫');
  expect(p.url()).toContain('method=COD');
  await p.close();
});
for(const [width,height] of [[1440,900],[1280,800],[1024,768],[768,1024],[390,844],[360,780],[844,390]]){
  test(`F07 FIN101/102 responsive ${width}x${height}`,async({page},info)=>{
    await page.setViewportSize({width,height});await setup(page);await open(page);await fit(page);
    await page.screenshot({path:info.outputPath(`FIN-101-${width}x${height}.png`),animations:'disabled'});
    if(width===1440)await page.screenshot({path:info.outputPath('FIN-101-desktop-full.png'),fullPage:true,animations:'disabled'});
    await enterNet(page);await fit(page);
    await page.screenshot({path:info.outputPath(`FIN-102-${width}x${height}.png`),animations:'disabled'});
  });
}
test('F07 native Chromium Page Zoom 125% both frames',async({baseURL},info)=>{
  const profile=await mkdtemp(join(tmpdir(),'fin07-native-'));
  try{
    const context=await chromium.launchPersistentContext(profile,{baseURL,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,channel:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?undefined:'chromium',locale:'en-US',viewport:{width:1440,height:900},reducedMotion:'reduce'});
    try{
      const settings=await context.newPage();await settings.goto('chrome://settings/appearance');
      const zoom=settings.getByRole('combobox',{name:/page zoom/i});await zoom.selectOption('1.25');await expect(zoom).toHaveValue('1.25');
      const page=await context.newPage();await setup(page);await open(page);
      await expect.poll(()=>page.evaluate(()=>[innerWidth,innerHeight])).toEqual([1152,720]);await fit(page);
      await page.screenshot({path:info.outputPath('FIN-101-native-125.png'),animations:'disabled'});
      await enterNet(page);await fit(page);await page.screenshot({path:info.outputPath('FIN-102-native-125.png'),animations:'disabled'});
    }finally{await context.close();}
  }finally{await rm(profile,{recursive:true,force:true});}
});
