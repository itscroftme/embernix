'use server';
import {revalidatePath} from 'next/cache';
import {requireAdmin} from '@/lib/actions';
import {credentialsReady,service} from '@/lib/payments/core';
import {isMode,isProvider} from '@/lib/payments/runtime-policy';

export async function savePaymentSettings(form:FormData):Promise<{error?:string;message?:string;revision?:number}>{
 const admin=await requireAdmin();
 if(!admin?.user.email_confirmed_at)return {error:'Verified administrator access required.'};
 const environment=form.get('environment'),provider=form.get('provider'),rawRevision=form.get('revision'),revision=Number(rawRevision);
 const enabled=form.get('enabled')==='on';
 if(!isMode(environment)||!isProvider(provider)||typeof rawRevision!=='string'||rawRevision===''||!Number.isInteger(revision)||revision<0||revision>2147483647)
  return {error:'Invalid settings.'};
 if(enabled&&!credentialsReady(provider,environment))
  return {error:'Configure the selected provider credentials and site URL before enabling checkout.'};
 try{
  const {data,error}=await service().rpc('set_payment_runtime_controls',{
   p_actor:admin.user.id,p_environment:environment,p_provider:provider,p_enabled:enabled,p_expected_revision:revision
  });
  if(error){
   if(error.code==='40001')return {error:'Settings changed. Refresh this page and try again.'};
   if(error.code==='23514')return {error:'Environment cannot be changed while payment orders exist. Review and clean test orders separately; live records must be preserved.'};
   return {error:'Unable to save payment settings.'};
  }
  if(typeof data?.revision!=='number')return {error:'Settings response unavailable. Refresh the page.'};
  revalidatePath('/admin/payment-settings');revalidatePath('/cart');
  return {message:'Payment settings saved.',revision:data.revision};
 }catch{return {error:'Unable to save payment settings.'}}
}
