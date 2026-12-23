'use client';
import {useEffect,useRef,type ReactNode} from 'react';
export function TicketScroll({children,latest,revision}:{children:ReactNode;latest:boolean;revision:string}){const ref=useRef<HTMLDivElement>(null);const near=useRef(true);useEffect(()=>{if(latest&&near.current&&ref.current)ref.current.scrollTop=ref.current.scrollHeight},[latest,revision]);return <div ref={ref} className="ei-history" onScroll={()=>{const el=ref.current;if(el)near.current=el.scrollHeight-el.scrollTop-el.clientHeight<80}}>{children}</div>}
