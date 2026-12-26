'use client';
import {useRef,useState,type ReactNode} from 'react';
import {toast} from '@/components/site-toast';

type SaveResult={error?:string;message?:string};
export function SettingsForm({action,children,label='Save changes',busyLabel='Saving…'}:{action:(form:FormData)=>Promise<SaveResult>;children:ReactNode;label?:string;busyLabel?:string}){
 const [busy,setBusy]=useState(false);
 const locked=useRef(false);
 return <form className="di-form" aria-busy={busy} onSubmit={async e=>{
  e.preventDefault();
  if(locked.current)return;
  const data=new FormData(e.currentTarget);
  locked.current=true;setBusy(true);
  try{
   const result=await action(data);
   if(result.error){toast.error(result.error);return;}
   toast.success(result.message||'Settings saved.');
  }catch{toast.error('Could not save settings. Please try again.');}
  finally{locked.current=false;setBusy(false);}
 }}>
  <fieldset className="di-fields" disabled={busy}>{children}</fieldset>
  <div className="di-actions"><button className="di-button" type="submit" disabled={busy}>{busy?busyLabel:label}</button></div>
 </form>
}
