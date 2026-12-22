'use client';
import {Search} from 'lucide-react';
import {useState} from 'react';
export function SearchForm({initial='',className='',placeholder='Search products'}:{initial?:string;className?:string;placeholder?:string}){
 const [q,setQ]=useState(initial);
 return <form className={'search '+className} onSubmit={e=>{e.preventDefault();window.location.assign('/products'+(q.trim()?'?q='+encodeURIComponent(q.trim()):''))}}><Search size={19}/><input aria-label={placeholder} placeholder={placeholder} value={q} onChange={e=>setQ(e.target.value)}/><button type="submit" aria-label="Search">Search</button></form>
}
