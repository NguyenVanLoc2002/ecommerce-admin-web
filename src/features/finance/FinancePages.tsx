import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowUpRight, Banknote, CalendarDays, ChevronLeft, ChevronRight, CreditCard, Filter, Receipt, RefreshCw, Truck, Wallet } from 'lucide-react';
import { Link, Navigate, Outlet, useSearchParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { useAuthStore } from '@/shared/stores/authStore';
import { financeService, financeError, validDetail, validSummary, metricKeys, type Detail, type DetailMethod, type FinanceFilter, type Metric, type MetricKey, type Method, type Summary } from './financeService';
import { dateLabel, filterError, filterKey, formatFinanceMoney, methodCopy, metricCopy, metricEvidence, metricValue, minorUnits, paramsFor, parseFinanceDay, primaryMetrics, readFilter, secondaryMetrics, timeLabel } from './financePresentation';
import './finance.css';

interface FinanceSession {
  reports: Readonly<Record<string, Summary>>;
  save: (key: string, summary: Summary) => void;
  clear: (key: string) => void;
  deny: () => void;
}
const Context = createContext<FinanceSession | undefined>(undefined);
function SessionProvider({ children, refreshAccess }: { children: ReactNode; refreshAccess: () => void }) {
  const [reports,setReports]=useState<Record<string,Summary>>({});
  const [denied,setDenied]=useState(false);
  const save=useCallback((key:string,summary:Summary)=>setReports(previous=>{
    const next=Object.fromEntries(Object.entries(previous).filter(([k,v])=>k!==key && Date.parse(v.expiresAt)>Date.now()));
    const remaining=Object.entries(next).slice(-1);
    return {...Object.fromEntries(remaining),[key]:summary};
  }),[]);
  const clear=useCallback((key:string)=>setReports(previous=>{
    const next={...previous};delete next[key];return next;
  }),[]);
  const deny=useCallback(()=>{setReports({});setDenied(true);refreshAccess();},[refreshAccess]);
  if(denied)return <Navigate to="/403" replace />;
  return <Context.Provider value={{reports,save,clear,deny}}>{children}</Context.Provider>;
}
function useFinanceSession() {
  const session=useContext(Context);
  if(!session)throw new Error('Finance route is not authorized');
  return session;
}
export function FinanceGuard() {
  const user=useAuthStore(state=>state.user);
  const role=useAuthStore(state=>state.role);
  const admin=role==='ADMIN'||role==='SUPER_ADMIN';
  const access=useStaffSessionPermissions({enabled:admin,refetchOnWindowFocus:true,refetchInterval:15000});
  const {refetch}=access;
  const refresh=useCallback(()=>{void refetch();},[refetch]);
  if(!admin)return <Navigate to="/403" replace />;
  if(access.isPending||(access.isFetching&&!access.isFetchedAfterMount))
    return <p role="status" className="p-4">Đang kiểm tra quyền tài chính…</p>;
  if(access.isError)return <ErrorCard message="Không xác minh được quyền tài chính." onRetry={refresh}/>;
  const current=access.data;
  if(!current.active||current.scope?.type!=='GLOBAL'||current.scope.key!==''||!current.roles.includes(role)
      ||current.roles.includes('CUSTOMER')||!current.permissions.some(p=>p.code==='finance.read'&&p.allowed))
    return <Navigate to="/403" replace />;
  return <SessionProvider key={`${user?.id ?? user?.email}:${current.version}`} refreshAccess={refresh}><Outlet/></SessionProvider>;
}
function useFilter() {
  const [query,setQuery]=useSearchParams();
  const raw=query.toString();
  const filter=useMemo(()=>readFilter(new URLSearchParams(raw)),[raw]);
  return {query,setQuery,filter,key:filterKey(filter)};
}
function useExpired(summary?: Summary) {
  const [tick,setTick]=useState(0);
  useEffect(()=>{
    if(!summary)return;
    const wait=Date.parse(summary.expiresAt)-Date.now();
    if(wait<=0)return;
    const timer=window.setTimeout(()=>setTick(n=>n+1),wait+10);
    return ()=>window.clearTimeout(timer);
  },[summary,tick]);
  return !!summary && Date.parse(summary.expiresAt)<=Date.now();
}
function useSummary(filter: FinanceFilter,key: string) {
  const {reports,save,clear,deny}=useFinanceSession();
  const cached=reports[key];
  const expired=useExpired(cached);
  const [attempt,setAttempt]=useState(0);
  const [status,setStatus]=useState<{key:string;state:'loading'|'limit'|'error'|'stale'}>({key,state:'loading'});
  const error=filterError(filter);
  const canUse=!!cached&&!expired;
  useEffect(()=>{
    if(error||cached)return;
    const controller=new AbortController();
    const active=()=>!controller.signal.aborted;
    setStatus({key,state:'loading'});
    void financeService.summary(filter,controller.signal).then(data=>{
      if(!active())return;
      if(!validSummary(data,filter)||Date.parse(data.expiresAt)<=Date.now()) {setStatus({key,state:'error'});return;}
      save(key,data);
    }).catch(err=>{
      if(!active())return;
      const kind=financeError(err);
      if(kind==='denied'){deny();return;}
      setStatus({key,state:kind});
    });
    return ()=>controller.abort();
  },[key,filter,cached,attempt,error,save,deny]);
  const refresh=()=>{clear(key);setAttempt(n=>n+1);setStatus({key,state:'loading'});};
  return { summary:canUse?cached:undefined, status:expired?'stale':status.key===key?status.state:'loading', error, refresh };
}
const linkStyle='rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500';
function Panel({ title,subtitle,children,className='' }: {title:string;subtitle?:string;children:ReactNode;className?:string}) {
  return <section className={`min-w-0 rounded-xl border border-line bg-surface ${className}`}>
    <header className="border-b border-line px-5 py-4">
      <h2 className="text-base font-bold text-ink">{title}</h2>
      {subtitle&&<p className="mt-1 text-sm text-muted">{subtitle}</p>}
    </header>
    {children}
  </section>;
}
function DataMessage({ status,onRetry }: {status:'loading'|'limit'|'error'|'stale';onRetry:()=>void}) {
  if(status==='loading')return <div className="p-6 text-center text-sm text-muted" role="status">Đang tải báo cáo tài chính…</div>;
  const message=status==='stale'?'Báo cáo đã hết hạn hoặc dữ liệu phiên thay đổi. Vui lòng tải lại tổng quan.'
    :status==='limit'?'Báo cáo vượt giới hạn hoặc đang có hai báo cáo còn hiệu lực. Hãy chọn kỳ ngắn hơn hoặc chờ báo cáo cũ hết hạn.'
      :'Không thể tải báo cáo tài chính. Dữ liệu cũ không được sử dụng.';
  return <div className="flex min-w-0 flex-col items-center gap-3 p-6 text-center" role="alert">
    <p className="text-sm text-muted">{message}</p>
    <Button variant="secondary" onClick={onRetry} leftIcon={<RefreshCw size={15} aria-hidden/>}>Tải lại báo cáo</Button>
  </div>;
}
function ReportNote({summary}:{summary:Summary}) {
  return <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
    <span>Dữ liệu báo cáo tại thời điểm đối chiếu · {timeLabel(summary.asOf)} · Phạm vi toàn hệ thống</span>
    <span>Theo thời điểm ghi nhận thu và hoàn · Giờ Việt Nam</span>
  </div>;
}
function DateControl({label,value,onChange}:{label:string;value:string;onChange:(value:string)=>void}) {
  const calendar=useRef<HTMLInputElement>(null);
  return <div className="finance-field">
    <label htmlFor={label==='Từ ngày'?'finance-from':'finance-to'}>{label}</label>
    <div className="finance-date-control">
      <input id={label==='Từ ngày'?'finance-from':'finance-to'} type="text" inputMode="numeric" placeholder="dd/mm/yyyy" maxLength={10}
        value={value} onChange={e=>onChange(e.target.value)}/>
      <input ref={calendar} type="date" aria-hidden="true" tabIndex={-1} className="finance-calendar-native"
        value={parseFinanceDay(value)} onChange={e=>onChange(dateLabel(e.target.value))}/>
      <button type="button" aria-label={`Mở lịch: ${label}`} onClick={()=>calendar.current?.showPicker?.()} className="finance-calendar-button">
        <CalendarDays size={15} aria-hidden/>
      </button>
    </div>
  </div>;
}
function MetricCard({metric,k,filter}: {metric:Metric;k:MetricKey;filter:FinanceFilter}) {
  const icons={RECORDED_COLLECTED:Wallet,RECORDED_REFUNDED:ArrowUpRight,NET_RECORDED:Banknote,ORDER_GROSS:Receipt,
    CANCELLED_VALUE:Receipt,OUTSTANDING:CreditCard,COD_AWAITING_COLLECTION:Truck,COD_RECONCILIATION:CalendarDays};
  const Icon=icons[k];
  return <Link to={routes.finance.transactions+'?'+paramsFor(filter,{metric:k}).toString()}
      className={`min-w-0 rounded-xl border px-4 py-3.5 transition-colors hover:border-primary-300 ${linkStyle} ${k==='NET_RECORDED'?'border-primary-200 bg-primary-50/50':'border-line bg-surface'}`}>
    <div className="flex items-center justify-between">
      <span className="grid size-8 place-items-center rounded-lg bg-primary-50 text-primary-700"><Icon size={17} aria-hidden/></span>
      <ArrowUpRight size={15} className="text-muted" aria-hidden/>
    </div>
    <h3 className="mt-3 text-sm font-semibold text-muted">{metricCopy[k][0]}</h3>
    <p data-testid={`finance-value-${k}`} className="mt-0.5 whitespace-normal break-words [overflow-wrap:anywhere] text-[clamp(1.25rem,2vw,1.6rem)] font-bold leading-tight tracking-tight text-ink">{metricValue(metric)}</p>
    <p className="mt-1 text-xs text-muted">{metricCopy[k][1]}</p>
    {metric.coverage!=='AVAILABLE'&&<p className="mt-2 break-words text-xs text-warning-900">{metricEvidence(metric)}</p>}
  </Link>;
}
const colors=['#5145cd','#9b6547','#428170'];
function FinanceChart({summary,filter}:{summary:Summary;filter:FinanceFilter}) {
  const points=summary.series;
  const available=points.flatMap(p=>primaryMetrics.map(key=>p.metrics[key].coverage==='AVAILABLE'?minorUnits(p.metrics[key].value):null));
  let min=0n,max=0n;
  for(const n of available)if(n!==null){if(n<min)min=n;if(n>max)max=n;}
  if(max===min)max=1n;
  const range=max-min;
  const pos=(v:bigint)=>Number(((v-min)*10000n)/range)/100;
  const height=(v:bigint)=>Number((v<0n?-v:v)*10000n/range)/100;
  const label=(v:bigint)=>{
    // Axis is only a visual scale; labels and transactions always use exact decimal strings.
    const abs=v<0n?-v:v; const units=abs>=100000000000n?100000000000n:abs>=100000000n?100000000n:abs>=100000n?100000n:100n;
    const suffix=units===100000000000n?' tỷ':units===100000000n?' tr':units===100000n?' ng':' ₫';
    const tenth=(abs*10n)/units;
    return (v<0n?'−':'')+String(tenth/10n)+(tenth%10n===0n?'':','+String(tenth%10n))+suffix;
  };
  if (!available.some(v=>v!==null))return <div className="p-6 text-sm text-muted" role="status">Chưa đủ dữ liệu để biểu diễn dòng tiền theo ngày.</div>;
  return <div className="px-4 pb-4 pt-3">
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Chú giải biểu đồ">
      {primaryMetrics.map((key,i)=><li key={key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{background:colors[i]}}/>{metricCopy[key][0]}</li>)}
    </ul>
    <div className="finance-chart-scroll mt-4" tabIndex={0} aria-label="Biểu đồ dòng tiền theo ngày, cuộn ngang khi cần">
      <div className="finance-chart-board" style={{minWidth:Math.max(300,points.length*58+68)}}>
        <div className="finance-axis" aria-hidden>
          {[4,3,2,1,0].map(i=><span key={i} style={{bottom:`${i*25}%`}}>{label(min+range*BigInt(i)/4n)}</span>)}
        </div>
        <div className="finance-plot">
          {[0,25,50,75,100].map(i=><i key={i} className="finance-gridline" style={{bottom:`${i}%`}}/>)}
          <i className="finance-zero" style={{bottom:`${pos(0n)}%`}}/>
          <div className="finance-groups">
            {points.map(point=><div className="finance-group" key={point.date}>
              <div className="finance-bars">
                {primaryMetrics.map((key,i)=>{
                  const metric=point.metrics[key], val=metric.coverage==='AVAILABLE'?minorUnits(metric.value):null;
                  if(val===null)return <span key={key} title={metricEvidence(metric)} className="finance-unknown-bar" aria-label={`${metricCopy[key][0]}: chưa đủ dữ liệu`}>—</span>;
                  const caption=`${dateLabel(point.date ?? '')}, ${metricCopy[key][0]}: ${formatFinanceMoney(metric.value)}`;
                  return <Link key={key} to={routes.finance.transactions+'?'+paramsFor(filter,{metric:key,day:point.date??undefined}).toString()}
                    aria-label={caption} title={caption} className={`finance-bar-hit ${linkStyle}`}>
                    <span className="finance-bar" style={{background:colors[i],bottom:`${pos(val<0n?val:0n)}%`,height:`${Math.max(.6,height(val))}%`}}/>
                  </Link>;
                })}
              </div>
              <span className="finance-date">{point.date?.slice(5).split('-').reverse().join('/')}</span>
            </div>)}
          </div>
        </div>
      </div>
    </div>
    <p className="mt-2 text-right text-xs text-muted">Đơn vị hiển thị: VND · Mỗi cột là một ngày Việt Nam</p>
  </div>;
}
export function FinanceOverview() {
  const {filter,key,setQuery}=useFilter();
  const toDraft=useCallback((f:FinanceFilter)=>({...f,fromDate:dateLabel(f.fromDate),toDate:dateLabel(f.toDate)}),[]);
  const [draft,setDraft]=useState(()=>toDraft(filter));
  useEffect(()=>setDraft(toDraft(filter)),[filter,toDraft]);
  const result=useSummary(filter,key);
  const parsed={...draft,fromDate:parseFinanceDay(draft.fromDate),toDate:parseFinanceDay(draft.toDate)};
  const issue=filterError(parsed);
  const summary=result.summary;
  return <AdminLayout>
    <div className="finance-page" data-frame="FIN-101">
      <PageHeader title="Tổng quan tài chính" description="Theo dõi tiền đã thu, tiền đã hoàn và các khoản chờ xử lý."/>
      <form className="finance-filters rounded-xl border border-line bg-surface px-4 py-3" onSubmit={e=>{e.preventDefault();if(!issue)setQuery(paramsFor(parsed));}}>
        <DateControl label="Từ ngày" value={draft.fromDate} onChange={fromDate=>setDraft({...draft,fromDate})}/>
        <DateControl label="Đến ngày" value={draft.toDate} onChange={toDate=>setDraft({...draft,toDate})}/>
        <label className="finance-field"><span>Phương thức</span><select aria-label="Phương thức" value={draft.method}
          onChange={e=>setDraft({...draft,method:e.target.value as Method})}><option value="ALL">Tất cả</option><option value="COD">Thu tiền khi giao hàng (COD)</option><option value="ONLINE">Trực tuyến</option></select></label>
        <Button type="submit" disabled={!!issue} leftIcon={<Filter size={15} aria-hidden/>}>Áp dụng</Button>
        <span className="finance-zone text-xs text-muted">Giờ Việt Nam</span>
        {issue&&<p role="alert" className="finance-filter-error text-sm text-danger-700">{issue}</p>}
      </form>
      {result.error?<Panel title="Kết quả báo cáo"><p role="alert" className="p-5 text-sm text-danger-700">{result.error}</p></Panel>
        :!summary?<Panel title="Kết quả báo cáo"><DataMessage status={result.status} onRetry={result.refresh}/></Panel>:<>
        <ReportNote summary={summary}/>
        {Object.entries(summary.metrics).some(([key,m])=>key!=='COD_RECONCILIATION'&&m.coverage!=='AVAILABLE')&&
          <div className="rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-900" role="status">Dữ liệu chưa đầy đủ. Các khoản thiếu thời điểm đáng tin cậy không được tự gán vào kỳ; dấu — không có nghĩa là 0.</div>}
        <div className="finance-kpis">{primaryMetrics.map(k=><MetricCard key={k} k={k} filter={filter} metric={summary.metrics[k]}/>)}</div>
        <div className="finance-chart-layout">
          <Panel title="Dòng tiền ghi nhận" subtitle="Tiền thu, tiền hoàn và thu ròng trong kỳ"><FinanceChart summary={summary} filter={filter}/></Panel>
          <Panel title="Theo phương thức" subtitle="Tiền thu và hoàn đã ghi nhận">
            <ul className="divide-y divide-line px-5">
              {summary.byMethod.filter(x=>x.method==='COD'||x.method==='ONLINE').map(item=><li className="py-4" key={item.method}>
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="flex items-center gap-1.5 text-sm font-semibold"><CreditCard size={16} aria-hidden/>{methodCopy[item.method!]}</span>
                  <Link className={`min-w-0 break-words text-sm font-bold text-primary-700 ${linkStyle}`} to={routes.finance.transactions+'?'+paramsFor(filter,{metric:'NET_RECORDED',group:item.method??undefined}).toString()}>
                    {metricValue(item.metrics.NET_RECORDED)} <ArrowUpRight className="inline" size={13} aria-hidden/></Link></div>
                <p className="mt-1 text-xs text-muted break-words">Thu {metricValue(item.metrics.RECORDED_COLLECTED)} · Hoàn {metricValue(item.metrics.RECORDED_REFUNDED)}</p>
                {item.metrics.NET_RECORDED.coverage!=='AVAILABLE'&&<p className="mt-1 text-xs text-warning-900">{metricEvidence(item.metrics.NET_RECORDED)}</p>}
              </li>)}
            </ul>
          </Panel>
        </div>
        <div className="finance-secondary">{secondaryMetrics.map(k=><MetricCard key={k} k={k} filter={filter} metric={summary.metrics[k]}/>)}</div>
        <p className="text-xs text-muted">Thu ròng là tiền thu trừ tiền hoàn theo lúc ghi nhận. Giá trị đơn, khoản chưa thanh toán và COD là chỉ số riêng theo nhóm đơn, không phải doanh thu kế toán hay đối soát ngân hàng.</p>
        <div><Button variant="secondary" onClick={result.refresh} leftIcon={<RefreshCw size={14} aria-hidden/>}>Làm mới báo cáo</Button></div>
      </>}
    </div>
  </AdminLayout>;
}
function useDetail(summary: Summary|undefined,metric:MetricKey,page:number,day:string|undefined,group:DetailMethod|undefined,valid:boolean,key:string) {
  const {deny,clear}=useFinanceSession();
  const expired=useExpired(summary);
  const [state,setState]=useState<{request:string;status:'loading'|'stale'|'limit'|'error'|'success';data?:Detail}>();
  const [attempt,setAttempt]=useState(0);
  const request=`${key}:${summary?.reportToken ?? ''}:${metric}:${page}:${day ?? ''}:${group ?? ''}`;
  useEffect(()=>{
    if(!summary||expired||!valid)return;
    const abort=new AbortController();
    setState({request,status:'loading'});
    void financeService.detail(summary,metric,page,day,group,abort.signal).then(data=>{
      if(abort.signal.aborted)return;
      if(!validDetail(data,summary,metric,page)||Date.parse(summary.expiresAt)<=Date.now()) {setState({request,status:'error'});return;}
      setState({request,status:'success',data});
    }).catch(error=>{
      if(abort.signal.aborted)return;
      const status=financeError(error);
      if(status==='denied'){deny();return;}
      if(status==='stale')clear(key);
      setState({request,status});
    });
    return()=>abort.abort();
  },[request,summary,expired,valid,metric,page,day,group,attempt,deny,key,clear]);
  if(!summary||expired)return {status:'stale' as const,data:undefined,retry:()=>clear(key)};
  return {status:state?.request===request?state.status:'loading' as const,
    data:state?.request===request&&state.status==='success'?state.data:undefined,retry:()=>setAttempt(n=>n+1)};
}
function Status({row}:{row:Detail['rows'][number]}) {
  const text=row.coverage!=='AVAILABLE'?'Chưa đủ bằng chứng':row.kind==='REFUND'?'Hoàn ghi nhận':row.kind==='COLLECTION'?'Thu ghi nhận':
    row.sourceStatus==='CANCELLED'?'Đã hủy':'Đơn trong kỳ';
  return <span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ${row.coverage!=='AVAILABLE'?'bg-warning-50 text-warning-900':row.kind==='REFUND'?'bg-primary-50 text-primary-700':'bg-success-50 text-success-700'}`}>{text}</span>;
}
export function FinanceTransactions() {
  const {filter,key,query,setQuery}=useFilter();
  const {reports,clear}=useFinanceSession();
  const summary=reports[key];
  const metricRaw=query.get('metric')??'NET_RECORDED';
  const metric=metricKeys.includes(metricRaw as MetricKey)?metricRaw as MetricKey:'NET_RECORDED';
  const pageRaw=query.get('page')??'0',page=/^\d+$/.test(pageRaw)&&Number.isSafeInteger(Number(pageRaw))?Number(pageRaw):0;
  const day=query.get('day')??undefined,groupRaw=query.get('group')??undefined;
  const group=(['COD','ONLINE','EXCHANGE'].includes(groupRaw??'')?groupRaw:undefined) as DetailMethod|undefined;
  const valid=metricKeys.includes(metricRaw as MetricKey)&&(!groupRaw||!!group)&&(!group||filter.method==='ALL'||group===filter.method)
    &&(!day||(/^\d{4}-\d{2}-\d{2}$/.test(day)&&day>=filter.fromDate&&day<=filter.toDate))&&!filterError(filter);
  const result=useDetail(summary,metric,page,day,group,valid,key);
  const back=routes.finance.summary+'?'+paramsFor(filter).toString();
  const changePage=(next:number)=>setQuery(paramsFor(filter,{metric,day,group,page:String(next)}));
  const data=result.data;
  return <AdminLayout>
    <div className="finance-page" data-frame="FIN-102">
      <Link className={`inline-flex items-center gap-1.5 text-sm font-semibold text-primary-700 ${linkStyle}`} to={back}><ArrowLeft size={16} aria-hidden/>Về tổng quan tài chính</Link>
      <PageHeader title={metricCopy[metric][0]} description="Chi tiết giao dịch của chỉ số và kỳ đã chọn."/>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-surface px-4 py-3 text-xs text-muted">
        <span className="flex items-center gap-1.5"><CalendarDays size={15} aria-hidden/>{day?dateLabel(day):dateLabel(filter.fromDate)+' – '+dateLabel(filter.toDate)}</span>
        <span>{methodCopy[group??filter.method]}</span><span>Phạm vi toàn hệ thống</span><span>Giờ Việt Nam</span>
      </div>
      {summary&&result.status!=='stale'&&valid&&<ReportNote summary={summary}/>}
      {!valid?<Panel title="Giao dịch"><p className="p-5 text-sm text-danger-700" role="alert">Bộ lọc giao dịch không hợp lệ.</p></Panel>
        :!data?<Panel title="Giao dịch">{result.status==='stale'?<div role="alert" className="space-y-3 p-5 text-sm text-muted"><p>Báo cáo đã hết hạn hoặc không còn trong phiên. Vui lòng tải lại tổng quan.</p>
        <Link className={`inline-flex items-center gap-2 text-primary-700 font-semibold ${linkStyle}`} to={back} onClick={()=>clear(key)}><RefreshCw size={15}/>Tải lại tổng quan</Link></div>
        :<DataMessage status={result.status==='success'?'error':result.status} onRetry={result.retry}/>}</Panel>
        :<Panel title={`Giao dịch · ${data.totalRows.toLocaleString('vi-VN')} kết quả`}
            subtitle={data.metric.coverage==='AVAILABLE'?'Tổng chỉ số trong kỳ '+formatFinanceMoney(data.metric.value):metricEvidence(data.metric)}>
          {data.metric.coverage!=='AVAILABLE'&&<p role="status" className="border-b border-warning-200 bg-warning-50 p-4 text-sm text-warning-900">Chưa đủ dữ liệu xác định tổng chỉ số. Chỉ hiển thị các dòng có thể đối chiếu trong ảnh chụp báo cáo.</p>}
          {!data.rows.length?<p role="status" className="p-6 text-center text-sm text-muted">{data.metric.coverage==='NOT_AVAILABLE'?'Chưa có nguồn dữ liệu đủ điều kiện cho chỉ số này.':'Không có giao dịch trong kỳ đã chọn.'}</p>:
            <div className="finance-table-wrap">
              <table className="finance-table">
                <thead><tr><th>Đơn hàng</th><th>Giao dịch gốc / Khoản hoàn</th><th>Phương thức</th><th>Trạng thái</th><th>Lúc ghi nhận</th><th className="finance-money">Số tiền</th></tr></thead>
                <tbody>{data.rows.map(row=><tr key={row.kind+':'+row.id}>
                  <td data-label="Đơn hàng"><span>{row.orderCode}</span></td>
                  <td data-label="Giao dịch"><div>{row.paymentCode??'—'}</div>{row.refundCode&&<div className="text-xs text-muted break-all">{row.refundCode}</div>}</td>
                  <td data-label="Phương thức">{methodCopy[row.method]}</td>
                  <td data-label="Trạng thái"><Status row={row}/></td>
                  <td data-label="Lúc ghi nhận">{timeLabel(row.recordedAt)}</td>
                  <td data-label="Số tiền" className="finance-money font-semibold">{formatFinanceMoney(row.signedAmount)}</td>
                </tr>)}</tbody>
              </table>
            </div>}
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3 text-xs text-muted">
            <span>{metric==='RECORDED_REFUNDED'?'Tiền hoàn hiển thị dấu âm; tổng chỉ số là giá trị hoàn.':'Tổng chỉ số theo toàn bộ tập giao dịch của ảnh chụp.'}</span>
            <div className="flex shrink-0 items-center gap-2">
              <span>Trang {data.page+1}/{Math.max(1,Math.ceil(data.totalRows/data.size))}</span>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Trang trước" disabled={data.page===0} onClick={()=>changePage(data.page-1)}><ChevronLeft size={16}/></Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Trang sau" disabled={(data.page+1)*data.size>=data.totalRows} onClick={()=>changePage(data.page+1)}><ChevronRight size={16}/></Button>
            </div>
          </footer>
        </Panel>}
    </div>
  </AdminLayout>;
}
