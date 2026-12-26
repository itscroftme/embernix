import {Hash,Users,Server} from 'lucide-react';
import {requireAdmin} from '@/lib/actions';
import {discordInventory} from '@/lib/discord-foundation';
import {saveDiscord} from './actions';
import {DiscordSettings,SettingsNotice} from './ui';
import {SettingsForm} from './settings-form';
import '../integrations.css';

export default async function Page(){
 const a=await requireAdmin();if(!a)return null;
 const {data,error}=await a.s.from('discord_integration').select('guild_id').eq('id',true).maybeSingle();
 const inventory=data?.guild_id?await discordInventory(data.guild_id).catch(()=>null):null;
 const tokenConfigured=Boolean(process.env.DISCORD_BOT_TOKEN);
 return <DiscordSettings active="General" connected={!!inventory}>
  <section className="di-panel">
   <div className="di-row di-panel-heading"><Server size={21}/><div className="di-grow"><h2>Server connection</h2><p>{inventory?inventory.guild.name+' · '+inventory.bot.username:'Connect your Discord server.'}</p></div></div>
   {error?<SettingsNotice>Unable to load configuration. Check migration 010.</SettingsNotice>:<>
    {!tokenConfigured?<SettingsNotice>Discord bot token is missing from the server environment.</SettingsNotice>:data?.guild_id&&!inventory?<SettingsNotice>Unable to retrieve server information. Check bot membership and permissions.</SettingsNotice>:null}
    <SettingsForm key={data?.guild_id??'new'} action={saveDiscord} label="Verify and save" busyLabel="Verifying…">
     <div className="di-setting"><div className="di-grow"><strong>Bot token</strong><small>Server environment</small></div><span className={'di-status'+(tokenConfigured?' di-connected':'')}>{tokenConfigured?'Configured':'Missing'}</span></div>
     <div className="di-setting"><label className="di-grow" htmlFor="guild_id"><strong>Discord server ID</strong><small>Copy the ID using Discord Developer Mode.</small></label><input id="guild_id" name="guild_id" required pattern="[0-9]{17,20}" inputMode="numeric" defaultValue={data?.guild_id??''} placeholder="Server ID"/></div>
    </SettingsForm>
   </>}
  </section>
  {inventory&&<div className="di-inventory">
   <section className="di-panel"><div className="di-row di-panel-heading"><Users size={20}/><h2 className="di-grow">Existing roles</h2><span className="di-status">{inventory.roles.length}</span></div><div className="di-list">{inventory.roles.map(r=><div className="di-list-row" key={r.id}><span className="di-role-dot"/><span className="di-grow">{r.name}</span>{r.managed&&<small>Managed</small>}</div>)}</div></section>
   <section className="di-panel"><div className="di-row di-panel-heading"><Hash size={20}/><h2 className="di-grow">Existing channels</h2><span className="di-status">{inventory.channels.length}</span></div><div className="di-list">{inventory.channels.map(c=><div className="di-list-row" key={c.id}><Hash size={16}/><span className="di-grow">{c.name}</span></div>)}</div></section>
  </div>}
 </DiscordSettings>
}
