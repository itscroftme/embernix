'use client';
import Script from 'next/script';
import {useRef,useState} from 'react';
import Link from 'next/link';
type PaddleInstance={Environment:{set:(mode:'sandbox')=>void};Initialize:(options:{token:string})=>void;Checkout:{open:(options:{transactionId:string;settings:{successUrl:string;displayMode:'overlay';theme:'dark';allowLogout:boolean;showAddDiscounts:boolean}})=>void}};
export function PaddleCheckout({token,environment,transaction,successUrl}:{token:string;environment:string;transaction:string;successUrl:string}){
 const [ready,setReady]=useState(false),[error,setError]=useState(false);const initialized=useRef(false);
 const open=()=>{const paddle=(window as unknown as {Paddle?:PaddleInstance}).Paddle;if(!paddle){setError(true);return}try{if(!initialized.current){if(environment==='sandbox')paddle.Environment.set('sandbox');paddle.Initialize({token});initialized.current=true}paddle.Checkout.open({transactionId:transaction,settings:{successUrl,displayMode:'overlay',theme:'dark',allowLogout:false,showAddDiscounts:false}})}catch{setError(true)}};
 return <><Script src="https://cdn.paddle.com/paddle/v2/paddle.js" onReady={()=>{setReady(true);open()}} onError={()=>setError(true)}/><button className="button primary" disabled={!ready} onClick={open}>Open secure checkout</button>{error&&<p className="muted">Checkout could not load. Return to the cart and try again.</p>}<Link href="/cart" className="text-link">Return to cart</Link></>;
}
