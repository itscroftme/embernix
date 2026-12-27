import {requireAdmin} from '@/lib/actions';
import {discordInventory} from '@/lib/discord-foundation';
import {discordAdmin} from '@/lib/discord-oauth';
import {ticketDefaults,type TicketSettings} from '@/lib/discord-ticket-settings';
import {DiscordSettings,SettingsNotice} from '../ui';
import {TicketSettingsForm} from './ticket-settings-form';
import '../../integrations.css';
export default async function Page(){
 const admin=await requireAdmin();if(!admin?.user.email_confirmed_at)return null;
 const {data:integration}=await admin.s.from('discord_integration').select('guild_id').eq('id',true).maybeSingle();
 const id=integration?.guild_id;
 if(!id)return <DiscordSettings active="Tickets"><SettingsNotice>Connect your Discord server in General first.</SettingsNotice></DiscordSettings>;
 const [inv,settings,panel]=await Promise.all([discordInventory(id).catch(()=>null),admin.s.from('discord_ticket_settings').select('*').eq('guild_id',id).maybeSingle(),discordAdmin().from('discord_ticket_panel').select('message_id').eq('guild_id',id).maybeSingle()]);
 if(settings.error)return <DiscordSettings active="Tickets"><SettingsNotice>Apply migration 035 to configure Discord tickets.</SettingsNotice></DiscordSettings>;
 if(!inv)return <DiscordSettings active="Tickets"><SettingsNotice>Unable to retrieve Discord channels and roles. Check the connection.</SettingsNotice></DiscordSettings>;
 const data=settings.data,legacyPanel=process.env.DISCORD_TICKET_PANEL_CHANNEL_ID||'',legacyCategory=process.env.DISCORD_TICKET_CATEGORY_ID||'';
 const config={...ticketDefaults,...(data??{panel_channel_id:legacyPanel,open_category_id:legacyCategory,enabled:Boolean(legacyPanel&&legacyCategory)})} as TicketSettings;
 const status=data?.panel_request_id&&data.panel_request_id!==data.panel_processed_id?'Update queued':panel.data?'Published':'Not published';
 return <DiscordSettings active="Tickets" connected><TicketSettingsForm config={config} status={status} channels={inv.channels.filter(c=>c.type===0)} categories={inv.categories} roles={inv.roles.filter(r=>!r.managed)}/></DiscordSettings>;
}
