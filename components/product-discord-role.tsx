'use client';
import {useState} from 'react';
import {toast} from '@/components/site-toast';
import Link from 'next/link';
import {AdminSelect} from './admin-form-controls';
import type {ProductDiscordSettings} from '@/lib/product-discord';
import {saveProductDiscordRole} from '@/lib/product-discord-actions';
export function ProductDiscordRole({productId,settings}:{productId?:string;settings?:ProductDiscordSettings}){
 const [saved,setSaved]=useState(settings?.mappings[productId??'']??'');
 const [savedPolicy,setSavedPolicy]=useState(settings?.policies?.[productId??'']??'shared');
 const [policy,setPolicy]=useState(savedPolicy);
 const [role,setRole]=useState(saved);const [busy,setBusy]=useState(false);
 if(!productId)return <p className="muted">Save the product first to configure its Discord resource role.</p>;
 if(!settings||settings.error)return <><p className="muted">{settings?.error??'Discord is not configured.'}</p><Link className="text-link" href="/admin/integrations/discord">Manage integration</Link></>;
 return <><label>Resource role<AdminSelect aria-label="Discord resource role" value={role} onChange={e=>{setRole(e.target.value);setPolicy('shared');}}><option value="">No resource role</option>{role&&!settings.roles.some(r=>r.id===role)&&<option value={role} disabled>Unavailable role ({role})</option>}{settings.roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</AdminSelect></label><label>Role policy<AdminSelect value={policy} disabled={!role||busy} onChange={e=>setPolicy(e.target.value)}><option value="shared">Shared role</option><option value="exclusive">Exclusive role</option></AdminSelect></label><p className="muted">{policy==='shared'?'Shared roles are never removed by Embernix.':'Only use exclusive roles that no other integration assigns.'} Removal requires the next bot update.</p><button type="button" className="button secondary" disabled={busy||(role===saved&&policy===savedPolicy)} onClick={async()=>{setBusy(true);try{const result=await saveProductDiscordRole(productId,settings.guildId,role,policy);if(result.error)toast.error(result.error);else{setSaved(role);setSavedPolicy(policy);toast.success(result.message);}}catch{toast.error('Could not save role mapping.');}finally{setBusy(false);}}}>{busy?'Saving…':'Save role mapping'}</button></>;
}
