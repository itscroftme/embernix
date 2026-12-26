import {Hash} from 'lucide-react';
import {requireAdmin} from '@/lib/actions';
import {discordInventory} from '@/lib/discord-foundation';
import {discordEvents} from '@/lib/discord-notification-events';
import {saveChannels} from './actions';
import {DiscordSettings,SettingsNotice} from '../ui';
import {SettingsForm} from '../settings-form';
import '../../integrations.css';

export default async function Page(){
 const a=await requireAdmin();if(!a)return null;
 const {data,error}=await a.s.from('discord_integration').select('guild_id').eq('id',true).maybeSingle();
 const [inventory,settings]=await Promise.all([
  data?.guild_id?discordInventory(data.guild_id).catch(()=>null):null,
  data?.guild_id?a.s.from('discord_notification_channels').select('event,channel_id').eq('guild_id',data.guild_id):null
 ]);
 const channels=inventory?.channels.filter(c=>c.type===0||c.type===5)??[];
 const groups=[{label:'Commerce & customers',events:['purchase','registration','review','refund','payment_error']},{label:'Content',events:['product_publication','product_update','blog_publication']},{label:'Support',events:['support_ticket','support_reply']}];
 return <DiscordSettings active="Channels" connected={!!inventory}>
  <section className="di-panel">
   <div className="di-row di-panel-heading"><Hash size={21}/><div className="di-grow"><h2>Channel notifications</h2><p>Choose a channel for each event, or disable delivery.</p></div></div>
   {error||settings?.error?<SettingsNotice>Unable to load channel settings. Check migration 016.</SettingsNotice>:!inventory||!data?<SettingsNotice>Connect your Discord server in General.</SettingsNotice>:
    <SettingsForm key={JSON.stringify(settings?.data??[])} action={saveChannels}>
     <input type="hidden" name="guild_id" value={data.guild_id}/>
     {groups.map(group=><section className="di-event-group" key={group.label}><h3>{group.label}</h3>{discordEvents.filter(([event])=>group.events.includes(event)).map(([event,label])=>{const selected=settings?.data?.find(r=>r.event===event)?.channel_id??'';return <div className="di-setting" key={event}><label className="di-grow" htmlFor={event}><strong>{label}</strong></label><select id={event} name={event} defaultValue={selected}><option value="">Disabled</option>{selected&&!channels.some(c=>c.id===selected)&&<option value={selected}>Unavailable channel</option>}{channels.map(c=><option key={c.id} value={c.id}>#{c.name}</option>)}</select></div>})}</section>)}
    </SettingsForm>}
  </section>
 </DiscordSettings>
}
