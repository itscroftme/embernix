'use client';
import {track} from './store-analytics';
import {useEffect} from 'react';
import {useCart} from './cart-context';
import {PaymentStatusActions} from './payment-status-actions';
export function CheckoutResult({order,paid,pending,productIds,initialResume,initialCanCancel}:{order:string;paid:boolean;pending:boolean;productIds:string[];initialResume:string|null;initialCanCancel:boolean}){
 const {ready,removeMany}=useCart();
 useEffect(()=>{if(paid)track('paid','/checkout/result',order)},[paid,order]);
 useEffect(()=>{if(paid&&ready)removeMany(productIds)},[paid,ready,productIds,removeMany]);
 return <PaymentStatusActions order={order} pending={pending} initialResume={initialResume} initialCanCancel={initialCanCancel}/>;
}
