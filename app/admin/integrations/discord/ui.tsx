import Link from 'next/link';
import {ChevronLeft, AlertCircle} from 'lucide-react';
import {DiscordIcon} from '../discord-icon';
import type {ReactNode} from 'react';

const tabs = [['General',''],['Roles','/roles'],['Channels','/channels'],['Personal DMs','/dms'],['Tickets','/tickets']] as const;
export function DiscordSettings({active,connected,children}:{active:typeof tabs[number][0];connected?:boolean;children:ReactNode}){
 return <section className="di">
  <Link className="di-back" href="/admin/integrations"><ChevronLeft size={16}/> Integrations</Link>
  <header className="di-heading di-row"><span className="di-icon"><DiscordIcon/></span><div className="di-grow"><h1>Discord</h1><p>Manage your community integration.</p></div>{connected!==undefined&&<span className={'di-status'+(connected?' di-connected':'')}>{connected?'Connected':'Not connected'}</span>}</header>
  <nav className="di-tabs" aria-label="Discord settings">{tabs.map(([label,path])=><Link key={path} aria-current={active===label?'page':undefined} href={'/admin/integrations/discord'+path}>{label}</Link>)}</nav>
  {children}
 </section>
}
export function SettingsNotice({children}:{children:ReactNode}){return <div className="di-notice" role="status"><AlertCircle size={17}/><span>{children}</span></div>}
export function SwitchRow({name,label,description,checked}:{name:string;label:string;description?:string;checked:boolean}){
 return <label className="di-switch-row"><span className="di-grow"><strong>{label}</strong>{description&&<small>{description}</small>}</span><input className="di-switch" type="checkbox" role="switch" name={name} defaultChecked={checked}/></label>
}
