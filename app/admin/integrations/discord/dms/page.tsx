import {MessageSquare} from 'lucide-react';
import {requireAdmin} from '@/lib/actions';
import {saveDMSettings} from './actions';
import {DiscordSettings,SettingsNotice,SwitchRow} from '../ui';
import {SettingsForm} from '../settings-form';
import '../../integrations.css';

const events=[['purchase','New purchases'],['registration','New registrations'],['review','Customer reviews'],['refund','Refunds'],['payment_error','Payment errors']] as const;
export default async function Page(){
 const a=await requireAdmin();if(!a)return null;
 const {data,error}=await a.s.from('discord_dm_settings').select('recipient_id,enabled,events').eq('id',true).maybeSingle();
 return <DiscordSettings active="Personal DMs">
  <section className="di-panel">
   <div className="di-row di-panel-heading"><MessageSquare size={21}/><div className="di-grow"><h2>Personal notifications</h2><p>Receive business updates privately on Discord.</p></div></div>
   {error?<SettingsNotice>Unable to load personal notifications. Check migration 027.</SettingsNotice>:
    <SettingsForm key={JSON.stringify(data)} action={saveDMSettings}>
     <div className="di-event-group">
      <SwitchRow name="enabled" label="Enable personal notifications" checked={data?.enabled??false}/>
      <div className="di-setting"><label className="di-grow" htmlFor="recipient_id"><strong>Recipient user ID</strong><small>Your personal Discord account ID.</small></label><input id="recipient_id" name="recipient_id" pattern="[0-9]{17,20}" inputMode="numeric" defaultValue={data?.recipient_id??''} placeholder="Discord user ID"/></div>
     </div>
     <section className="di-event-group"><h3>Notification events</h3>{events.map(([event,label])=><SwitchRow key={event} name={event} label={label} checked={data?.events?.includes(event)??true}/>)}</section>
    </SettingsForm>}
  </section>
 </DiscordSettings>
}
