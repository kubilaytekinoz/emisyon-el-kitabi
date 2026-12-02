// İşlem kayıtları: yalnızca yönetici ve kalite görür. Kayıtlar silinemez ve değiştirilemez.
import React,{useEffect,useMemo,useState} from 'react';
import { Activity,Download,LogIn,LogOut,Monitor,Search,ShieldAlert,Smartphone } from 'lucide-react';
import { api } from './api.js';
import { niceDateTime, roleLabel, Pill, SectionHeading, Empty } from './ui.jsx';

const base=import.meta.env.BASE_URL.replace(/\/$/,'')+'/api';
export const ACTIONS={
  'login':{label:'Giriş yaptı',cat:'session'},
  'logout':{label:'Çıkış yaptı',cat:'session'},
  'login.failed':{label:'Hatalı giriş denemesi',cat:'security'},
  'training.view':{label:'Eğitimi açtı',cat:'training'},
  'training.complete':{label:'Eğitimi tamamladı',cat:'training'},
  'exam.start':{label:'Sınava başladı',cat:'exam'},
  'exam.submit':{label:'Sınavı gönderdi',cat:'exam'},
  'training.assign':{label:'Eğitim atadı',cat:'assign'},
  'training.reassign':{label:'Tekrar eğitim atadı',cat:'assign'},
  'training.target':{label:'Birime / herkese atadı',cat:'assign'},
  'training.target.delete':{label:'Atama kuralını kaldırdı',cat:'assign'},
  'method.require':{label:'Metodu zorunlu kıldı',cat:'assign'},
  'training.create':{label:'Eğitim oluşturdu',cat:'admin'},
  'training.update':{label:'Eğitimi güncelledi',cat:'admin'},
  'exam.save':{label:'Sınavı kaydetti',cat:'admin'},
  'file.add':{label:'Dosya yükledi',cat:'admin'},
  'file.delete':{label:'Dosya sildi',cat:'admin'},
  'user.create':{label:'Kullanıcı oluşturdu',cat:'admin'},
  'user.update':{label:'Kullanıcıyı güncelledi',cat:'admin'},
  'unit.create':{label:'Birim ekledi',cat:'admin'},
  'unit.update':{label:'Birimi güncelledi',cat:'admin'},
  'unit.delete':{label:'Birimi sildi',cat:'admin'},
  'unit.members':{label:'Birim üyelerini değiştirdi',cat:'admin'},
  'method.create':{label:'Metot ekledi',cat:'admin'},
  'method.update':{label:'Metodu güncelledi',cat:'admin'},
  'report.export':{label:'Rapor indirdi',cat:'report'}
};
const CATS={session:{label:'Oturum',tone:'blue'},security:{label:'Güvenlik',tone:'red'},training:{label:'Eğitim',tone:'green'},
  exam:{label:'Sınav',tone:'amber'},assign:{label:'Atama',tone:'blue'},admin:{label:'Yönetim',tone:'neutral'},report:{label:'Rapor',tone:'neutral'}};
const info=a=>ACTIONS[a]||{label:a,cat:'admin'};
const day=v=>v?v.slice(0,10):'';
const ago=v=>{const m=Math.round((Date.now()-Date.parse(v))/60000);return m<1?'şimdi':m<60?m+' dk önce':Math.round(m/60)+' sa önce';};
const DeviceIcon=({device})=>/Telefon/.test(device||'')?<Smartphone size={14}/>:<Monitor size={14}/>;

export function AuditPage({notify,onOpenEmployee}){
  const [events,setEvents]=useState(null);
  const [online,setOnline]=useState([]);
  const today=new Date().toISOString().slice(0,10);
  const [f,setF]=useState({from:new Date(Date.now()-30*86400000).toISOString().slice(0,10),to:today,user:'',cat:'',q:''});
  const [limit,setLimit]=useState(50);
  const load=()=>{
    const qs=new URLSearchParams({from:f.from,to:f.to,user:f.user,category:f.cat,q:f.q}).toString();
    api('/audit?'+qs).then(r=>setEvents(r.events)).catch(e=>notify(e.message,true));
    api('/audit/online').then(r=>setOnline(r.online)).catch(()=>{});
  };
  useEffect(()=>{load();const t=setInterval(()=>api('/audit/online').then(r=>setOnline(r.online)).catch(()=>{}),30000);return ()=>clearInterval(t);},[]);
  const people=useMemo(()=>[...new Map((events||[]).filter(e=>e.userId).map(e=>[e.userId,e.fullName])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'tr')),[events]);
  const shown=useMemo(()=>(events||[]).filter(e=>{
    if(f.from&&day(e.at)<f.from)return false;
    if(f.to&&day(e.at)>f.to)return false;
    if(f.user&&e.userId!==f.user)return false;
    if(f.cat&&info(e.action).cat!==f.cat)return false;
    if(f.q){const hay=((e.fullName||'')+' '+info(e.action).label+' '+e.detail+' '+e.ip+' '+e.device).toLocaleLowerCase('tr-TR');
      if(!hay.includes(f.q.toLocaleLowerCase('tr-TR')))return false;}
    return true;
  }),[events,f]);
  const set=(k,v)=>{setF(x=>({...x,[k]:v}));setLimit(50);};
  const todays=(events||[]).filter(e=>day(e.at)===today);
  const failed=todays.filter(e=>e.action==='login.failed').length;
  const exportUrl=base+'/audit/export.csv?'+new URLSearchParams({from:f.from,to:f.to,user:f.user,category:f.cat,q:f.q}).toString();
  return <>
    <SectionHeading kicker="DENETİM İZİ" title="İşlem Kayıtları" description="Kim, ne zaman, hangi cihazdan ne yaptı. Kayıtlar silinemez ve değiştirilemez; süresiz saklanır."
      action={<a className="btn btn-outline" href={exportUrl}><Download size={16}/> Excel (CSV) indir</a>}/>
    <div className="audit-top">
      <section className="panel online-panel"><div className="panel-header"><div><span className="eyebrow">ŞU AN</span><h2><span className="live-dot"/> Çevrimiçi ({online.length})</h2></div></div>
        {online.length?<ul className="online-list">{online.map(o=><li key={o.userId}><button onClick={()=>onOpenEmployee(o.userId)}>
          <span className="avatar-sm">{o.fullName.split(' ').map(x=>x[0]).slice(0,2).join('')}</span>
          <span className="online-copy"><strong>{o.fullName}</strong><small><DeviceIcon device={o.device}/> {o.device} · {o.ip}</small></span>
          <span className="online-time">{ago(o.lastSeen)}<small>giriş {niceDateTime(o.since).split(' ').slice(-1)[0]}</small></span></button></li>)}</ul>
          :<p className="muted table-empty">Son 15 dakikada işlem yapan kimse yok.</p>}
      </section>
      <div className="audit-stats">
        <div className="kpi"><span className="kpi-icon blue"><LogIn size={19}/></span><div><small>Bugün giriş</small><strong>{todays.filter(e=>e.action==='login').length}</strong></div></div>
        <div className={'kpi '+(failed?'alert':'')}><span className="kpi-icon red"><ShieldAlert size={19}/></span><div><small>Bugün hatalı giriş</small><strong>{failed}</strong></div></div>
        <div className="kpi"><span className="kpi-icon green"><Activity size={19}/></span><div><small>Bugün işlem</small><strong>{todays.length}</strong></div></div>
      </div>
    </div>
    <div className="audit-filters panel">
      <div className="search-field"><Search size={17}/><input id="audit-q" placeholder="Kişi, işlem, eğitim, IP ara..." value={f.q} onChange={e=>set('q',e.target.value)}/></div>
      <label className="inline-label">Başlangıç<input id="audit-from" type="date" value={f.from} onChange={e=>set('from',e.target.value)}/></label>
      <label className="inline-label">Bitiş<input id="audit-to" type="date" value={f.to} onChange={e=>set('to',e.target.value)}/></label>
      <select id="audit-user" className="plain-select" value={f.user} onChange={e=>set('user',e.target.value)}><option value="">Tüm kişiler</option>{people.map(([id,n])=><option key={id} value={id}>{n}</option>)}</select>
      <select id="audit-cat" className="plain-select" value={f.cat} onChange={e=>set('cat',e.target.value)}><option value="">Tüm işlemler</option>{Object.entries(CATS).map(([k,c])=><option key={k} value={k}>{c.label}</option>)}</select>
    </div>
    <section className="panel">{events===null?<div className="spinner center-spinner"/>:!shown.length?<Empty icon={Search} title="Kayıt bulunamadı" detail="Filtreleri değiştirmeyi deneyin."/>:<>
      <div className="table-wrap"><table className="data-table audit-table"><thead><tr><th>Tarih / saat</th><th>Kişi</th><th>İşlem</th><th>Ayrıntı</th><th>IP</th><th>Cihaz</th></tr></thead>
        <tbody>{shown.slice(0,limit).map(e=>{const a=info(e.action);return <tr key={e.id} className={e.action==='login.failed'?'row-alert':''}>
          <td data-label="Tarih / saat" className="nowrap">{niceDateTime(e.at)}</td>
          <td data-label="Kişi">{e.fullName?<button className="link" onClick={()=>onOpenEmployee(e.userId)}>{e.fullName}</button>:<span className="muted-small">Bilinmeyen kullanıcı</span>}
            {e.role&&<small className="cell-sub">{roleLabel(e.role)}</small>}</td>
          <td data-label="İşlem"><span className="audit-action">{e.action==='login'?<LogIn size={14}/>:e.action==='logout'?<LogOut size={14}/>:null}{a.label}</span><Pill tone={CATS[a.cat].tone}>{CATS[a.cat].label}</Pill></td>
          <td data-label="Ayrıntı" className="audit-detail">{e.detail||'—'}</td>
          <td data-label="IP" className="nowrap mono">{e.ip}</td>
          <td data-label="Cihaz" className="nowrap"><span className="audit-device"><DeviceIcon device={e.device}/> {e.device}</span></td></tr>;})}</tbody></table></div>
      <div className="audit-foot"><span className="muted-small">{Math.min(limit,shown.length)} / {shown.length} kayıt gösteriliyor</span>
        {shown.length>limit&&<button className="btn btn-outline btn-small" onClick={()=>setLimit(l=>l+50)}>Daha fazla göster</button>}</div></>}
    </section>
  </>;
}
