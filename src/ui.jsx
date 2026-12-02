import React from 'react';
import { FileText } from 'lucide-react';

export const niceDate=value=>value?new Date(value).toLocaleDateString('tr-TR',{day:'2-digit',month:'short',year:'numeric'}):'—';
export const niceDateTime=value=>value?new Date(value).toLocaleString('tr-TR',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
export const roleLabel=role=>({admin:'Yönetici',quality:'Kalite',personnel:'Personel'})[role]||role;
export function Pill({children,tone='neutral'}){return <span className={'pill pill-'+tone}>{children}</span>;}
export function SectionHeading({kicker,title,description,action}){
  return <div className="section-heading"><div><span className="eyebrow">{kicker}</span>
    <h1>{title}</h1>{description&&<p>{description}</p>}</div>{action&&<div className="heading-actions">{action}</div>}</div>;
}
export function Empty({icon:Icon=FileText,title,detail}){return <div className="empty"><Icon size={34}/><strong>{title}</strong><p>{detail}</p></div>;}
