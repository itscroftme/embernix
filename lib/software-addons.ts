import 'server-only';
import {configured,db} from './supabase';
import type {Product} from './types';
export async function publicAddons(products:Product[]):Promise<Product[]> {
 if(!configured()||!products.length)return [];
 const s=await db();
 const {data,error}=await s.rpc('public_software_addons');
 if(error)throw Error('Unable to load add-ons');
 return (data??[]).flatMap((a:{id:string;product_id:string;title:string;price_cents:number;description:string;description_json:unknown;version:string})=>{
 const parent=products.find(p=>p.id===a.product_id);
 return parent?[{...parent,id:a.id,title:a.title,price_cents:a.price_cents,description:a.description,description_json:a.description_json,version:a.version,addonParentId:parent.id,summary:'Add-on for '+parent.title}]:[];
 });
}
