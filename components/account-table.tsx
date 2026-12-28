'use client';
import { UISearchField } from './ui/search-field';
import { UIInput } from './ui/input';
import { UIButton } from './ui/button';

import {Search} from 'lucide-react';
import type {ReactNode} from 'react';
export function AccountFilters({query,onQuery,placeholder,options,value,onValue}:{query:string;onQuery:(v:string)=>void;placeholder:string;options:{value:string;label:string}[];value:string;onValue:(v:string)=>void}){return <div className="ar-toolbar"><UISearchField className="ar-search"><Search aria-hidden="true" size={17}/><UIInput aria-label={placeholder} placeholder={placeholder} value={query} onChange={e=>onQuery(e.target.value)}/></UISearchField><AccountSegments options={options} value={value} onValue={onValue}/></div>}
export function AccountSegments({options,value,onValue}:{options:{value:string;label:string}[];value:string;onValue:(v:string)=>void}){return <div className="ar-segments">{options.map(o=><UIButton type="button" key={o.value} aria-pressed={value===o.value} onClick={()=>onValue(o.value)}>{o.label}</UIButton>)}</div>}
export function AccountTable({headers,children,empty,kind}:{headers:string[];children:ReactNode;empty?:string;kind:string}){return <table className={'ar-table ar-'+kind}><thead><tr>{headers.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{empty?<tr><td colSpan={headers.length} className="ar-empty">{empty}</td></tr>:children}</tbody></table>}
export function AccountPages({page,count,onPage}:{page:number;count:number;onPage:(p:number)=>void}){return count>1?<div className="ar-pages"><UIButton className="ar-btn" disabled={page<=1} onClick={()=>onPage(page-1)}>Previous</UIButton><span>{page} / {count}</span><UIButton className="ar-btn" disabled={page>=count} onClick={()=>onPage(page+1)}>Next</UIButton></div>:null}
export const accountDate=(value:string)=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value));
