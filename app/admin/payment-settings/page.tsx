import {requireAdmin} from '@/lib/actions';
import {credentialsReady,paymentSettings,service} from '@/lib/payments/core';
import {PaymentSettingsForm} from './settings-form';
import './payment-settings.css';

export default async function PaymentSettingsPage(){
 if(!await requireAdmin())return null;
 const settings=await paymentSettings();
 if(!settings)return <section className="ps"><h1>Payment settings</h1><p>Payment configuration unavailable. Verify migration 042 and database access.</p></section>;
 const {data,error}=await service().from('orders').select('id').in('provider',['paddle','whop']).limit(1);
 if(error)return <section className="ps"><h1>Payment settings</h1><p>Unable to verify existing payment orders. Please try again.</p></section>;
 const ready={sandbox:{paddle:credentialsReady('paddle','sandbox'),whop:credentialsReady('whop','sandbox')},live:{paddle:credentialsReady('paddle','live'),whop:credentialsReady('whop','live')}};
 return <section className="ps"><header><h1>Payment settings</h1></header>
 <PaymentSettingsForm key={settings.revision} settings={settings} ready={ready} hasOrders={!!data?.length}/></section>
}
