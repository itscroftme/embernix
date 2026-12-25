'use client';
import {useEffect,useState,useRef} from 'react';
import {toast} from 'sonner';
import {Loader} from '@/components/loader';
export type DiscordAccount={discord_id:string;username:string;avatar:string|null;linked_at:string};
function DiscordAvatar({account}:{account:DiscordAccount|null}){
 const [failed,setFailed]=useState(false);
 const src=account?.avatar?`https://cdn.discordapp.com/avatars/${account.discord_id}/${account.avatar}.webp?size=128`:null;
 useEffect(()=>setFailed(false),[src]);
 return <span style={{width:44,height:44,borderRadius:10,display:'grid',placeItems:'center',background:'#5865F2',color:'white',flexShrink:0,overflow:'hidden'}}>{src&&!failed?<img src={src} alt="" width={44} height={44} referrerPolicy="no-referrer" onError={()=>setFailed(true)} style={{objectFit:'cover',display:'block'}}/>:<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.3 4.4a19 19 0 0 0-4.7-1.5l-.6 1.2a17 17 0 0 0-6 0l-.6-1.2a19 19 0 0 0-4.7 1.5C.7 8.8-.1 13.1.3 17.4a19 19 0 0 0 5.8 2.9l1.2-2a12 12 0 0 1-1.8-.9l.4-.3a14 14 0 0 0 12.2 0l.4.3a12 12 0 0 1-1.8.9l1.2 2a19 19 0 0 0 5.8-2.9c.5-5-1-9.3-3.4-13ZM8.1 14.6c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Zm7.8 0c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Z"/></svg>}</span>;
}
export function DiscordIdentity({account}:{account:DiscordAccount|null}){
 return <div style={{display:'flex',alignItems:'center',gap:12,minWidth:0}}><DiscordAvatar account={account}/><div style={{minWidth:0,overflowWrap:'anywhere'}}><span style={{fontWeight:500}}>Discord</span><p className="muted" style={{margin:'2px 0 0',fontSize:14}}>{account?.username??'Not connected'}</p></div></div>;
}
export function DiscordConnection(){
 const [account,setAccount]=useState<DiscordAccount|null>(null);
 const [loading,setLoading]=useState(true),[error,setError]=useState(false),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{let active=true;fetch('/api/discord/status',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{if(active)setAccount(d.account??null)}).catch(()=>{if(active)setError(true)}).finally(()=>{if(active)setLoading(false)});const url=new URL(window.location.href);const result=url.searchParams.get('discord');if(result){if(result==='connected')toast.success('Discord account connected.');else toast.error(result==='already_linked'?'This account is already linked. Disconnect the existing connection first.':'Discord connection could not be completed.');url.searchParams.delete('discord');window.history.replaceState(window.history.state,'',url.toString())}return()=>{active=false}},[]);
 useEffect(()=>{const reset=()=>{lock.current=false;setBusy(false)};window.addEventListener('pageshow',reset);return()=>window.removeEventListener('pageshow',reset)},[]);
 async function disconnect(){if(lock.current)return;lock.current=true;setBusy(true);try{const r=await fetch('/api/discord/disconnect',{method:'POST'});if(!r.ok)throw Error();setAccount(null);toast.success('Discord account disconnected.')}catch{toast.error('Unable to disconnect Discord. Try again.')}finally{lock.current=false;setBusy(false)}}
 function connect(){if(lock.current)return;lock.current=true;setBusy(true);window.location.assign('/api/discord/connect')}
 return <section className="panel settings-panel ar-settings" style={{display:'grid',gap:20}}><h2 style={{margin:0}}>Connected accounts</h2>{loading?<div style={{minHeight:44,display:'flex',alignItems:'center'}}><Loader label="Loading Discord connection"/></div>:error?<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12}}><span className="muted">Unable to load Discord connection.</span><button type="button" className="button secondary" onClick={()=>window.location.reload()}>Retry</button></div>:<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:16,flexWrap:'wrap'}}><DiscordIdentity account={account}/><button type="button" className={'button '+(account?'secondary':'primary')} style={{minWidth:150}} disabled={busy} aria-busy={busy} aria-label={account?'Disconnect Discord':'Connect Discord'} onClick={account?disconnect:connect}>{busy?<Loader/>:account?'Disconnect':'Connect Discord'}</button></div>}</section>;
}
