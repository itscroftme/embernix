import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import {requireAdmin} from '@/lib/actions';
import {DiscordIcon} from './discord-icon';
import './integrations.css';
export default async function Page(){
 const a=await requireAdmin();if(!a)return null;
 const {data}=await a.s.from('discord_integration').select('guild_id').eq('id',true).maybeSingle();
 return <section className="di"><header className="di-heading"><h1>Integrations</h1><p>Connect and manage external services.</p></header><div className="di-catalog"><article className="di-panel"><div className="di-row"><span className="di-icon"><DiscordIcon/></span><div className="di-grow"><h2>Discord</h2><p>Community integration</p></div><span className="di-status">{data?.guild_id?'Configured':'Not configured'}</span></div><p>Manage customer roles, community notifications and support from one place.</p><Link className="di-button" href="/admin/integrations/discord">Manage integration <ArrowRight size={16}/></Link></article></div></section>
}
