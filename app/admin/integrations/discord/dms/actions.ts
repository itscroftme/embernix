'use server';
import {revalidatePath} from 'next/cache';
import {requireAdmin} from '@/lib/actions';
const events=['purchase','registration','review','refund','payment_error'];
export async function saveDMSettings(form:FormData){
 const a=await requireAdmin();if(!a)return {error:'Administrator access required.'};
 const recipient=String(form.get('recipient_id')??'').trim();
 const enabled=form.get('enabled')==='on';
 if((recipient&&!/^[0-9]{17,20}$/.test(recipient))||(enabled&&!recipient))return {error:'Enter a valid Discord user ID.'};
 const {error}=await a.s.from('discord_dm_settings').upsert({id:true,recipient_id:recipient||null,enabled,events:events.filter(e=>form.get(e)==='on')});
 if(error)return {error:'Unable to save settings.'};
 revalidatePath('/admin/integrations/discord/dms');
 return {message:'Personal notification settings saved.'};
}
