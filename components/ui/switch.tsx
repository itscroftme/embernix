"use client";
import { Switch } from '@base-ui/react/switch';
import type { ReactNode } from 'react';
export function UISwitch({checked,onChange,children,className,trackClassName}:{checked:boolean;onChange:(checked:boolean)=>void;children:ReactNode;className:string;trackClassName:string}){
 return <Switch.Root checked={checked} onCheckedChange={onChange} className={className} aria-label={typeof children==='string'?children:undefined}>{children}<span className={trackClassName} aria-hidden="true"/></Switch.Root>;
}
