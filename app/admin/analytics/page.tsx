import {requireAdmin} from '@/lib/actions';
import {db} from '@/lib/supabase';
import {period,money} from '@/lib/admin-report';
import {parseAnalyticsReport,type AnalyticsReport} from '@/lib/analytics-report';
import {Range,Stat,Panel,Trend,Donut,EmptyChart} from '@/components/admin-report';
import {Users,Eye,Wallet,TrendingUp} from 'lucide-react';
import '../report.css';

async function loadReport(p: ReturnType<typeof period>): Promise<AnalyticsReport|null> {
  try {
    const client = await db();
    const {data,error} = await client.rpc('admin_analytics_report',{
      p_start:p.start,
      p_end:p.end,
    });
    if(error){
      console.error('[admin/analytics] Report RPC failed:',error.code);
      return null;
    }
    const report = parseAnalyticsReport(data,p);
    if(!report) console.error('[admin/analytics] Invalid report response');
    return report;
  } catch {
    console.error('[admin/analytics] Report unavailable');
    return null;
  }
}

export default async function Analytics({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  if(!await requireAdmin())return null;
  const p=period(await searchParams);
  const report=await loadReport(p);
  const totals=report?.totals;
  const conversion=totals?.conversion_percent==null?'—':totals.conversion_percent.toFixed(1)+'%';
  const cats:[string,number][]=(report?.categories??[]).map(({path,views})=>[path,views]);
  const categoryItems:[string,number][]=cats.slice(0,4);
  if(cats.length>4)categoryItems.push(['Other',cats.slice(4).reduce((sum,item)=>sum+item[1],0)]);

  const stages:[string,number|null][]=totals?[
    ['Product viewers',totals.product_viewers],
    ['Added to cart',null],
    ['Checkout browsers',totals.checkout_browsers],
    ['Converted browsers',totals.converted_browsers],
  ]:[];
  const funnelMax=Math.max(1,...stages.map(([,n])=>n??0));

  return <div className="ar">
    <header><h1>Analytics</h1><Range path="/admin/analytics" {...p}/></header>
    <p className="ar-note">Consenting browsers only · UTC dates · Browser-based conversion estimates</p>
    {!report&&<p className="ar-note" role="status">Analytics report unavailable. Please try again later.</p>}
    <div className="ar-stats">
      <Stat label="Visitors" value={totals?.visitors??'—'} icon={<Users/>}/>
      <Stat label="Page views" value={totals?.page_views??'—'} icon={<Eye/>}/>
      <Stat label="Revenue (USD)" value={totals?money(totals.revenue_cents):'—'} icon={<Wallet/>}/>
      <Stat label="Checkout conversion" value={conversion} icon={<TrendingUp/>}/>
    </div>
    <Panel title="Store traffic">
      {report?<Trend days={p.days} series={[
        {label:'Visitors',color:'#A78BFA',values:report.daily.map(d=>d.visitors)},
        {label:'Page views',color:'#6947B0',values:report.daily.map(d=>d.page_views)},
      ]}/>:<p>Analytics unavailable.</p>}
    </Panel>
    <div className="ar-pair">
      <Panel title="Revenue performance">
        {report?<Trend bars days={p.days} series={[
          {label:'Paid USD orders',color:'#A78BFA',values:report.daily.map(d=>d.revenue_cents)},
        ]} format={money}/>:<p>Unavailable</p>}
      </Panel>
      <Panel title="Checkout funnel">
        {totals?<><div className="ar-funnel">{stages.map(([label,n],i)=>
          <div key={label}>
            <div className="ar-funnel-label"><span>{label}</span><strong>{n??'Not tracked'}</strong></div>
            <div className="ar-funnel-track">{n!==null&&<div style={{
              width:(100*n/funnelMax)+'%',
              background:['#D4C3F7','#BDA5FA','#A78BFA','#6947B0'][i],
            }}/>}</div>
          </div>
        )}</div><p className="ar-note">Conversion: {conversion}. Stages are browser counts, not a linked session funnel.</p></>:<p>Unavailable</p>}
      </Panel>
    </div>
    <div className="ar-pair">
      <Panel title="Category performance">
        {report?<Donut items={categoryItems}/>:<p>Unavailable</p>}
      </Panel>
      <Panel title="Traffic sources">
        <EmptyChart message="Traffic sources not tracked" detail="Referrer collection is not enabled."/>
      </Panel>
    </div>
    <Panel title="Product performance">
      {report?<><table><thead><tr><th>Product path</th><th>Views</th></tr></thead><tbody>
        {report.products.map(({path,views})=><tr key={path}><td>{path}</td><td>{views}</td></tr>)}
      </tbody></table>{!report.products.length&&<p>No recorded product views.</p>}</>:<p>Unavailable</p>}
    </Panel>
  </div>;
}
