import {cache} from 'react';
import {db,configured,preview} from './supabase';
import {categories as demoCategories,products as demoProducts} from './preview';
import type {Category,Product,Release} from './types';
export const catalog=cache(async function(){
 if(preview())return {categories:demoCategories,products:demoProducts};
 if(!configured())return {categories:[],products:[]};
 const s=await db();
 const [c,p]=await Promise.all([s.from('categories').select('*').order('position'),s.from('products').select('*,category:categories(*)').eq('published',true).order('created_at',{ascending:false})]);
 if(c.error||p.error)throw new Error('Unable to load catalog.');
 return {categories:c.data as Category[],products:p.data as Product[]};
});
export async function details(category:string,slug:string){const {products}=await catalog();return products.find(p=>p.slug===slug&&p.category?.slug===category);}
export async function releases(id:string):Promise<Release[]> {if(!configured())return []; const s=await db();const {data,error}=await s.from('product_releases').select('id,product_id,version,notes,notes_json,created_at').eq('product_id',id).order('created_at',{ascending:false});if(error)throw error;return data??[]}
