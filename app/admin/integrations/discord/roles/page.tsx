import {Users,Info} from 'lucide-react';
import {requireAdmin} from '@/lib/actions';
import {assignableDiscordRoles} from '@/lib/discord-foundation';
import {saveGlobalRoles} from './actions';
import {DiscordSettings,SettingsNotice} from '../ui';
import {SettingsForm} from '../settings-form';
import '../../integrations.css';

export default async function Page(){
 const a=await requireAdmin();if(!a)return null;
 const {data,error}=await a.s.from('discord_integration').select('guild_id,client_role_id,platform_role_id,client_role_policy,platform_role_policy').eq('id',true).maybeSingle();
 const roles=data?.guild_id?await assignableDiscordRoles(data.guild_id).catch(()=>null):null;
 return <DiscordSettings active="Roles" connected={!!roles}>
  <section className="di-panel">
   <div className="di-row di-panel-heading"><Users size={21}/><div className="di-grow"><h2>Global role mappings</h2><p>Assign existing Discord roles to verified customers.</p></div></div>
   {error?<SettingsNotice>Unable to load settings. Check migration 011.</SettingsNotice>:!roles||!data?<SettingsNotice>Connect the server in General and check bot permissions.</SettingsNotice>:
    <SettingsForm key={JSON.stringify(data)} action={saveGlobalRoles}>
     <input type="hidden" name="guild_id" value={data.guild_id}/>
     {([{key:'client_role_id',label:'Customer role',description:'Customers with an active purchase.'},{key:'platform_role_id',label:'Platform role',description:'Customers who purchased through Embernix.'}] as const).map(field=><div className="di-mapping" key={field.key}>
      <div className="di-setting"><label className="di-grow" htmlFor={field.key}><strong>{field.label}</strong><small>{field.description}</small></label><select id={field.key} name={field.key} defaultValue={data[field.key]??''}><option value="">None</option>{data[field.key]&&!roles.some(r=>r.id===data[field.key])&&<option value={data[field.key]}>Unavailable role</option>}{roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
      <div className="di-setting"><label className="di-grow" htmlFor={field.key+'_policy'}><strong>Role policy <span className="di-info" title="Shared roles are never removed. Exclusive roles must not be assigned by other integrations."><Info size={14}/></span></strong><small>{field.key==='client_role_id'?'Customer roles are always shared.':'Exclusive roles may be removed when eligibility ends.'}</small></label><select id={field.key+'_policy'} name={field.key+'_policy'} defaultValue={field.key==='client_role_id'?'shared':data.platform_role_policy??'shared'}><option value="shared">Shared role</option>{field.key==='platform_role_id'&&<option value="exclusive">Exclusive role</option>}</select></div>
     </div>)}
    </SettingsForm>}
  </section>
 </DiscordSettings>
}
