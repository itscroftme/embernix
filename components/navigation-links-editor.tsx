'use client';
import { UIButton } from './ui/button';
import { UIInput } from './ui/input';

import {useState} from 'react';
import {ArrowUp,ArrowDown,Trash2,Plus} from 'lucide-react';
import {normalizeNavigationLinks,type NavigationLink} from '@/lib/navigation-links';
import './navigation-links.css';
export function NavigationLinksEditor({initial}:{initial:unknown}){
 const [links,setLinks]=useState<NavigationLink[]>(()=>{try{return normalizeNavigationLinks(initial??[])}catch{return []}});
 const update=(i:number,patch:Partial<NavigationLink>)=>setLinks(v=>v.map((l,j)=>i===j?{...l,...patch}:l));
 const move=(i:number,d:number)=>setLinks(v=>{const next=[...v];[next[i],next[i+d]]=[next[i+d],next[i]];return next});
 return <section className="navigation-links-editor"><div className="navigation-links-heading"><div><h3>Navigation links</h3><p className="muted">Add external links alongside the product tabs.</p></div><UIButton type="button" className="button secondary" disabled={links.length>=12} onClick={()=>setLinks(v=>[...v,{title:'',url:'',external:true}])}><Plus size={16}/> Add link</UIButton></div><UIInput type="hidden" name="navigation_links" value={JSON.stringify(links)}/>{links.map((l,i)=><div className="navigation-link-row" key={i}><div className="navigation-link-actions"><strong>Link {i+1}</strong><UIButton type="button" aria-label="Move up" disabled={i===0} onClick={()=>move(i,-1)}><ArrowUp size={16}/></UIButton><UIButton type="button" aria-label="Move down" disabled={i===links.length-1} onClick={()=>move(i,1)}><ArrowDown size={16}/></UIButton><UIButton type="button" aria-label="Remove link" onClick={()=>setLinks(v=>v.filter((_,j)=>i!==j))}><Trash2 size={16}/></UIButton></div><div className="form-grid"><label>Title<UIInput value={l.title} maxLength={60} onChange={e=>update(i,{title:e.target.value})} placeholder="Documentation"/></label><label>URL<UIInput value={l.url} maxLength={2048} onChange={e=>update(i,{url:e.target.value})} placeholder="https://"/></label></div><label className="check-label"><UIInput type="checkbox" checked={l.external} onChange={e=>update(i,{external:e.target.checked})}/> Open in new tab</label></div>)}</section>
}
