'use client';
import { UIInput } from './ui/input';
import { UIButton } from './ui/button';

import {useRouter} from 'next/navigation';
import {Search} from 'lucide-react';
import {useState} from 'react';
export function SearchForm({initial='',className='',placeholder='Search products'}:{initial?:string;className?:string;placeholder?:string}){
 const router=useRouter();
 const [q,setQ]=useState(initial);
 return <form className={'search '+className} onSubmit={e=>{e.preventDefault();window.dispatchEvent(new Event('embernix:navigate'));router.push('/products'+(q.trim()?'?q='+encodeURIComponent(q.trim()):''))}}><Search size={19}/><UIInput aria-label={placeholder} placeholder={placeholder} value={q} onChange={e=>setQ(e.target.value)}/><UIButton type="submit" aria-label="Search">Search</UIButton></form>
}
