'use client';
import { UIButton } from './ui/button';

import {useEffect,useState,useRef} from 'react';
import {toast as sonner} from 'sonner';
import {CheckCircle2,AlertCircle,AlertTriangle,Info,X} from 'lucide-react';
type Kind='success'|'error'|'warning'|'info';
const durations={success:5000,error:7000,warning:6000,info:4000};
function ToastCard({id,kind,title,description,duration}:{id:string;kind:Kind;title:string;description?:string;duration:number}){
 const [remaining,setRemaining]=useState(duration);const hover=useRef(false),focus=useRef(false);
 useEffect(()=>{let last=performance.now();const timer=setInterval(()=>{const now=performance.now();const elapsed=now-last;last=now;if(!hover.current&&!focus.current&&!document.hidden)setRemaining(r=>Math.max(0,r-elapsed))},40);return()=>clearInterval(timer)},[]);
 useEffect(()=>{if(remaining<=0)sonner.dismiss(id)},[remaining,id]);
 const Icon=kind==='success'?CheckCircle2:kind==='error'?AlertCircle:kind==='warning'?AlertTriangle:Info;
 return <div className={'en-toast en-toast-'+kind} onMouseEnter={()=>{hover.current=true}} onMouseLeave={()=>{hover.current=false}} onFocusCapture={()=>{focus.current=true}} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))focus.current=false}}><div className="en-toast-body"><Icon size={20} aria-hidden="true"/><div role={kind==='error'?'alert':'status'}><strong>{title}</strong>{description&&<p>{description}</p>}</div><UIButton type="button" aria-label="Dismiss notification" onClick={()=>sonner.dismiss(id)}><X size={17}/></UIButton></div><div className="en-toast-track" aria-hidden="true"><div style={{width:`${remaining/duration*100}%`}}/></div></div>;
}
function show(kind:Kind,message:string|undefined,options?:{description?:string;duration?:number}){const title=message?.trim()||({success:"Changes saved successfully.",error:"Something went wrong. Please try again.",warning:"Please check and try again.",info:"Information"}[kind]);const id=JSON.stringify([kind,title,options?.description]);const duration=options?.duration??(kind==='success'&&/copied/i.test(title)?3000:durations[kind]);return sonner.custom(()=> <ToastCard id={id} kind={kind} title={title} description={options?.description} duration={duration}/>,{id,duration:Infinity,unstyled:true});}
export const toast={success:(title?:string,options?:{description?:string;duration?:number})=>show('success',title,options),error:(title?:string,options?:{description?:string;duration?:number})=>show('error',title,options),info:(title?:string,options?:{description?:string;duration?:number})=>show('info',title,options),warning:(title?:string,options?:{description?:string;duration?:number})=>show('warning',title,options)};
