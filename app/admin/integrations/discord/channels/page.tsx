import Link from 'next/link';
import {ChevronLeft,Hash} from 'lucide-react';
import {requireAdmin} from '@/lib/actions';
import {discordInventory} from '@/lib/discord-foundation';
import {discordEvents} from '@/lib/discord-notification-events';
import {DiscordIcon} from '../../discord-icon';
import {saveChannels} from './actions';
import '../../integrations.css';
export default async function Page({searchParams}:{searchParams:Promise<{result?:string}>}){
 const a=await requireAdmin();if(!a)return null;
 const {result}=await searchParams;
 const {data,error}=await a.s.from('discord_integration').select('guild_id').eq('id',true).maybeSingle();
 const inventory=data?.guild_id?await discordInventory(data.guild_id).catch(()=>null):null;
 const settings=data?.guild_id?await a.s.from('discord_notification_channels').select('event,channel_id').eq('guild_id',data.guild_id):null;
 const channels=inventory?.channels.filter(c=>c.type===0||c.type===5)??[];
 const notice=error||settings?.error?'Unable to load settings. Check migration 016.':!inventory?'Connect your Discord server first.':result==='saved'?'Channel settings saved.':result==='invalid-channel'?'Select an available text or announcement channel.':result==='connection-error'?'Server connection changed or is unavailable.':result==='database-error'?'Unable to save settings.':null;
 return <section className="di"><Link className="di-back" href="/admin/integrations"><ChevronLeft size={16}/> Integrations</Link><header className="di-heading di-row"><span className="di-icon"><DiscordIcon/></span><div className="di-grow"><h1>Discord</h1><p>Manage your community integration.</p></div><span className={'di-status'+(inventory?' di-connected':'')}>{inventory?'Connected':'Not connected'}</span></header><nav className="di-tabs" aria-label="Discord settings"><Link href="/admin/integrations/discord">General</Link><Link href="/admin/integrations/discord/roles">Roles</Link><span aria-current="page">Channels</span></nav><section className="di-panel"><div className="di-row"><Hash size={22}/><div className="di-grow"><h2>Channel notifications</h2><p>Choose where each event is delivered.</p></div></div>{notice&&<div role="status" className={'di-notice'+(result==='saved'&&!settings?.error&&inventory?' di-success':'')}>{notice}</div>}{inventory&&data&&!settings?.error&&<form action={saveChannels} className="di-form di-role-form"><input type="hidden" name="guild_id" value={data.guild_id}/>{discordEvents.map(([event,label])=>{const selected=settings?.data?.find(r=>r.event===event)?.channel_id??'';return <div className="di-form" key={event}><label htmlFor={event}>{label}</label><select id={event} name={event} defaultValue={selected}><option value="">Disabled</option>{selected&&!channels.some(c=>c.id===selected)&&<option value={selected} disabled>Previously selected channel (unavailable)</option>}{channels.map(c=><option key={c.id} value={c.id}>#{c.name}</option>)}</select></div>})}<button className="di-button" type="submit">Save changes</button></form>}<div className="di-inset"><p>Delivery is enabled in the next bot update. Choose channels where the bot can view and send messages.</p></div></section></section>;
}
