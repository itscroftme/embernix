'use client';
import {useEffect,useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
import {AccountFilters} from './account-table';
import {ticketStatuses,statusLabel} from '@/lib/tickets';
export function AccountTicketFilters({initialQuery,initialStatus}:{initialQuery:string;initialStatus:string}){const router=useRouter();const [query,setQuery]=useState(initialQuery),[status,setStatus]=useState(initialStatus);const last=useRef({query:initialQuery,status:initialStatus});useEffect(()=>{if(query===last.current.query&&status===last.current.status)return;const timer=setTimeout(()=>{const q=new URLSearchParams();if(query.trim())q.set('q',query.trim().slice(0,120));if(status!=='all')q.set('status',status);last.current={query,status};router.replace('/account/tickets'+(q.size?'?'+q.toString():''),{scroll:false})},300);return ()=>clearTimeout(timer)},[query,status,router]);return <AccountFilters query={query} onQuery={v=>setQuery(v.slice(0,120))} placeholder="Search tickets" options={[{value:'all',label:'All'},...ticketStatuses.map(s=>({value:s,label:statusLabel(s)}))]} value={status} onValue={setStatus}/>}
