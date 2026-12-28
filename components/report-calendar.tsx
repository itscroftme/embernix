'use client';
import { UIButton } from './ui/button';
import { UIInput } from './ui/input';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {CalendarDays} from 'lucide-react';
export function ReportCalendar({path,start,end,active}:{path:string;start:string;end:string;active:boolean}){const router=useRouter();const [open,setOpen]=useState(false);const [from,setFrom]=useState(start);const [to,setTo]=useState(end);const today=new Date().toISOString().slice(0,10);const valid=from&&to&&from<=to&&to<=today&&Date.parse(to)-Date.parse(from)<=365*86400000;return <div className="ar-custom" onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}><UIButton type="button" className={active?'active':''} aria-expanded={open} onClick={()=>{setFrom(start);setTo(end);setOpen(!open)}}><CalendarDays size={17}/>{active?`${start} – ${end}`:'Custom'}</UIButton>{open&&<div className="ar-calendar-pop"><label>Start date<UIInput type="date" value={from} max={to||today} onChange={e=>setFrom(e.target.value)}/></label><label>End date<UIInput type="date" value={to} min={from} max={today} onChange={e=>setTo(e.target.value)}/></label><UIButton disabled={!valid} type="button" onClick={()=>{router.push(`${path}?${new URLSearchParams({range:'custom',start:from,end:to})}`);setOpen(false)}}>Done</UIButton></div>}</div>}
