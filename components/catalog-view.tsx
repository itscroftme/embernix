'use client';
import {useState,useMemo,useEffect} from 'react';
import {readConsent,CONSENT_EVENT} from '@/lib/cookie-consent';
import {Search,SlidersHorizontal,LayoutGrid,ChevronDown,Check,Layers,Monitor,ShoppingBag,Server,Puzzle} from 'lucide-react';
import './catalog-marketplace.css';
import {ProductCard} from './product-card';
import type {Category,Product} from '@/lib/types';
type Filters={min:string;max:string;price:string;featured:boolean};
export function CatalogView({categories,products,category,initialQuery,featuredOnly}:{categories:Category[];products:Product[];category?:Category;initialQuery:string;featuredOnly:boolean}){
 const initial:Filters={min:'',max:'',price:'all',featured:featuredOnly};
 const [q,setQ]=useState(initialQuery),[sort,setSort]=useState('latest'),[filters,setFilters]=useState(initial);
 const [loaded,setLoaded]=useState(false);
 useEffect(()=>{try{if(readConsent()?.functional){const v=JSON.parse(localStorage.getItem('embernix-catalog')||'null');if(v){if(['latest','oldest','low','high','popular','rating'].includes(v.sort))setSort(v.sort);if(v.filters&&!featuredOnly){setFilters(v.filters);}}}}catch{}setLoaded(true)},[featuredOnly]);
 useEffect(()=>{const save=()=>{try{if(loaded&&readConsent()?.functional)localStorage.setItem('embernix-catalog',JSON.stringify({sort,filters}))}catch{}};save();window.addEventListener(CONSENT_EVENT,save);return()=>window.removeEventListener(CONSENT_EVENT,save)},[loaded,sort,filters]);
 const [filterError,setFilterError]=useState('');
 const filtered=useMemo(()=>products.filter(p=>(!category||p.category_id===category.id)&&(!filters.featured||p.featured)&&(filters.price==='all'||(filters.price==='free'?p.price_cents===0:p.price_cents>0))&&(!filters.min||p.price_cents>=Math.round(Number(filters.min)*100))&&(!filters.max||p.price_cents<=Math.round(Number(filters.max)*100))&&(p.title+' '+p.summary).toLowerCase().includes(q.toLowerCase())).sort((a,b)=>sort==='low'?a.price_cents-b.price_cents:sort==='high'?b.price_cents-a.price_cents:sort==='popular'?b.purchase_count-a.purchase_count:sort==='rating'?b.rating-a.rating||b.review_count-a.review_count:sort==='oldest'?a.created_at.localeCompare(b.created_at):b.created_at.localeCompare(a.created_at)),[products,category,filters,q,sort]);
 const reset=()=>{const empty={min:'',max:'',price:'all',featured:false};setFilters(empty);setQ('');setSort('latest');setFilterError('')};
 const update=(next:Filters)=>{setFilters(next);setFilterError(next.min!==''&&next.max!==''&&Number(next.min)>Number(next.max)?'Minimum must not exceed maximum.':'')};
 const [sortOpen,setSortOpen]=useState(false);
 const sorts=[['latest','Latest'],['oldest','Oldest'],['low','Price: low to high'],['high','Price: high to low'],['popular','Most purchased'],['rating','Top rated']];
 const categoryIcons=[Server,ShoppingBag,Layers,Monitor,Puzzle];
 return <div className="market-catalog catalog-layout">
 <aside className="market-sidebar"><div className="market-side-card market-categories"><h2>Categories</h2><nav aria-label="Product categories"><a href="/products" aria-current={!category?'page':undefined}><LayoutGrid size={17}/>All products</a>{categories.map((c,i)=>{const Icon=categoryIcons[i%categoryIcons.length];return <a key={c.id} href={'/products/'+c.slug} aria-current={category?.id===c.id?'page':undefined}><Icon size={17}/>{c.name}</a>})}</nav></div>
 <div className="market-side-card market-filters"><div className="market-filter-heading"><h2><SlidersHorizontal size={17}/> Filters</h2><button type="button" onClick={reset}>Reset</button></div>
 <div className="market-filter"><h3>Price (USD)</h3><div className="market-price"><label>Min<input inputMode="decimal" placeholder="0" value={filters.min} onChange={e=>{if(/^\d*(\.\d{0,2})?$/.test(e.target.value))update({...filters,min:e.target.value})}}/></label><label>Max<input inputMode="decimal" placeholder="Any" value={filters.max} onChange={e=>{if(/^\d*(\.\d{0,2})?$/.test(e.target.value))update({...filters,max:e.target.value})}}/></label></div></div>
 <div className="market-filter"><h3>Pricing type</h3><div className="market-segment">{[['all','All'],['free','Free'],['paid','Paid']].map(([value,label])=><button type="button" key={value} aria-pressed={filters.price===value} onClick={()=>update({...filters,price:value})}>{label}</button>)}</div></div>
 <button type="button" className="market-featured" role="switch" aria-checked={filters.featured} onClick={()=>update({...filters,featured:!filters.featured})}>Featured only<span className="market-switch"/></button>{filterError&&<p role="alert" className="form-message error">{filterError}</p>}</div></aside>
 <section className="catalog-results market-results"><header className="market-intro"><h1>{category?.name??'All products'}</h1><p>{category?.description??'Explore all digital products, website templates, themes and add-ons.'}</p></header>
 <div className="market-toolbar"><label className="market-search"><Search size={18}/><input aria-label="Search products" placeholder="Search products..." value={q} onChange={e=>setQ(e.target.value)}/></label><div className="market-sort" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setSortOpen(false)}} onKeyDown={e=>{if(e.key==='Escape')setSortOpen(false)}}><button type="button" aria-expanded={sortOpen} onClick={()=>setSortOpen(!sortOpen)}>{sorts.find(x=>x[0]===sort)?.[1]}<ChevronDown size={16}/></button>{sortOpen&&<div className="market-sort-menu">{sorts.map(([value,label])=><button key={value} type="button" onClick={()=>{setSort(value);setSortOpen(false)}}>{label}{sort===value&&<Check size={15}/>}</button>)}</div>}</div></div>
 <div className="product-grid catalog-grid">{filtered.map(p=><ProductCard key={p.id} product={p}/>)}</div>{!filtered.length&&<div className="panel empty"><p>No products match your filters.</p><button className="text-link" onClick={reset}>Reset filters</button></div>}</section></div>
}
