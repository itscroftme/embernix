import type {Product} from '@/lib/types';

export function HeroProductStreams({products}:{products:Product[]}) {
  const eligible = products.filter(p => p.published && p.cover_url);
  const recent = [...eligible].sort((a,b) => Date.parse(b.created_at)-Date.parse(a.created_at));
  const popular = [...recent].sort((a,b) => (b.purchase_count ?? 0)-(a.purchase_count ?? 0));
  const ordered = [...recent.filter(p=>p.featured), ...popular.filter(p=>p.purchase_count>0).slice(0,4), ...recent];
  const unique = [...new Map(ordered.map(p=>[p.id,p])).values()].slice(0,12);
  if (!unique.length) return null;
  const columns = [unique.filter((_,i)=>i%2===0), unique.filter((_,i)=>i%2===1)];
  if (!columns[1].length) columns[1]=columns[0];
  return <div className="hero-product-streams" aria-hidden="true">
    {columns.map((column,index)=>{
      const cycle=Array.from({length:Math.max(4,column.length)},(_,i)=>column[i%column.length]);
      return <div className="hero-stream-column" key={index}>
        <div className={`hero-stream-track ${index===1?'hero-stream-reverse':''}`}>
          {[0,1].map(copy=><div className="hero-stream-cycle" key={copy}>
            {cycle.map((p,i)=><img key={`${p.id}-${i}`} src={p.cover_url!} alt="" draggable={false} decoding="async" />)}
          </div>)}
        </div>
      </div>;
    })}
  </div>;
}
