'use client';
import {Search} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {useState} from 'react';
export function SearchForm({initial='',className='',placeholder='Search products'}:{initial?:string;className?:string;placeholder?:string}){
 const router=useRouter();const [q,setQ]=useState(initial);
 return <form className={'search '+className} onSubmit={e=>{e.preventDefault();router.push('/products'+(q.trim()?'?q='+encodeURIComponent(q.trim()):''))}}><Search size={19}/><input aria-label={placeholder} placeholder={placeholder} value={q} onChange={e=>setQ(e.target.value)}/><button type="submit" aria-label="Search">Search</button></form>
}
