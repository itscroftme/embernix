'use client';
import { UIInput } from './ui/input';
import { UIButton } from './ui/button';

import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {BlogCoverImage} from './blog-cover-image';
import {Search,X,ImageIcon} from 'lucide-react';
import styles from './hero-search.module.css';
type Item={id:string;title:string;summary:string;cover:string|null;price:string;href:string;category:string};
export function HeroSearch({products}:{products:Item[]}){
 const router=useRouter();
 const [q,setQ]=useState(''); const [open,setOpen]=useState(false); const [active,setActive]=useState(-1);
 const root=useRef<HTMLDivElement>(null); const input=useRef<HTMLInputElement>(null); const id=useId();
 const results=useMemo(()=>{const words=q.trim().toLowerCase().split(/\s+/).filter(Boolean);if(!words.length)return [];return products.filter(p=>words.every(w=>`${p.title} ${p.summary} ${p.category}`.toLowerCase().includes(w))).sort((a,b)=>Number(b.title.toLowerCase().startsWith(q.trim().toLowerCase()))-Number(a.title.toLowerCase().startsWith(q.trim().toLowerCase())));},[q,products]);
 const visible=open&&!!q.trim();
 useEffect(()=>{const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside)},[]);
 useEffect(()=>{if(visible&&active>=0)document.getElementById(`${id}-${active}`)?.scrollIntoView({block:'nearest'});},[active,id,visible]);
 return <div ref={root} className={styles.root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
 <div className={`search ${styles.field}`}><Search size={20} aria-hidden="true"/><UIInput ref={input} role="combobox" aria-label="Search products, posts and guides" aria-autocomplete="list" aria-expanded={visible} aria-controls={visible?id:undefined} aria-activedescendant={visible&&active>=0?`${id}-${active}`:undefined} placeholder="Search products, posts and guides" value={q} onFocus={()=>setOpen(true)} onChange={e=>{setQ(e.target.value);setActive(-1);setOpen(true)}} onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);setActive(-1)}else if(e.key==='ArrowDown'&&results.length){e.preventDefault();setOpen(true);setActive(i=>(i+1)%results.length)}else if(e.key==='ArrowUp'&&results.length){e.preventDefault();setOpen(true);setActive(i=>i<=0?results.length-1:i-1)}else if(e.key==='Enter'&&visible&&active>=0&&results[active]){e.preventDefault();window.dispatchEvent(new Event('embernix:navigate'));router.push(results[active].href)}}}/>{q&&<UIButton type="button" className={styles.clear} aria-label="Clear search" onClick={()=>{setQ('');setActive(-1);input.current?.focus()}}><X size={18}/></UIButton>}</div>
 {visible&&<div className={styles.dropdown}><div id={id} role="listbox" aria-label="Search results" className={styles.results}>{results.map((p,i)=><Link key={p.id} id={`${id}-${i}`} role="option" aria-selected={active===i} href={p.href} className={`${styles.result} ${active===i?styles.active:''}`} onMouseEnter={()=>setActive(i)}><span className={styles.cover}>{p.category==='Blog'?<BlogCoverImage src={p.cover} title={p.title} excerpt={p.summary}/>:p.cover?<img src={p.cover} alt=""/>:<ImageIcon size={22}/>}</span><span className={styles.copy}><strong>{p.title}</strong><span>{p.summary}</span></span><strong className={styles.price}>{p.price}</strong></Link>)}</div>{!results.length&&<div className={styles.empty} role="status">No results found. Try a different search term.</div>}</div>}
 </div>
}
