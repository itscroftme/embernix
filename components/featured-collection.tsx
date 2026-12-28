'use client';
import { UIButton } from './ui/button';

import {useRef,useState,useEffect} from 'react';
import {ChevronLeft,ChevronRight,Star,ImageIcon} from 'lucide-react';
import {money,productHref,type Product} from '@/lib/types';
export function FeaturedCollection({products}:{products:Product[]}){
 const track=useRef<HTMLDivElement>(null);const [edges,setEdges]=useState({start:true,end:true});
 function sync(){const el=track.current;if(el)setEdges({start:el.scrollLeft<=2,end:el.scrollLeft+el.clientWidth>=el.scrollWidth-2});}
 useEffect(()=>{const el=track.current;if(!el)return;const observer=new ResizeObserver(sync);observer.observe(el);sync();return()=>observer.disconnect();},[products.length]);
 function move(direction:number){const el=track.current;const card=el?.firstElementChild;if(el&&card)el.scrollBy({left:direction*(card.getBoundingClientRect().width+20),behavior:'smooth'});}
 return <><div className="featured-heading"><h2><a href="/products?featured=1">Featured products <ChevronRight size={18}/></a></h2><div className="featured-controls"><UIButton type="button" aria-label="Previous products" disabled={edges.start} onClick={()=>move(-1)}><ChevronLeft size={19}/></UIButton><UIButton type="button" aria-label="Next products" disabled={edges.end} onClick={()=>move(1)}><ChevronRight size={19}/></UIButton></div></div><div className="featured-track" ref={track} onScroll={sync}>{products.map(p=><a className="featured-card" key={p.id} href={productHref(p)}><div className="featured-cover">{p.cover_url?<img src={p.cover_url} alt=""/>:<ImageIcon size={36}/>}</div><h3>{p.title}</h3><div className="featured-meta"><strong>{money(p.price_cents)}</strong><span><Star size={14}/>{p.review_count?`${p.rating.toFixed(1)} (${p.review_count})`:'No reviews'}</span></div></a>)}</div></>;
}
