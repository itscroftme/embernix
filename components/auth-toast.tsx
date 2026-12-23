'use client';
import {useEffect,useState} from 'react';
import {CheckCircle2,AlertCircle,X} from 'lucide-react';
export type AuthNotice={id:number;title:string;message:string;error:boolean};
export function AuthToast({notice,onClose}:{notice:AuthNotice;onClose:()=>void}){
 const duration=notice.error?7000:5000;
 const [paused,setPaused]=useState(false),[remaining,setRemaining]=useState(duration);
 useEffect(()=>{if(paused)return;let last=performance.now();const timer=setInterval(()=>{const now=performance.now(),elapsed=now-last;last=now;setRemaining(v=>Math.max(0,v-elapsed))},40);return()=>clearInterval(timer)},[paused]);
 useEffect(()=>{if(remaining===0)onClose()},[remaining,onClose]);
 const Icon=notice.error?AlertCircle:CheckCircle2;
 return <div className={'auth-toast '+(notice.error?'is-error':'is-success')} onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocusCapture={()=>setPaused(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setPaused(false)}}><div className="auth-toast-body"><Icon size={22} aria-hidden="true"/><div role={notice.error?'alert':'status'}><strong>{notice.title}</strong><p>{notice.message}</p></div><button type="button" aria-label="Dismiss notification" onClick={onClose}><X size={17}/></button></div><div className="auth-toast-track" aria-hidden="true"><div style={{width:`${remaining/duration*100}%`}}/></div></div>
}
