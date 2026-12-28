'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {toast} from '@/components/site-toast';
import {savePaymentSettings} from './actions';
import type {Mode,Provider,PaymentSettings} from '@/lib/payments/runtime-policy';

function ProviderMark({provider}:{provider:Provider}){
 return provider==='paddle'
  ? <svg className="ps-provider-mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#FDDD35"/><path d="M2.363 7.904v.849a3.95 3.95 0 0 1 3.65 2.425c.198.476.3.987.299 1.502h.791c0-1.04.416-2.037 1.157-2.772a3.962 3.962 0 0 1 2.792-1.149V7.91a3.959 3.959 0 0 1-3.65-2.425 3.893 3.893 0 0 1-.299-1.502h-.791c0 1.04-.416 2.037-1.157 2.772a3.96 3.96 0 0 1-2.792 1.149Z" fill="#1B1B18" transform="translate(12 12) scale(1.65) translate(-6.707 -8.33)"/></svg>
  : <svg className="ps-provider-mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#FA4616"/><path d="M60.9 0C35.7 0 18.4 11.1 5.2 23.5c0 0-5.3 5-5.2 5.2l55.2 55.2 55.2-55.2C99.9 14.3 80.2 0 60.9 0m136.3 0c-25.2 0-42.5 11.1-55.7 23.5 0 0-4.8 4.9-5.1 5.2L68.2 96.9l55.1 55.1L246.6 28.7C236.1 14.3 216.5 0 197.2 0m136.6 0c-25.2 0-42.5 11.1-55.7 23.5 0 0-5 4.9-5.2 5.2L136.4 165.2l14.4 14.4c22.3 22.3 58.9 22.3 81.3 0L383 28.7h.2C372.8 14.3 353.1 0 333.8 0" fill="white" transform="translate(3 7.4) scale(.047)"/></svg>;
}

type Readiness=Record<Mode,Record<Provider,boolean>>;
export function PaymentSettingsForm({settings,ready,hasOrders}:{settings:PaymentSettings;ready:Readiness;hasOrders:boolean}){
 const router=useRouter();
 const [environment,setEnvironment]=useState(settings.environment);
 const [provider,setProvider]=useState(settings.active_provider);
 const [enabled,setEnabled]=useState(settings.checkout_enabled);
 const [revision,setRevision]=useState(settings.revision);
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const configured=ready[environment][provider];
 return <form className="ps-form" aria-busy={busy} onSubmit={async e=>{
  e.preventDefault();if(lock.current)return;
  if(environment==='live'&&settings.environment!=='live'&&enabled&&!window.confirm('Enable real payments in Live mode?'))return;
  const data=new FormData(e.currentTarget);lock.current=true;setBusy(true);
  try{const result=await savePaymentSettings(data);if(result.error){toast.error(result.error);return;}if(result.revision!==undefined)setRevision(result.revision);toast.success(result.message);router.refresh();}
  catch{toast.error('Unable to save settings.');}finally{lock.current=false;setBusy(false);}
 }}>
  <input type="hidden" name="revision" value={revision}/>
  <input type="hidden" name="environment" value={environment}/>
  <fieldset disabled={busy} className="ps-fields">
   <div className="ps-row">
    <div><h2>Payment environment</h2><p>Test or real transactions.</p></div>
    <div className="ps-choice" role="group" aria-label="Payment environment">
     {(['sandbox','live'] as Mode[]).map(m=><button type="button" key={m} aria-pressed={environment===m} disabled={hasOrders&&m!==settings.environment} onClick={()=>setEnvironment(m)}>{m==='sandbox'?'Sandbox':'Live'}</button>)}
    </div>
   </div>
   {hasOrders&&<p className="ps-note">Environment cannot be switched while payment orders exist.</p>}
   <div className="ps-row"><div><h2>Payment provider</h2><p>Provider for new checkouts.</p></div>
    <div className="ps-providers" role="radiogroup" aria-label="Payment provider">
     {(['paddle','whop'] as Provider[]).map(p=><label key={p} className="ps-provider" data-selected={provider===p}>
      <input type="radio" name="provider" value={p} checked={provider===p} onChange={()=>setProvider(p)}/>
      <ProviderMark provider={p}/><span className="ps-provider-name">{p==='paddle'?'Paddle':'Whop'}</span>
      <span className="ps-switch-track" aria-hidden="true"/>
     </label>)}
    </div>
   </div>
   <div className="ps-row"><div><h2>Enable payments</h2><p>Accept new paid checkouts.</p></div><label className="ps-toggle"><input type="checkbox" role="switch" name="enabled" checked={enabled} onChange={e=>setEnabled(e.target.checked)} aria-label="Enable payments"/><span className="ps-switch-track" aria-hidden="true"/></label></div>
  </fieldset>
  <div className="ps-bottom">
   <div className="ps-footer">
   <div className="ps-summary" aria-label="Selected settings" aria-live="polite">
    <span className={'ps-badge '+(environment==='sandbox'?'ps-sandbox':'ps-ready')}>{environment==='sandbox'?'Sandbox':'Live'}</span>
    <span className="ps-badge">{provider==='paddle'?'Paddle':'Whop'}</span>
    <span className={'ps-badge '+(enabled?'ps-ready':'')}>{enabled?'Enabled':'Disabled'}</span>
   </div>
   <button className="ps-save" type="submit" disabled={busy||(enabled&&!configured)}>{busy?'Saving…':'Save changes'}</button>
   </div>
   {!configured&&<p className="ps-warning" role="status">Credentials missing or site URL invalid.</p>}
   {(environment!==settings.environment||provider!==settings.active_provider)&&<p className="ps-note">Product and coupon IDs must match the selected payment configuration.</p>}
  </div>
 </form>
}
