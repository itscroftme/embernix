'use client';
import {useAdminBulk} from './admin-bulk';
import { UISearchField } from './ui/search-field';
import { UIInput } from './ui/input';
import { UIButton } from './ui/button';
import { UIDialog } from './ui/dialog';

import {useState,useEffect,useRef} from 'react';
import Link from 'next/link';
import {Search,Eye,Users,Receipt,Star,ThumbsUp,ThumbsDown,CheckCircle,Clock,XCircle,MessageSquare,UserRound,X,Trash2} from 'lucide-react';
import {adminSave,adminRemove} from '@/lib/actions';
import {toast} from '@/components/site-toast';
import './admin-content.css';
import './admin-commerce.css';
type Row=Record<string,any>;
const date=(v:string)=>v?new Date(v).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'—';
const money=(v:number,c='USD')=>new Intl.NumberFormat('en-US',{style:'currency',currency:c}).format(v/100);
export function AdminCommerce({kind,rows,profiles,products,orders,purchases}:{kind:string;rows:Row[];profiles:Row[];products:Row[];orders:Row[];purchases:Row[]}){
const [query,Q]=useState(''),[filter,F]=useState('all'),[product,P]=useState(''),[page,G]=useState(1),[review,R]=useState<Row|null>(null),[busy,B]=useState(false),[confirm,C]=useState(false),[error,E]=useState(''),[operation,O]=useState<'save'|'delete'|null>(null);const dialog=useRef<HTMLDialogElement>(null);useEffect(()=>{if(review&&!dialog.current?.open)dialog.current?.showModal()},[review]);
const name=(id:string)=>profiles.find(p=>p.id===id)?.username||'Unknown customer';const title=(id:string)=>products.find(p=>p.id===id)?.title||'Unknown product';const paid=orders.filter(o=>o.status==='paid'&&o.provider_environment!=='sandbox');const customerOrders=(id:string)=>paid.filter(o=>o.user_id===id);const spent=(id:string)=>{const totals:Record<string,number>={};for(const o of customerOrders(id))totals[o.currency||'USD']=(totals[o.currency||'USD']||0)+o.total_cents;return Object.entries(totals).map(([c,v])=>money(v,c)).join(' / ')||money(0)};
const stats=kind==='orders'?[[Receipt,'Total orders',rows.length],[CheckCircle,'Paid',rows.filter(r=>r.status==='paid').length],[Clock,'Pending',rows.filter(r=>r.status==='pending').length],[XCircle,'Failed',rows.filter(r=>r.status==='failed').length]] as const:kind==='customers'?[[Users,'Total customers',rows.length],[UserRound,'New customers (30 days)',rows.filter(r=>Date.parse(r.created_at)>=Date.now()-30*86400000).length],[Receipt,'Paying customers',rows.filter(r=>customerOrders(r.id).some(o=>o.total_cents>0)).length]] as const:[[MessageSquare,'Total reviews',rows.length],[Star,'Average rating',rows.length?(rows.reduce((s,r)=>s+Number(r.rating),0)/rows.length).toFixed(1):'—'],[ThumbsUp,'Positive reviews',rows.filter(r=>r.rating>=4).length],[ThumbsDown,'Negative reviews',rows.filter(r=>r.rating<=2).length]] as const;
const filtered=rows.filter(r=>(kind!=='orders'||filter==='all'||r.status===filter)&&(kind!=='reviews'||(filter==='all'||String(r.rating)===filter)&&(!product||r.product_id===product))).filter(r=>[r.id,r.username,r.body,r.status,name(r.user_id),title(r.product_id)].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>filter==='oldest'?Date.parse(a.created_at)-Date.parse(b.created_at):Date.parse(b.created_at)-Date.parse(a.created_at));const pages=Math.max(1,Math.ceil(filtered.length/20)),current=Math.min(page,pages);const headers=kind==='orders'?['Order','Customer','Date','Total','Status','Action']:kind==='customers'?['Customer','Joined','Purchases','Spent','Action']:['Customer','Product','Rating','Date','Actions'];
const bulk=useAdminBulk(kind==='reviews'?'reviews':null,filtered.slice((current-1)*20,current*20).map(r=>r.id));
return <><h1>{kind[0].toUpperCase()+kind.slice(1)}</h1><div className="commerce-stats">{stats.map(([Icon,label,value])=><div className="commerce-stat" key={label}><div><strong>{value}</strong><Icon size={24}/></div><span>{label}</span></div>)}</div><section className="panel catalog-table"><div className="catalog-tools"><UISearchField className="catalog-search"><Search aria-hidden="true" size={18}/><UIInput aria-label={'Search '+kind} placeholder={'Search '+kind} value={query} onChange={e=>{Q(e.target.value);G(1)}}/></UISearchField>{kind==='orders'?<div className="catalog-segments">{['all','paid','pending','failed','refunded','disputed'].map(v=><UIButton key={v} className={filter===v?'active':''} onClick={()=>{F(v);G(1)}}>{v[0].toUpperCase()+v.slice(1)}</UIButton>)}</div>:<>{kind==='reviews'&&<select aria-label="Product" value={product} onChange={e=>{P(e.target.value);G(1)}}><option value="">All products</option>{products.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select>}<select aria-label="Filter" value={filter} onChange={e=>{F(e.target.value);G(1)}}>{kind==='reviews'?<><option value="all">All ratings</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} stars</option>)}</>:<><option value="all">Newest first</option><option value="oldest">Oldest first</option></>}</select></>}</div>{bulk.toolbar}<table><thead><tr>{bulk.header}{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{filtered.slice((current-1)*20,current*20).map(r=><tr key={r.id}>{bulk.cell(r.id)}{kind==='orders'?<><td>{r.id.slice(0,8)}</td><td>{name(r.user_id)}</td><td>{date(r.created_at)}</td><td>{money(r.total_cents,r.currency)}</td><td className={'commerce-status '+r.status}>{r.status}{r.provider_environment==='sandbox'?' · Sandbox':''}</td><td><Link className="button primary" href={'/admin/orders/'+r.id}>View</Link></td></>:kind==='customers'?<><td>{r.username}</td><td>{date(r.created_at)}</td><td>{purchases.filter(p=>p.user_id===r.id&&p.active).length}</td><td>{spent(r.id)}</td><td><Link className="button primary" href={'/admin/customers/'+r.id}>View</Link></td></>:<><td>{r.username}</td><td>{title(r.product_id)}</td><td><span className="commerce-stars" aria-label={r.rating+' out of 5'}>{'★'.repeat(r.rating)}<span>{'☆'.repeat(5-r.rating)}</span></span></td><td>{date(r.created_at)}</td><td><UIButton className="commerce-icon" aria-label="View review" onClick={()=>{R(r);C(false);E('')}}><Eye size={18}/></UIButton></td></>}</tr>)}</tbody></table>{bulk.confirmation}{!filtered.length&&<p className="empty">No records found.</p>}{pages>1&&<div className="pagination"><UIButton className="button secondary" disabled={current===1} onClick={()=>G(current-1)}>Previous</UIButton><span>{current} / {pages}</span><UIButton className="button secondary" disabled={current===pages} onClick={()=>G(current+1)}>Next</UIButton></div>}</section>{review&&<UIDialog ref={dialog} className="review-dialog" aria-labelledby="review-dialog-title" onCancel={e=>{e.preventDefault();if(!busy)R(null)}}>
 <header className="review-dialog-header"><div><h2 id="review-dialog-title">Review details</h2><p>{review.username} · {date(review.created_at)}</p></div><UIButton type="button" className="review-close" aria-label="Close review" disabled={busy} onClick={()=>R(null)}><X size={20}/></UIButton></header>
 <form className="review-form" onSubmit={async e=>{
  e.preventDefault();if(busy||confirm)return;
  const f=new FormData(e.currentTarget);B(true);O('save');E('');
  try{const res=await adminSave('review',f);if(res.error){E(res.error);toast.error(res.error);}else{R(null);toast.success(res.message||'Moderation saved.')}}
  catch{E('Unable to save moderation.');toast.error('Unable to save moderation.');}
  finally{B(false);O(null)}
 }}>
  <div className="review-dialog-body">
   <div className="review-summary"><div className="review-summary-top"><strong>{title(review.product_id)}</strong><span className="commerce-stars" aria-label={review.rating+' out of 5'}>{'★'.repeat(review.rating)}<span>{'☆'.repeat(5-review.rating)}</span></span></div><p>{review.body}</p></div>
   <UIInput type="hidden" name="id" value={review.id}/>
   <label className="review-reply">Team reply<textarea name="team_reply" defaultValue={review.team_reply||''} maxLength={2000} placeholder="Write a reply…" disabled={busy}/></label>
   <label className="review-visibility"><span><strong>Visible</strong><small>Show this review on the product page.</small></span><UIInput className="review-switch" role="switch" type="checkbox" name="visible" defaultChecked={review.visible} disabled={busy}/></label>
   {error&&<p role="alert" className="review-error">{error}</p>}
   {confirm&&<div className="review-confirm" role="alert"><strong>Delete this review permanently?</strong><p>This cannot be undone.</p></div>}
  </div>
  <footer className="review-dialog-footer">{confirm?<><UIButton type="button" className="button secondary" disabled={busy} onClick={()=>{C(false);E('')}}>Cancel</UIButton><UIButton type="button" className="button danger" disabled={busy} onClick={async()=>{
    if(busy)return;B(true);O('delete');E('');
    try{const res=await adminRemove('reviews',review.id);if(res.error){E(res.error);toast.error(res.error);}else{R(null);toast.success(res.message||'Review deleted.')}}
    catch{E('Unable to delete review.');toast.error('Unable to delete review.');}
    finally{B(false);O(null)}
   }}>{operation==='delete'?'Deleting…':'Delete review'}</UIButton></>:<><UIButton type="button" className="review-delete" disabled={busy} onClick={()=>{C(true);E('')}}><Trash2 size={16}/> Delete review</UIButton><UIButton type="button" className="button secondary" disabled={busy} onClick={()=>R(null)}>Close</UIButton><UIButton type="submit" className="button primary" disabled={busy}>{operation==='save'?'Saving…':'Save moderation'}</UIButton></>}</footer>
 </form>
 </UIDialog>}</>}
