'use client';
import {useMemo,useState} from 'react';
import Link from 'next/link';
import {ImageIcon,Download,PackageOpen,Search} from 'lucide-react';
export type PurchaseEntry={id:string;title:string;cover:string|null;category:string;createdAt:string;release?:{id:string;version:string}};
export function PurchaseList({items}:{items:PurchaseEntry[]}){
 const [query,setQuery]=useState(''),[sort,setSort]=useState('latest');
 const filtered=useMemo(()=>items.filter(p=>(p.title+' '+p.category).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>sort==='oldest'?a.createdAt.localeCompare(b.createdAt):sort==='name'?a.title.localeCompare(b.title):b.createdAt.localeCompare(a.createdAt)),[items,query,sort]);
 if(!items.length)return <div className="panel empty"><PackageOpen size={30}/><h3>No purchases yet</h3><Link className="button primary" href="/products">Browse products</Link></div>;
 return <><div className="catalog-toolbar purchase-toolbar"><label className="search small"><Search size={17}/><input aria-label="Search purchases" placeholder="Search purchases" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Sort purchases" value={sort} onChange={e=>setSort(e.target.value)}><option value="latest">Latest</option><option value="oldest">Oldest</option><option value="name">Name</option></select></div><div className="purchase-list">{filtered.map(p=><article className="panel cart-item purchase-item" key={p.id}><span className="cart-cover">{p.cover?<img src={p.cover} alt=""/>:<ImageIcon size={23}/>}</span><div className="purchase-info"><Link className="product-title" href={'/account/purchases/'+p.id}>{p.title}</Link><p className="muted">{p.category}</p><p className="muted">{p.release?'Version '+p.release.version:'No releases yet'}</p></div><div className="table-actions"><Link className="button secondary" href={'/account/purchases/'+p.id}>Releases</Link>{p.release&&<a className="button primary" href={'/api/download/'+p.release.id}><Download size={16}/> Download</a>}</div></article>)}{!filtered.length&&<div className="panel empty">No matching purchases.</div>}</div></>
}
