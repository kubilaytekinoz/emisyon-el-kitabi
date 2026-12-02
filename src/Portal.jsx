// EgeTest Kalite ve Eğitim Portalı — ana sayfa panelleri.
import React,{useEffect,useState} from 'react';
import {
  AlertOctagon,ArrowRight,Award,BookOpen,CheckCircle2,ChevronRight,Clock3,Download,
  GraduationCap,ListChecks,Plus,RotateCcw,ShieldCheck,Sparkles,TrendingUp,UserCheck,Users
} from 'lucide-react';
import { api } from './api.js';
import { niceDate, Pill } from './ui.jsx';
import { RetrainModal } from './Training.jsx';
import './portal.css';

const base=import.meta.env.BASE_URL.replace(/\/$/,'')+'/api';
const greet=()=>{const h=new Date().getHours();return h<6?'İyi geceler':h<12?'Günaydın':h<18?'İyi günler':'İyi akşamlar';};
const firstName=name=>(name||'').split(' ')[0];
const initials=name=>(name||'?').split(' ').filter(Boolean).slice(0,2).map(x=>x[0]).join('').toLocaleUpperCase('tr-TR');
const daysTo=date=>date?Math.round((new Date(date+'T23:59:59')-Date.now())/86400000):null;
const ago=value=>{
  if(!value)return '';
  const m=Math.round((Date.now()-new Date(value))/60000);
  if(m<1)return 'şimdi';if(m<60)return m+' dk önce';
  const h=Math.round(m/60);if(h<24)return h+' sa önce';
  const d=Math.round(h/24);return d<30?d+' gün önce':niceDate(value);
};
function DueChip({date,overdue}){
  const d=daysTo(date);
  if(d===null)return <span className="due-chip muted-chip">Son tarih yok</span>;
  if(overdue||d<0)return <span className="due-chip late">{Math.abs(d)} gün gecikti</span>;
  if(d===0)return <span className="due-chip soon">Bugün son gün</span>;
  return <span className={'due-chip '+(d<=3?'soon':'')}>{d} gün kaldı</span>;
}
// Tamamlanma halkası
function Ring({value,size=132,stroke=12,label,sub}){
  const r=(size-stroke)/2,c=2*Math.PI*r,v=Math.max(0,Math.min(100,value||0));
  return <div className="ring" style={{width:size,height:size}}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size/2} cy={size/2} r={r} className="ring-track" strokeWidth={stroke} fill="none"/>
      <circle cx={size/2} cy={size/2} r={r} className="ring-value" strokeWidth={stroke} fill="none" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c*(1-v/100)} transform={`rotate(-90 ${size/2} ${size/2})`}/>
    </svg>
    <div className="ring-text"><strong>{label??'%'+v}</strong>{sub&&<small>{sub}</small>}</div>
  </div>;
}
const STATUS_TEXT={not_started:'Başlamadı',in_progress:'Devam ediyor',exam_pending:'Sınav bekliyor',completed:'Tamamlandı'};

// ---------------- Kalite paneli ----------------
export function QualityDashboard({user,notify,onOpenEmployee,onOpenTraining,onGo,onNewTraining}){
  const [data,setData]=useState(null);
  const [retrain,setRetrain]=useState(null);
  const load=()=>api('/dashboard').then(setData).catch(e=>notify(e.message,true));
  useEffect(()=>{load();},[]);
  if(!data)return <div className="spinner center-spinner"/>;
  const q=data.quality,k=q.kpi;
  const rate=k.assignments?Math.round(k.completed/k.assignments*100):0;
  const kindInfo={overdue:{label:'Gecikti',tone:'red',icon:Clock3},failed:{label:'Sınavda kaldı',tone:'red',icon:AlertOctagon},exam_pending:{label:'Sınav bekliyor',tone:'blue',icon:ListChecks}};
  const today=new Date().toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric',weekday:'long'});
  return <div className="portal">
    <section className="portal-hero quality">
      <div className="hero-copy">
        <span className="hero-date">{today}</span>
        <h1>{greet()}, {firstName(user.fullName)}</h1>
        <p>{k.assignments} aktif atamanın <b>{k.completed}</b> tanesi tamamlandı. {k.overdue>0?<><b>{k.overdue}</b> atama gecikmede</>:'Geciken atama yok'}{q.attentionTotal>0&&<>, <b>{q.attentionTotal}</b> kayıt ilgini bekliyor</>}.</p>
        <div className="hero-actions">
          <button className="btn btn-light" onClick={onNewTraining}><Plus size={16}/> Yeni eğitim</button>
          <button className="btn btn-ghost" onClick={()=>onGo('methods')}><ShieldCheck size={16}/> Metodu zorunlu kıl</button>
          <button className="btn btn-ghost" onClick={()=>onGo('reports')}><Users size={16}/> Personel kartları</button>
        </div>
      </div>
      <div className="hero-ring"><Ring value={rate} size={150} stroke={13} sub="tamamlanma"/></div>
    </section>

    <div className="kpi-row">
      <div className="kpi"><span className="kpi-icon green"><CheckCircle2 size={19}/></span><div><small>Tamamlanan atama</small><strong>{k.completed}<em>/ {k.assignments}</em></strong></div></div>
      <div className={'kpi '+(k.overdue?'alert':'')}><span className="kpi-icon red"><Clock3 size={19}/></span><div><small>Geciken</small><strong>{k.overdue}</strong></div></div>
      <div className="kpi"><span className="kpi-icon blue"><Award size={19}/></span><div><small>Sınav başarı oranı</small><strong>{k.passRate===null?'—':'%'+k.passRate}</strong></div></div>
      <div className="kpi"><span className="kpi-icon amber"><RotateCcw size={19}/></span><div><small>Tekrar eğitimde</small><strong>{k.retraining}</strong></div></div>
    </div>

    <div className="portal-grid">
      <section className="panel portal-panel">
        <div className="panel-header"><div><span className="eyebrow">AKSİYON</span><h2>Dikkat gerektirenler</h2></div>
          {q.attentionTotal>q.attention.length&&<span className="muted-small">{q.attention.length} / {q.attentionTotal}</span>}</div>
        {q.attention.length?<ul className="attention-list">{q.attention.map((a,i)=>{const info=kindInfo[a.kind];const I=info.icon;return <li key={i}>
          <span className="avatar-sm">{initials(a.fullName)}</span>
          <button className="attention-main" onClick={()=>onOpenEmployee(a.userId)}>
            <strong>{a.fullName}<span>{a.department}</span></strong>
            <small>{a.title}</small></button>
          <Pill tone={info.tone}><I size={11}/>&nbsp;{info.label}{a.kind==='failed'&&a.score!==null&&' · '+a.score}{a.kind==='overdue'&&a.dueDate&&' · '+Math.abs(daysTo(a.dueDate))+' gün'}</Pill>
          {a.kind!=='exam_pending'&&<button className="mini-button" onClick={()=>setRetrain({training:{id:a.trainingId,title:a.title},users:[{id:a.userId,fullName:a.fullName}]})}><RotateCcw size={12}/> Tekrar ata</button>}
        </li>;})}</ul>:<div className="all-clear"><Sparkles size={26}/><strong>Her şey yolunda</strong><p>Geciken, başarısız veya bekleyen kayıt yok.</p></div>}
      </section>

      <div className="portal-side">
        <section className="panel portal-panel">
          <div className="panel-header"><div><span className="eyebrow">BİRİMLER</span><h2>Birim bazında tamamlanma</h2></div>
            <button className="text-button" onClick={()=>onGo('units')}>Birimler <ArrowRight size={14}/></button></div>
          <div className="dept-bars">{q.units.map(d=>{const p=d.total?Math.round(d.completed/d.total*100):0;return <div key={d.name} className="dept-row">
            <div className="dept-top"><strong>{d.name}</strong><span>{d.completed}/{d.total}{d.overdue>0&&<em> · {d.overdue} geciken</em>}</span></div>
            <div className="dept-track"><i style={{width:p+'%'}}/></div><b>%{p}</b></div>;})}
            {!q.units.length&&<p className="muted-small">Henüz atama yok.</p>}</div>
        </section>
        <section className="panel portal-panel quick">
          <div className="panel-header"><div><span className="eyebrow">KISAYOLLAR</span><h2>Hızlı işlemler</h2></div></div>
          <div className="quick-grid">
            <button onClick={onNewTraining}><GraduationCap size={18}/><span>Eğitim oluştur</span></button>
            <button onClick={()=>onGo('units')}><Users size={18}/><span>Birime eğitim ata</span></button>
            <button onClick={()=>onGo('methods')}><BookOpen size={18}/><span>Metot ekle / düzenle</span></button>
            <a href={base+'/reports/export.csv'}><Download size={18}/><span>Excel raporu</span></a>
          </div>
          <p className="quick-note">{k.published} yayında eğitim{k.drafts>0&&' · '+k.drafts+' taslak'}</p>
        </section>
      </div>
    </div>

    <section className="panel portal-panel">
      <div className="panel-header"><div><span className="eyebrow">AKIŞ</span><h2>Son hareketler</h2></div></div>
      <ul className="timeline">{q.activity.map((a,i)=><li key={i} className={'tl-'+a.kind}>
        <span className="tl-dot">{a.kind==='exam'?<Award size={13}/>:a.kind==='complete'?<CheckCircle2 size={13}/>:a.kind==='reassign'?<RotateCcw size={13}/>:<UserCheck size={13}/>}</span>
        <div><p><b>{a.who}</b> {a.kind==='exam'?<>sınava girdi: <button className="link" onClick={()=>onOpenTraining(a.trainingId)}>{a.title}</button> <Pill tone={a.passed?'green':'red'}>{a.score} · {a.passed?'Geçti':'Kaldı'}</Pill></>
          :a.kind==='complete'?<>eğitimi tamamladı: <button className="link" onClick={()=>onOpenTraining(a.trainingId)}>{a.title}</button></>
          :a.kind==='reassign'?<>için tekrar eğitim atandı: <button className="link" onClick={()=>onOpenTraining(a.trainingId)}>{a.title}</button>{a.reason&&<em> — {a.reason}</em>}</>
          :<>için eğitim atandı: <button className="link" onClick={()=>onOpenTraining(a.trainingId)}>{a.title}</button></>}</p>
          <small>{ago(a.at)}</small></div></li>)}</ul>
    </section>
    {retrain&&<RetrainModal training={retrain.training} users={retrain.users} notify={notify} onClose={()=>setRetrain(null)} onDone={()=>{setRetrain(null);load();}}/>}
  </div>;
}

// ---------------- Çalışan ana sayfası ----------------
export function EmployeeHome({user,notify,onOpenTraining,onGo}){
  const [data,setData]=useState(null);
  useEffect(()=>{api('/dashboard').then(setData).catch(e=>notify(e.message,true));},[]);
  if(!data)return <div className="spinner center-spinner"/>;
  const m=data.me;
  const rate=m.total?Math.round(m.completed/m.total*100):100;
  const retrains=m.upcoming.filter(u=>u.cycle>1);
  const left=m.total-m.completed;
  return <div className="portal">
    <section className="portal-hero">
      <div className="hero-copy">
        <span className="hero-date">{user.units?.length?user.units.map(u=>u.name).join(' · '):'EgeTest Kalite ve Eğitim Portalı'}</span>
        <h1>{greet()}, {firstName(user.fullName)}</h1>
        <p>{m.total?<>Sana atanan <b>{m.total}</b> eğitimden <b>{m.completed}</b> tanesini tamamladın.{left>0?<> Sırada <b>{left}</b> eğitim var{m.overdue>0&&<>, <b>{m.overdue}</b> tanesinin süresi geçti</>}.</>:' Tebrikler, hepsi tamam!'}</>:'Şu anda sana atanmış bir eğitim yok.'}
          {m.openAll>0&&<> Ayrıca herkese açık <b>{m.openAll}</b> eğitim var.</>}</p>
        <div className="hero-actions"><button className="btn btn-light" onClick={()=>onGo('trainings')}><GraduationCap size={16}/> Eğitimlerime git</button>
          <button className="btn btn-ghost" onClick={()=>onGo('methods')}><BookOpen size={16}/> Metot kütüphanesi</button></div>
      </div>
      <div className="hero-ring"><Ring value={rate} size={150} stroke={13} label={m.completed+'/'+m.total} sub="tamamlandı"/></div>
    </section>

    {retrains.length>0&&<section className="retrain-callout"><RotateCcw size={22}/><div><strong>Kalite biriminden tekrar eğitim</strong>
      {retrains.map(r=><p key={r.trainingId}><button className="link" onClick={()=>onOpenTraining(r.trainingId)}>{r.title}</button>{r.assignReason&&' — '+r.assignReason}</p>)}</div></section>}

    <div className="portal-grid">
      <section className="panel portal-panel">
        <div className="panel-header"><div><span className="eyebrow">SIRADAKİLER</span><h2>Tamamlaman gereken eğitimler</h2></div>
          <button className="text-button" onClick={()=>onGo('trainings')}>Tümü <ArrowRight size={14}/></button></div>
        {m.upcoming.length?<ul className="todo-list">{m.upcoming.map(u=><li key={u.trainingId}><button onClick={()=>onOpenTraining(u.trainingId)}>
          <span className={'todo-icon '+(u.methodId?'method':'')}>{u.methodId?<BookOpen size={18}/>:<GraduationCap size={18}/>}</span>
          <span className="todo-copy"><strong>{u.title}</strong><small>{u.category||'Eğitim'} · {STATUS_TEXT[u.status]}{u.cycle>1&&' · tekrar'}</small></span>
          <DueChip date={u.dueDate} overdue={u.overdue}/><ChevronRight size={17}/></button></li>)}</ul>
          :<div className="all-clear"><Sparkles size={26}/><strong>Bekleyen eğitimin yok</strong><p>Yeni bir atama olduğunda burada görünecek.</p></div>}
      </section>
      <section className="panel portal-panel">
        <div className="panel-header"><div><span className="eyebrow">SONUÇLAR</span><h2>Son sınavlarım</h2></div></div>
        {m.results.length?<ul className="result-list">{m.results.map((r,i)=><li key={i}>
          <span className={'score-badge '+(r.passed?'ok':'bad')}>{r.score}</span>
          <span><strong>{r.title}</strong><small>{niceDate(r.submittedAt)} · {r.passed?'Geçti':'Kaldı'}</small></span></li>)}</ul>
          :<div className="all-clear small"><TrendingUp size={24}/><p>Henüz sınava girmedin.</p></div>}
      </section>
    </div>
  </div>;
}

