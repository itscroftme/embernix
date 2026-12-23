import {BookOpen,Rocket,CreditCard,KeyRound,Download,UserRound,Wrench,Wallet} from 'lucide-react';
const icons={'book-open':BookOpen,rocket:Rocket,'credit-card':CreditCard,'key-round':KeyRound,download:Download,'user-round':UserRound,wrench:Wrench,wallet:Wallet};
export function KBIcon({name,size=24}:{name:string;size?:number}){const Icon=icons[name as keyof typeof icons]||BookOpen;return <Icon size={size}/>}
