// Birimler: personel gruplama, birime eğitim atama ve birim bazında takip.
import React,{useEffect,useMemo,useRef,useState} from 'react';
import { Building2,CheckCircle2,GraduationCap,Pencil,Plus,Search,Trash2,UserPlus,Users,X } from 'lucide-react';
import { api } from './api.js';
import { niceDate, roleLabel, Pill, SectionHeading, Empty } from './ui.jsx';

const lower=s=>(s||'').toLocaleLowerCase('tr-TR');
function Overlay({onClose,children}){
  return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>{children}</div>;
}
export function UnitChips({units,max=3}){
  if(!units?.length)return <span className="unit-chip none">Birim yok</span>;
  const shown=units.slice(0,max);
  return <span className="unit-chips">{shown.map(u=><span key={u.id||u} className="unit-chip">{u.name||u}</span>)}
    {units.length>max&&<span className="unit-chip more">+{units.length-max}</span>}</span>;
}
// Çoklu birim seçici (kullanıcı formlarında)
export function UnitPicker({units,value,onChange}){
  const toggle=id=>onChange(value.includes(id)?value.filter(x=>x!==id):[...value,id]);
  return <div className="unit-picker">{units.map(u=><button type="button" key={u.id} className={'chip '+(value.includes(u.id)?'on':'')} onClick={()=>toggle(u.id)}>
    {value.includes(u.id)&&<CheckCircle2 size={12}/>} {u.name}</button>)}
    {!units.length&&<span className="hint-text">Önce "Birimler" sayfasından birim ekleyin.</span>}</div>;
}

export function UnitsPage({notify,onOpenTraining,onOpenEmployee}){
  const [units,setUnits]=useState(null);
  const [selected,setSelected]=useState(null);
  const [detail,setDetail]=useState(null);
  const [q,setQ]=useState('');
  const [modal,setModal]=useState(null);
  // Dar ekranda birim seçilince detaya kaydır
  const detailRef=useRef(null);const scrollNext=useRef(false);
  useEffect(()=>{if(detail&&scrollNext.current){scrollNext.current=false;detailRef.current?.scrollIntoView({behavior:'smooth',block:'start'});}},[detail]);
  const load=async(keep=selected)=>{
    try{const r=await api('/units');setUnits(r.units);
      const id=keep&&r.units.some(u=>u.id===keep)?keep:r.units[0]?.id||null;setSelected(id);}
    catch(e){notify(e.message,true);}
  };
  const loadDetail=id=>id?api('/units/'+id).then(setDetail).catch(e=>notify(e.message,true)):setDetail(null);
  useEffect(()=>{load(null);},[]);
  useEffect(()=>{setDetail(null);loadDetail(selected);},[selected]);
  const refresh=async()=>{await load(selected);loadDetail(selected);};
  const filtered=useMemo(()=>(units||[]).map(u=>{
    const ql=lower(q);
    if(!ql)return {...u,hit:null};
    if(lower(u.name+' '+u.description).includes(ql))return {...u,hit:null};
    const people=u.members.filter(m=>lower(m.fullName).includes(ql));
    return people.length?{...u,hit:people.map(p=>p.fullName)}:null;
  }).filter(Boolean),[units,q]);
  const remove=async()=>{
    if(!window.confirm(detail.unit.name+' birimi silinsin mi? Üyelerin kişisel eğitim kayıtları korunur, birime bağlı atama kuralları kalkar.'))return;
    try{await api('/units/'+detail.unit.id,{method:'DELETE',body:{}});notify('Birim silindi.');setSelected(null);load(null);}catch(e){notify(e.message,true);}
  };
  const dropRule=async t=>{
    if(!window.confirm('"'+t.title+'" eğitiminin bu birime atanma kuralı kaldırılsın mı? Mevcut kişisel atamalar ve kayıtlar korunur; yeni üyelere artık otomatik atanmaz.'))return;
    try{await api('/trainings/'+t.trainingId+'/targets/'+t.targetId,{method:'DELETE',body:{}});notify('Kural kaldırıldı.');refresh();}catch(e){notify(e.message,true);}
  };
  const d=detail;
  const total=d?d.members.reduce((n,m)=>n+m.assigned,0):0,done=d?d.members.reduce((n,m)=>n+m.completed,0):0;
  return <>
    <SectionHeading kicker="ORGANİZASYON" title="Birimler" description="Personeli birimlere ayır; eğitimleri birime ata. Birime sonradan katılan personele birimin eğitimleri otomatik atanır."
      action={<button className="btn btn-primary" onClick={()=>setModal({type:'unit'})}><Plus size={17}/> Yeni birim</button>}/>
    {units===null?<div className="spinner center-spinner"/>:
    <div className="units-layout">
      <aside className="units-list panel">
        <div className="search-field compact units-search"><Search size={16}/><input placeholder="Birim veya personel ara..." value={q} onChange={e=>setQ(e.target.value)}/></div>
        {filtered.map(u=><button key={u.id} className={'unit-item '+(selected===u.id?'active':'')} onClick={()=>{scrollNext.current=window.innerWidth<900;setSelected(u.id);}}>
          <span className="unit-icon"><Building2 size={17}/></span>
          <span className="unit-copy"><strong>{u.name}</strong>
            <small>{u.hit?u.hit.join(', ')+' bu birimde':u.memberCount+' personel · '+u.trainingCount+' eğitim'}</small></span></button>)}
        {!filtered.length&&<p className="muted table-empty">Eşleşen birim yok.</p>}
      </aside>
      <section className="units-detail" ref={detailRef}>
        {!selected?<Empty icon={Building2} title="Birim seçin" detail="Soldan bir birim seçin veya yeni birim ekleyin."/>:!d?<div className="spinner center-spinner"/>:<>
          <div className="detail-hero unit-hero"><div><span className="eyebrow">BİRİM</span><h1>{d.unit.name}</h1>
            {d.unit.description&&<p>{d.unit.description}</p>}
            <div className="inline-tags"><Pill tone="blue">{d.members.length} personel</Pill><Pill tone="green">{d.trainings.length} birim eğitimi</Pill>
              <Pill tone={total&&done===total?'green':'amber'}>Tamamlanma %{total?Math.round(done/total*100):0}</Pill></div></div>
            <div className="detail-actions wrap">
              <button className="btn btn-primary" onClick={()=>setModal({type:'target'})}><GraduationCap size={16}/> Birime eğitim ata</button>
              <button className="btn btn-outline" onClick={()=>setModal({type:'members'})}><UserPlus size={16}/> Üyeleri düzenle</button>
              <button className="btn btn-outline" onClick={()=>setModal({type:'unit',unit:d.unit})}><Pencil size={16}/> Düzenle</button>
              <button className="btn btn-outline danger-text" onClick={remove}><Trash2 size={16}/> Sil</button></div></div>
          <section className="panel stack-gap"><div className="panel-header"><div><span className="eyebrow">EĞİTİMLER</span><h2>Bu birime atanan eğitimler</h2></div></div>
            {d.trainings.length?<ul className="unit-trainings">{d.trainings.map(t=>{const p=t.total?Math.round(t.completed/t.total*100):0;return <li key={t.targetId}>
              <button className="link unit-training-title" onClick={()=>onOpenTraining(t.trainingId)}>{t.title}</button>
              <small>{t.category||'Eğitim'} · {t.dueDate?'Son tarih '+niceDate(t.dueDate):'Son tarih yok'}{t.overdue>0&&<em> · {t.overdue} geciken</em>}</small>
              <div className="unit-progress"><div className="dept-track"><i style={{width:p+'%'}}/></div><b>{t.completed}/{t.total}</b></div>
              <button className="icon-button small" title="Kuralı kaldır" aria-label="Kuralı kaldır" onClick={()=>dropRule(t)}><X size={14}/></button></li>;})}</ul>
              :<p className="muted table-empty">Bu birime henüz eğitim atanmadı.</p>}
          </section>
          <section className="panel"><div className="panel-header"><div><span className="eyebrow">ÜYELER</span><h2>Birim personeli</h2></div></div>
            {d.members.length?<div className="table-wrap"><table className="data-table"><thead><tr><th>Personel</th><th>Diğer birimler</th><th>Atanan</th><th>Tamamlanan</th><th>Geciken</th></tr></thead>
              <tbody>{d.members.map(m=><tr key={m.id} className="clickable" onClick={()=>onOpenEmployee(m.id)}>
                <td data-label="Personel"><strong>{m.fullName}</strong><small className="cell-sub">{[m.employeeNo,roleLabel(m.role),!m.active&&'pasif'].filter(Boolean).join(' · ')}</small></td>
                <td data-label="Diğer birimler"><UnitChips units={m.units.filter(u=>u.id!==d.unit.id)}/></td>
                <td data-label="Atanan">{m.assigned}</td><td data-label="Tamamlanan">{m.completed}</td>
                <td data-label="Geciken">{m.overdue?<Pill tone="red">{m.overdue}</Pill>:'0'}</td></tr>)}</tbody></table></div>
              :<p className="muted table-empty">Bu birimde personel yok. "Üyeleri düzenle" ile ekleyin.</p>}
          </section></>}
      </section>
    </div>}
    {modal?.type==='unit'&&<UnitForm unit={modal.unit} notify={notify} onClose={()=>setModal(null)} onSaved={id=>{setModal(null);load(id||selected).then(()=>loadDetail(id||selected));}}/>}
    {modal?.type==='members'&&d&&<MembersModal unit={d.unit} current={d.members.map(m=>m.id)} notify={notify} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);refresh();}}/>}
    {modal?.type==='target'&&d&&<UnitTargetModal unit={d.unit} notify={notify} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);refresh();}}/>}
  </>;
}
function UnitForm({unit,notify,onClose,onSaved}){
  const [name,setName]=useState(unit?.name||'');const [description,setDescription]=useState(unit?.description||'');const [busy,setBusy]=useState(false);
  const save=async e=>{
    e.preventDefault();setBusy(true);
    try{if(unit){await api('/units/'+unit.id,{method:'PATCH',body:{name,description}});onSaved(unit.id);}
      else{const r=await api('/units',{method:'POST',body:{name,description}});onSaved(r.id);}
      notify('Birim kaydedildi.');}catch(err){notify(err.message,true);}finally{setBusy(false);}
  };
  return <Overlay onClose={onClose}><div className="modal"><div className="modal-head"><span className="modal-symbol"><Building2 size={23}/></span><button className="icon-button" onClick={onClose}><X size={20}/></button></div>
    <h2>{unit?'Birimi düzenle':'Yeni birim'}</h2>
    <form onSubmit={save}><label className="field-label">Birim adı<input id="unit-name" value={name} onChange={e=>setName(e.target.value)} required placeholder="Örn. Numune Alımı – Emisyon" autoFocus/></label>
      <label className="field-label">Açıklama <small>İsteğe bağlı</small><input id="unit-desc" value={description} onChange={e=>setDescription(e.target.value)}/></label>
      <div className="form-actions"><button type="button" className="btn btn-outline" onClick={onClose}>Vazgeç</button><button className="btn btn-primary" disabled={busy}>Kaydet</button></div></form>
  </div></Overlay>;
}
function MembersModal({unit,current,notify,onClose,onSaved}){
  const [users,setUsers]=useState(null);const [sel,setSel]=useState(new Set(current));const [q,setQ]=useState('');const [busy,setBusy]=useState(false);
  useEffect(()=>{api('/users').then(r=>setUsers(r.users.filter(u=>u.active))).catch(e=>notify(e.message,true));},[]);
  const shown=(users||[]).filter(u=>lower(u.fullName+' '+u.employeeNo+' '+u.username).includes(lower(q)));
  const toggle=id=>setSel(s=>{const n=new Set(s);n.has(id)?n.delete(id):n.add(id);return n;});
  const save=async()=>{
    setBusy(true);
    try{const r=await api('/units/'+unit.id+'/members',{method:'PUT',body:{userIds:[...sel]}});
      notify('Üyeler güncellendi.'+(r.assignmentsAdded?' Yeni üyelere '+r.assignmentsAdded+' eğitim atandı.':''));onSaved();}
    catch(e){notify(e.message,true);}finally{setBusy(false);}
  };
  return <Overlay onClose={onClose}><div className="modal modal-wide"><div className="modal-head"><span className="modal-symbol"><Users size={23}/></span><button className="icon-button" onClick={onClose}><X size={20}/></button></div>
    <h2>{unit.name} · üyeler</h2><p className="muted">Bir personel birden fazla birimde olabilir. Yeni eklenen üyelere bu birime atanmış eğitimler otomatik atanır.</p>
    <div className="search-field compact"><Search size={16}/><input placeholder="Ad, kullanıcı adı veya sicil no" value={q} onChange={e=>setQ(e.target.value)}/></div>
    <div className="assign-list short">{users===null?<div className="spinner center-spinner"/>:shown.map(u=><label key={u.id} className={'check-row '+(sel.has(u.id)?'checked':'')}>
      <input type="checkbox" checked={sel.has(u.id)} onChange={()=>toggle(u.id)}/><span className="custom-check"><CheckCircle2 size={13}/></span>
      <span className="assign-name"><strong>{u.fullName}</strong><small>{[u.employeeNo,roleLabel(u.role)].filter(Boolean).join(' · ')}</small></span>
      <UnitChips units={u.units} max={2}/></label>)}</div>
    <div className="form-actions"><span className="hint-text">{sel.size} üye</span><button className="btn btn-outline" onClick={onClose}>Vazgeç</button><button className="btn btn-primary" disabled={busy} onClick={save}>Kaydet</button></div>
  </div></Overlay>;
}
function UnitTargetModal({unit,notify,onClose,onSaved}){
  const [list,setList]=useState(null);const [pick,setPick]=useState('');const [q,setQ]=useState('');
  const [due,setDue]=useState(new Date(Date.now()+14*86400000).toISOString().slice(0,10));const [busy,setBusy]=useState(false);
  useEffect(()=>{api('/trainings').then(r=>setList(r.trainings.filter(t=>t.publishStatus!=='archived'))).catch(e=>notify(e.message,true));},[]);
  const shown=(list||[]).filter(t=>lower(t.title+' '+t.category).includes(lower(q)));
  const save=async()=>{
    setBusy(true);
    try{const r=await api('/trainings/'+pick+'/targets',{method:'POST',body:{unitIds:[unit.id],dueDate:due||null}});
      notify(unit.name+' birimine atandı'+(r.added?' · '+r.added+' personel':'')+'.');onSaved();}catch(e){notify(e.message,true);}finally{setBusy(false);}
  };
  return <Overlay onClose={onClose}><div className="modal modal-wide"><div className="modal-head"><span className="modal-symbol"><GraduationCap size={23}/></span><button className="icon-button" onClick={onClose}><X size={20}/></button></div>
    <h2>{unit.name} birimine eğitim ata</h2><p className="muted">Birimdeki herkese atanır; birime sonradan katılanlara da otomatik atanır.</p>
    <div className="search-field compact"><Search size={16}/><input placeholder="Eğitim ara..." value={q} onChange={e=>setQ(e.target.value)}/></div>
    <div className="pick-list">{list===null?<div className="spinner center-spinner"/>:shown.map(t=><label key={t.id} className={'pick-row '+(pick===t.id?'on':'')}>
      <input type="radio" name="unit-training" checked={pick===t.id} onChange={()=>setPick(t.id)}/><span><strong>{t.title}</strong><small>{t.category||'Eğitim'}{t.publishStatus==='draft'&&' · taslak (atanınca yayınlanır)'}</small></span></label>)}</div>
    <label className="field-label">Son tarih<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label>
    <div className="form-actions"><button className="btn btn-outline" onClick={onClose}>Vazgeç</button><button className="btn btn-primary" disabled={busy||!pick} onClick={save}>Birime ata</button></div>
  </div></Overlay>;
}
