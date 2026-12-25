import Link from 'next/link';
import {ChevronLeft,CheckCircle2,AlertCircle,Hash,Users,Server} from 'lucide-react';
import {requireAdmin} from '@/lib/actions';
import {discordInventory} from '@/lib/discord-foundation';
import {saveDiscord} from './actions';
import {DiscordIcon} from '../discord-icon';
import '../integrations.css';
export default async function Page({searchParams}:{searchParams:Promise<{result?:string}>}){
 const a=await requireAdmin();if(!a)return null;
 const {result}=await searchParams;
 const {data,error}=await a.s.from('discord_integration').select('guild_id').eq('id',true).maybeSingle();
 let inventory:Awaited<ReturnType<typeof discordInventory>>|null=null;
 if(data?.guild_id){try{inventory=await discordInventory(data.guild_id);}catch{/* Show disconnected state. */}}
 const tokenConfigured=Boolean(process.env.DISCORD_BOT_TOKEN);
 const notice=error?'Apply migration 010 before saving settings.':result==='connection-error'?'Unable to verify server. Check token, server ID and bot membership.':result==='database-error'?'Unable to save configuration.':!tokenConfigured?'Bot token missing from server environment.':data?.guild_id&&!inventory?'Unable to retrieve Discord server information.':result==='saved'?'Configuration saved.':null;
 const success=result==='saved'&&!!inventory&&!error;
 return <section className="di"><Link className="di-back" href="/admin/integrations"><ChevronLeft size={16}/> Integrations</Link><header className="di-heading di-row"><span className="di-icon"><DiscordIcon/></span><div className="di-grow"><h1>Discord</h1><p>Manage your community integration.</p></div><span className={'di-status'+(inventory?' di-connected':'')}>{inventory?'Connected':'Not connected'}</span></header><nav className="di-tabs" aria-label="Discord settings"><span aria-current="page">General</span><Link href="/admin/integrations/discord/roles">Roles</Link><Link href="/admin/integrations/discord/channels">Channels</Link></nav>
 <div className="di-panel"><div className="di-row"><Server size={22}/><div className="di-grow"><h2>Server connection</h2><p>{inventory?`Connected to ${inventory.guild.name} as ${inventory.bot.username}`:'Connect your Discord server.'}</p></div></div><div className="di-inset di-row"><span>Bot token</span><span className="di-grow"/><span className="di-status">{tokenConfigured?'Configured':'Missing'}</span></div>{notice&&<div role="status" className={'di-notice'+(success?' di-success':'')}>{success?<CheckCircle2 size={18}/>:<AlertCircle size={18}/>}<span>{notice}</span></div>}<form action={saveDiscord} className="di-form"><label htmlFor="guild_id">Discord server ID</label><div className="di-row di-form-row"><input id="guild_id" name="guild_id" required pattern="[0-9]{17,20}" defaultValue={data?.guild_id??''} placeholder="Server ID"/><button className="di-button" type="submit">Verify and save</button></div><p>Use the server ID from Discord Developer Mode.</p></form></div>
 {inventory&&<div className="di-inventory"> <section className="di-panel"><div className="di-row"><Users size={20}/><h2 className="di-grow">Existing roles</h2><span className="di-status">{inventory.roles.length}</span></div><div className="di-list">{inventory.roles.map(r=><div className="di-list-row" key={r.id}><span className="di-role-dot"/><span className="di-grow">{r.name}</span>{r.managed&&<small>Managed</small>}</div>)}</div></section><section className="di-panel"><div className="di-row"><Hash size={20}/><h2 className="di-grow">Existing channels</h2><span className="di-status">{inventory.channels.length}</span></div><div className="di-list">{inventory.channels.map(c=><div className="di-list-row" key={c.id}><Hash size={16}/><span className="di-grow">{c.name}</span></div>)}</div></section></div>}
 </section>
}
