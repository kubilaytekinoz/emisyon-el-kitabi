import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {
  ArrowDown,ArrowLeft,ArrowRight,ArrowUp,Award,BarChart3,BookOpen,CheckCircle2,ChevronLeft,ChevronRight,RotateCcw,ShieldCheck,
  Building2,CircleX,Clock3,Download,ExternalLink,FileText,GraduationCap,ListChecks,Pencil,Plus,Presentation,
  Save,Search,Timer,Trash2,TriangleAlert,Upload,UserCheck,Users,Video,X
} from 'lucide-react';
import { api } from './api.js';
import { niceDate, niceDateTime, roleLabel, Pill, SectionHeading, Empty } from './ui.jsx';
import './training.css';
import { UnitChips } from './Units.jsx';
const PdfViewer=React.lazy(()=>import('./PdfViewer.jsx'));
const Pdf=props=><React.Suspense fallback={<div className="spinner center-spinner"/>}><PdfViewer {...props}/></React.Suspense>;

const base=import.meta.env.BASE_URL.replace(/\/$/,'')+'/api';
const fileUrl=f=>/^(data|blob):/.test(f.url)?f.url:base+f.url;
const canManage=user=>user?.role==='admin'||user?.role==='quality';
const STATUS={
  not_started:{label:'Başlamadı',tone:'neutral'},
  in_progress:{label:'Devam ediyor',tone:'amber'},
  exam_pending:{label:'Sınav bekliyor',tone:'blue'},
  completed:{label:'Tamamlandı',tone:'green'}
};
const PUBLISH={draft:{label:'Taslak',tone:'amber'},published:{label:'Yayında',tone:'green'},archived:{label:'Arşiv',tone:'neutral'}};
const KIND_ICON={video:Video,pdf:Presentation,image:Presentation,audio:Video,office:FileText,download:Download};
const KIND_LABEL={video:'Video',pdf:'Slayt / PDF',image:'Görsel slayt',audio:'Ses',office:'Word / Office',download:'Dosya'};
export const duration=seconds=>{
  const m=Math.round((seconds||0)/60);
  if(!seconds)return '—';
  if(m<1)return '<1 dk';
  return m>=60?Math.floor(m/60)+' sa '+(m%60)+' dk':m+' dk';
};
const fileSize=bytes=>bytes>1048576?(bytes/1048576).toFixed(1)+' MB':Math.max(1,Math.round(bytes/1024))+' KB';
function StatusPill({status,overdue,percent}){
  const label=status==='in_progress'&&percent!=null?'%'+percent+' okundu':STATUS[status]?.label;
  return <span className="pill-row"><Pill tone={STATUS[status]?.tone}>{label}</Pill>{overdue&&<Pill tone="red">Gecikti</Pill>}</span>;
}
// Bir bölümün ekranda ne kadarının okunduğunu (aşağı kaydırma oranı) bildirir.
function Track({id,onRatio,children,className='panel padded'}){
  const ref=useRef(null);
  useEffect(()=>{
    const measure=()=>{const el=ref.current;if(!el)return;const r=el.getBoundingClientRect();
      const ratio=r.height?Math.max(0,Math.min(1,(window.innerHeight-r.top)/r.height)):0;onRatio(id,ratio);};
    measure();window.addEventListener('scroll',measure,{passive:true});window.addEventListener('resize',measure);
    const inner=ref.current?.querySelectorAll('.doc-page,.pdf-viewer')||[];
    const innerMeasure=e=>{const el=e.currentTarget;onRatio(id,el.scrollHeight>el.clientHeight?(el.scrollTop+el.clientHeight)/el.scrollHeight:1);};
    inner.forEach(el=>el.addEventListener('scroll',innerMeasure,{passive:true}));
    return ()=>{window.removeEventListener('scroll',measure);window.removeEventListener('resize',measure);inner.forEach(el=>el.removeEventListener('scroll',innerMeasure));};
  },[id]);
  return <section ref={ref} className={className}>{children}</section>;
}
function Overlay({onClose,children}){
  return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>{children}</div>;
}
// Basit ve güvenli metin biçimlendirme: "# başlık", "- madde", boş satır = paragraf.
function RichText({text}){
  const blocks=[];let list=null;
  text.split('\n').forEach((line,i)=>{
    const t=line.trim();
    if(/^[-*•]\s+/.test(t)){
      if(!list){list=[];blocks.push(<ul key={'u'+i}>{list}</ul>);}
      list.push(<li key={i}>{t.replace(/^[-*•]\s+/,'')}</li>);return;
    }
    list=null;
    if(!t)return;
    if(/^#{1,3}\s/.test(t))blocks.push(<h3 key={i}>{t.replace(/^#+\s/,'')}</h3>);
    else blocks.push(<p key={i}>{line}</p>);
  });
  return <div className="rich-text">{blocks}</div>;
}

// Word belgesinden üretilen HTML yalnızca izin verilen etiketlerle çizilir (innerHTML kullanılmaz).
const DOC_TAGS=new Set(['p','h1','h2','h3','h4','h5','h6','strong','b','em','i','u','s','sub','sup','ul','ol','li','table','thead','tbody','tr','td','th','br','a','img','blockquote']);
function docNode(node,key){
  if(node.nodeType===3)return node.textContent;
  if(node.nodeType!==1)return null;
  const tag=node.tagName.toLowerCase();
  const children=[...node.childNodes].map((c,i)=>docNode(c,i));
  if(!DOC_TAGS.has(tag))return <React.Fragment key={key}>{children}</React.Fragment>;
  const props={key};
  if(tag==='a'){const href=node.getAttribute('href')||'';if(!/^(https?:|mailto:)/i.test(href))return <React.Fragment key={key}>{children}</React.Fragment>;
    Object.assign(props,{href,target:'_blank',rel:'noreferrer noopener'});}
  if(tag==='img'){const src=node.getAttribute('src')||'';if(!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(src))return null;
    return <img key={key} src={src} alt={node.getAttribute('alt')||''}/>;}
  if(tag==='br')return <br key={key}/>;
  if(tag==='td'||tag==='th'){const c=+node.getAttribute('colspan'),r=+node.getAttribute('rowspan');if(c>1)props.colSpan=c;if(r>1)props.rowSpan=r;}
  return React.createElement(tag,props,children.length?children:undefined);
}
function DocHtml({url}){
  const [content,setContent]=useState(null);
  useEffect(()=>{
    fetch(url,{credentials:'same-origin'}).then(r=>r.ok?r.text():Promise.reject()).then(html=>{
      const doc=new DOMParser().parseFromString(html,'text/html');
      setContent([...doc.body.childNodes].map((n,i)=>docNode(n,i)));
    }).catch(()=>setContent(false));
  },[url]);
  if(content===null)return <div className="spinner center-spinner"/>;
  if(content===false)return <p className="muted table-empty">Belge yüklenemedi.</p>;
  return <div className="doc-page">{content}</div>;
}
function OfficeViewer({file,trainingId,manager,notify,onChanged}){
  const [busy,setBusy]=useState(false);
  const previewUrl=base+'/files/'+file.id+'/preview';
  const retry=async()=>{
    setBusy(true);
    try{await api('/trainings/'+trainingId+'/files/'+file.id+'/preview',{method:'POST',body:{}});notify('Önizleme oluşturuldu.');onChanged();}
    catch(e){notify(e.message,true);}finally{setBusy(false);}
  };
  return <section className="panel media-panel"><div className="media-title"><FileText size={17}/> {file.name}
    <a className="text-button" href={fileUrl(file)}>İndir <Download size={13}/></a>
    {file.preview==='pdf'&&<a className="text-button" href={previewUrl} target="_blank" rel="noreferrer">Tam ekran <ExternalLink size={13}/></a>}</div>
    {file.preview==='pdf'?<Pdf url={previewUrl} title={file.name}/>:
     file.preview==='html'?<DocHtml url={previewUrl}/>:
     <div className="no-preview"><FileText size={28}/><p>Bu belge için sayfa içi görünüm oluşturulamadı. İndirip açabilirsiniz.</p>
       {manager&&<button className="btn btn-outline btn-small" disabled={busy} onClick={retry}>{busy?'Dönüştürülüyor...':'Önizlemeyi yeniden dene'}</button>}</div>}
  </section>;
}

// ---------------- Eğitim listesi ----------------
export function TrainingsPage({user,notify,initialFilter,initialSelected,initialCreate}){
  const manager=canManage(user);
  const [trainings,setTrainings]=useState(null);
  const [search,setSearch]=useState('');
  const [filter,setFilter]=useState(initialFilter||'all');
  const [selected,setSelected]=useState(initialSelected||null);
  const [creating,setCreating]=useState(!!initialCreate);
  const load=useCallback(()=>api('/trainings').then(r=>setTrainings(r.trainings)).catch(e=>notify(e.message,true)),[]);
  useEffect(()=>{load();},[load]);
  const filters=manager
    ?[['all','Tümü'],['published','Yayında'],['draft','Taslak'],['archived','Arşiv']]
    :[['all','Tümü'],['todo','Bekleyen'],['overdue','Geciken'],['completed','Tamamlanan']];
  const list=useMemo(()=>{
    const q=search.toLocaleLowerCase('tr-TR');
    return (trainings||[]).filter(t=>{
      if(q&&!(t.title+' '+t.description+' '+t.category).toLocaleLowerCase('tr-TR').includes(q))return false;
      if(filter==='all')return manager?t.publishStatus!=='archived':true;
      if(manager)return t.publishStatus===filter;
      if(filter==='todo')return t.status!=='completed';
      if(filter==='overdue')return t.overdue;
      return t.status==='completed';
    });
  },[trainings,search,filter,manager]);
  if(selected)return <TrainingView id={selected} user={user} notify={notify} onBack={()=>{setSelected(null);load();}}/>;
  return <>
    <SectionHeading kicker={manager?'EĞİTİM YÖNETİMİ':'KİŞİSEL GELİŞİM'} title={manager?'Eğitimler':'Eğitimlerim'}
      description={manager?'Eğitim içeriklerini (metin, video, slayt) hazırla, personele ata ve sınav ekle.':'Sana atanan eğitimleri tamamla, eğitim sonu sınavlarına gir.'}
      action={manager&&<button className="btn btn-primary" onClick={()=>setCreating(true)}><Plus size={17}/> Yeni eğitim</button>}/>
    <div className="filter-bar training-filter">
      <div className="search-field"><Search size={18}/><input placeholder="Eğitim adı, konu veya kategori ara..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
      <div className="segmented">{filters.map(([id,label])=><button key={id} className={filter===id?'active':''} onClick={()=>setFilter(id)}>{label}</button>)}</div>
    </div>
    {trainings===null?<div className="spinner center-spinner"/>:list.length?<div className="methods-grid">{list.map(t=>
      <button key={t.id} className="method-card training-card" onClick={()=>setSelected(t.id)}>
        <div className="method-card-top"><span className="method-icon"><GraduationCap size={22}/></span>
          {manager?<Pill tone={PUBLISH[t.publishStatus].tone}>{PUBLISH[t.publishStatus].label}</Pill>:<StatusPill status={t.status} overdue={t.overdue}/>}</div>
        <span className="method-code">{t.category||'Genel'}{t.dueDate&&' · Son tarih '+niceDate(t.dueDate)}</span>
        <h3>{t.title}</h3>
        <p>{t.description||'Açıklama yok.'}</p>
        {!manager&&t.cycle>1&&t.status!=='completed'&&<div className="retrain-strip"><RotateCcw size={13}/> Tekrar atandı{t.assignReason&&': '+t.assignReason}</div>}
        <div className="kind-tags">{t.methodId&&<span className="kind-method"><BookOpen size={12}/> Metot {t.methodId}</span>}{t.hasText&&<span><FileText size={12}/> Metin</span>}
          {t.kinds.map(k=>{const I=KIND_ICON[k]||FileText;return <span key={k}><I size={12}/> {KIND_LABEL[k]}</span>;})}
          {t.hasExam&&<span><ListChecks size={12}/> Sınav</span>}</div>
        <div className="method-footer">{manager
          ?<span><Users size={15}/> {t.audience==='all'?'Herkese açık':t.assignedCount+' atama'} · {t.completedCount} tamamlayan</span>
          :<span>{t.hasExam?(t.examPassed?<><Award size={15}/> Sınav: {t.bestScore} puan</>:t.bestScore!==null?<><CircleX size={15}/> En iyi: {t.bestScore}</>:<><ListChecks size={15}/> Sınav var</>):(t.completedAt?<><CheckCircle2 size={15}/> {niceDate(t.completedAt)}</>:'Sınav yok')}</span>}
          <ArrowRight size={18}/></div>
      </button>)}</div>:
      <Empty icon={GraduationCap} title={search?'Eğitim bulunamadı':'Henüz eğitim yok'} detail={manager?'Yeni eğitim oluşturarak başlayın.':'Sana atanmış bir eğitim olduğunda burada görünecek.'}/>}
    {creating&&<TrainingEditor onClose={()=>setCreating(false)} notify={notify} onSaved={id=>{setCreating(false);setSelected(id);}}/>}
  </>;
}

// ---------------- Eğitim detayı ve içerik görüntüleyici ----------------
function TrainingView({id,user,notify,onBack}){
  const manager=canManage(user);
  const [t,setT]=useState(null);
  const [tab,setTab]=useState('content');
  const [modal,setModal]=useState(null);
  const [attemptId,setAttemptId]=useState(null);
  const [videoOk,setVideoOk]=useState({});
  const load=useCallback(()=>api('/trainings/'+id).then(r=>setT(r.training)).catch(e=>{notify(e.message,true);onBack();}),[id]);
  useEffect(()=>{load();},[load]);
  // Görüntüleme kaydı ve 30 sn'de bir süre bildirimi (sekme görünürken).
  // Kalite/yönetici önizlemesi, kendisine atanmadıkça personel kaydı oluşturmaz.
  const position=useRef(0);
  const track=!!t&&(!manager||t.assigned);
  // Okuma yüzdesi: her içerik parçasının (metin, video, slayt, belge) okunan oranının ortalaması
  const fractions=useRef({});const sentPct=useRef(0);const pctRef=useRef(0);
  const [pct,setPct]=useState(0);
  const parts=t?[...(t.body.trim()?['text']:[]),...(t.method?['method']:[]),...t.files.filter(f=>['video','pdf','office','audio'].includes(f.kind)).map(f=>f.id),
    ...(t.files.some(f=>f.kind==='image')?['slides']:[])]:[];
  const onRatio=useCallback((key,v)=>{
    if(!(v>(fractions.current[key]||0)))return;
    fractions.current[key]=v;
  },[]);
  useEffect(()=>{if(t)setPct(p=>Math.max(p,t.progress?.completedAt?100:(t.progress?.percent||0)));},[t]);
  useEffect(()=>{
    if(!t||!parts.length)return;
    const calc=setInterval(()=>{
      const v=Math.round(parts.reduce((n,k)=>n+(fractions.current[k]||0),0)/parts.length*100);
      setPct(p=>{const next=Math.max(p,v);pctRef.current=next;return next;});
      if(track&&pctRef.current>=sentPct.current+5){sentPct.current=pctRef.current;
        api('/trainings/'+id+'/progress',{method:'POST',body:{seconds:0,percent:pctRef.current}}).catch(()=>{});}
    },1500);
    return ()=>clearInterval(calc);
  },[t?.id,parts.join(','),track]);
  useEffect(()=>{
    if(!track)return;
    api('/trainings/'+id+'/progress',{method:'POST',body:{open:true}}).catch(()=>{});
    let last=Date.now();
    const tick=()=>{
      const now=Date.now();const seconds=Math.round((now-last)/1000);last=now;
      if(document.visibilityState!=='visible'||seconds<1)return;
      api('/trainings/'+id+'/progress',{method:'POST',body:{seconds:Math.min(seconds,120),position:position.current,percent:pctRef.current}}).catch(()=>{});
    };
    const timer=setInterval(tick,30000);
    const vis=()=>{if(document.visibilityState==='visible')last=Date.now();else tick();};
    document.addEventListener('visibilitychange',vis);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',vis);tick();};
  },[id,track]);
  if(attemptId)return <ExamRunner attemptId={attemptId} notify={notify} onExit={()=>{setAttemptId(null);load();}}/>;
  if(!t)return <div className="spinner center-spinner"/>;
  const videos=t.files.filter(f=>f.kind==='video');
  const images=t.files.filter(f=>f.kind==='image');
  const completed=!!t.progress?.completedAt;
  const videosWatched=videos.every(v=>videoOk[v.id]);
  const complete=async()=>{
    try{await api('/trainings/'+id+'/progress',{method:'POST',body:{complete:true,seconds:0,percent:100}});
      notify('Eğitim tamamlandı olarak kaydedildi.');load();}catch(e){notify(e.message,true);}
  };
  const startExam=async()=>{
    try{const r=await api('/exams/'+t.exam.id+'/attempts',{method:'POST',body:{}});setAttemptId(r.attempt.id);}
    catch(e){notify(e.message,true);}
  };
  const exam=t.exam;
  const passed=t.attempts.some(a=>a.passed);
  const submitted=t.attempts.filter(a=>a.submittedAt);
  const openAttempt=t.attempts.find(a=>!a.submittedAt);
  const attemptsLeft=exam&&exam.maxAttempts?Math.max(0,exam.maxAttempts-submitted.length):null;
  const examBlocked=!exam?.active?'Sınav kapalı.':passed?null:(exam.requireCompletion&&!completed&&!manager)?'Önce eğitimi tamamlayın.':attemptsLeft===0?'Deneme hakkınız doldu.':null;
  const setStatus=async status=>{
    try{await api('/trainings/'+id,{method:'PUT',body:{...t,status}});notify('Durum güncellendi.');load();}
    catch(e){notify(e.message,true);}
  };
  return <div className="detail-page">
    <button className="back-link" onClick={onBack}><ArrowLeft size={16}/> Eğitimlere dön</button>
    <div className="detail-hero"><div>
      <span className="eyebrow">{(t.category||'EĞİTİM').toLocaleUpperCase('tr-TR')}{t.dueDate&&' · SON TARİH '+niceDate(t.dueDate)}</span>
      <h1>{t.title}</h1>{t.description&&<p>{t.description}</p>}
      <div className="inline-tags">{manager&&<Pill tone={PUBLISH[t.status].tone}>{PUBLISH[t.status].label}</Pill>}
        {manager&&<Pill tone="blue">{(t.assignments?.length||0)+' kişiye atandı'}</Pill>}
        {manager&&t.audience==='all'&&<Pill>Herkes görebilir</Pill>}
        {manager&&(t.targets||[]).map(g=><Pill key={g.id} tone="green">{g.allUsers?'Herkes':g.unitName}</Pill>)}
        <Pill tone={completed?'green':'amber'}>{completed?'Tamamladın · '+niceDate(t.progress.completedAt):'Tamamlanmadı'}</Pill>
        {exam&&<Pill tone={passed?'green':'neutral'}>{passed?'Sınav geçildi':'Sınav: geçme notu '+exam.passScore}</Pill>}</div></div>
      {manager&&<div className="detail-actions wrap">
        <button className="btn btn-outline" onClick={()=>setModal('edit')}><Pencil size={16}/> Düzenle</button>
        <button className="btn btn-outline" onClick={()=>setModal('exam')}><ListChecks size={16}/> {exam?'Sınavı düzenle':'Sınav ekle'}</button>
        <button className="btn btn-outline" onClick={()=>setModal('assign')}><UserCheck size={16}/> Birime / personele ata</button>
        {t.status!=='published'?<button className="btn btn-primary" onClick={()=>setStatus('published')}>Yayınla</button>
          :<button className="btn btn-outline" onClick={()=>window.confirm('Eğitim arşivlensin mi? Personel artık göremez, kayıtlar korunur.')&&setStatus('archived')}>Arşivle</button>}
      </div>}
    </div>
    {manager&&<div className="tabs"><button className={tab==='content'?'active':''} onClick={()=>setTab('content')}>İçerik</button>
      <button className={tab==='report'?'active':''} onClick={()=>setTab('report')}>Katılım durumu</button></div>}
    {tab==='report'?<TrainingReport id={id} notify={notify}/>:
    <div className="detail-layout"><div className="detail-main stack">
      {!t.body.trim()&&!t.files.length&&<Empty icon={FileText} title="İçerik eklenmemiş" detail={manager?'Düzenle butonundan metin veya dosya ekleyin.':'Kalite birimi içerik eklediğinde burada görünecek.'}/>}
      {t.cycle>1&&t.reassignedAt&&!completed&&<div className="retrain-banner"><RotateCcw size={20}/><div><strong>Bu eğitim kalite birimi tarafından tekrar atandı</strong>
        <p>{niceDate(t.reassignedAt)}{t.assignReason&&' · Gerekçe: '+t.assignReason}. Eğitimi baştan tamamlayıp sınava yeniden girmeniz gerekiyor; önceki sonucunuz kayıtlarda saklanır.</p></div></div>}
      {t.body.trim()&&<Track id="text" onRatio={onRatio}><RichText text={t.body}/></Track>}
      {t.method&&<Track id="method" onRatio={onRatio} className="method-track"><MethodContent method={t.method}/></Track>}
      {videos.map(v=><section className="panel media-panel" key={v.id}><div className="media-title"><Video size={17}/> {v.name}{videoOk[v.id]&&<Pill tone="green">İzlendi</Pill>}</div>
        <VideoPlayer file={v} onRatio={r=>onRatio(v.id,r)} onProgress={p=>{position.current=Math.max(position.current,p);}} onWatched={()=>setVideoOk(s=>({...s,[v.id]:true}))}/></section>)}
      {images.length>0&&<section className="panel media-panel"><div className="media-title"><Presentation size={17}/> Slaytlar</div><SlideViewer files={images} onRatio={r=>onRatio('slides',r)}/></section>}
      {t.files.filter(f=>f.kind==='pdf').map(f=><section className="panel media-panel" key={f.id}>
        <div className="media-title"><Presentation size={17}/> {f.name}<a className="text-button" href={fileUrl(f)} target="_blank" rel="noreferrer">Tam ekran <ExternalLink size={13}/></a></div>
        <Pdf url={fileUrl(f)} title={f.name}/></section>)}
      {t.files.filter(f=>f.kind==='office').map(f=><Track key={f.id} id={f.id} onRatio={onRatio} className="method-track"><OfficeViewer file={f} trainingId={t.id} manager={manager} notify={notify} onChanged={load}/></Track>)}
      {t.files.filter(f=>f.kind==='audio').map(f=><section className="panel media-panel" key={f.id}><div className="media-title">{f.name}</div><audio controls src={fileUrl(f)} className="audio-player"/></section>)}
      {t.files.some(f=>f.kind==='download')&&<section className="panel padded"><h3 className="small-title">Ek dosyalar</h3>
        {t.files.filter(f=>f.kind==='download').map(f=><a key={f.id} className="download-row" href={fileUrl(f)}><Download size={16}/><span>{f.name}</span><small>{fileSize(f.size)}</small></a>)}</section>}
    </div>
    <aside className="detail-side">
      <div className="aside-panel progress-aside"><div className="aside-heading"><CheckCircle2 size={20}/><h3>İlerleme</h3></div>
        {track&&<div className="read-meter"><div><small>Okunan</small><strong>%{completed?100:pct}</strong></div><div className="tiny-progress"><i style={{width:(completed?100:pct)+'%'}}/></div></div>}
        <div className="mini-stats"><div><small>Görüntüleme</small><strong>{t.progress?.viewCount||1}</strong></div><div><small>Süre</small><strong>{duration(t.progress?.secondsSpent)}</strong></div></div>
        {!track?<p className="hint-text">Önizleme modu: bu eğitim size atanmadığı için ilerlemeniz kaydedilmez. Personelin durumunu "Katılım durumu" sekmesinde görebilirsiniz.</p>:completed?<p className="ok-text"><CheckCircle2 size={15}/> {niceDateTime(t.progress.completedAt)} tarihinde tamamlandı.</p>:<>
          {videos.length>0&&!videosWatched&&<p className="hint-text">Tamamlamak için videoları sonuna kadar izleyin.</p>}
          <button className="btn btn-primary btn-wide" disabled={videos.length>0&&!videosWatched} onClick={complete}><CheckCircle2 size={16}/> {t.methodId?'Metodu okudum, anladım':'Eğitimi okudum / izledim'}</button></>}
      </div>
      {exam&&<div className="aside-panel exam-aside"><div className="aside-heading"><ListChecks size={20}/><h3>{exam.title}</h3></div>
        <ul className="exam-facts"><li>{exam.questionCount} soru</li><li>Geçme notu: {exam.passScore}</li>
          <li>{exam.timeLimitMin?'Süre: '+exam.timeLimitMin+' dk':'Süre sınırı yok'}</li>
          <li>{exam.maxAttempts?'Deneme hakkı: '+exam.maxAttempts+(attemptsLeft!==null?' (kalan '+attemptsLeft+')':''):'Sınırsız deneme'}</li></ul>
        {submitted.length>0&&<div className="attempt-list">{submitted.map((a,i)=><div key={a.id} className="attempt-item">
          <span>{submitted.length-i}. deneme · {niceDate(a.submittedAt)}</span><Pill tone={a.passed?'green':'red'}>{a.score} puan</Pill></div>)}</div>}
        {passed?<p className="ok-text"><Award size={15}/> Sınavı başarıyla geçtin.</p>:
          <><button className="btn btn-primary btn-wide" disabled={!!examBlocked&&!openAttempt} onClick={startExam}>{openAttempt?'Sınava devam et':'Sınava başla'} <ArrowRight size={16}/></button>
          {examBlocked&&!openAttempt&&<p className="hint-text">{examBlocked}</p>}</>}
      </div>}
    </aside></div>}
    {modal==='edit'&&<TrainingEditor training={t} onClose={()=>setModal(null)} notify={notify} onSaved={()=>{setModal(null);load();}} onFilesChanged={load}/>}
    {modal==='exam'&&<ExamEditor training={t} onClose={()=>setModal(null)} notify={notify} onSaved={()=>{setModal(null);load();}}/>}
    {modal==='assign'&&<AssignModal training={t} onClose={()=>setModal(null)} notify={notify} onSaved={()=>{setModal(null);load();}}/>}
  </div>;
}
// İleri sarma ile atlanan kısımlar "izlendi" sayılmaz.
function VideoPlayer({file,onProgress,onWatched,onRatio}){
  const last=useRef(0);const watched=useRef(0);const done=useRef(false);
  const update=e=>{
    const v=e.currentTarget;
    if(v.currentTime-last.current<2.5&&v.currentTime>last.current)watched.current+=v.currentTime-last.current;
    last.current=v.currentTime;
    onProgress(v.currentTime);
    if(v.duration)onRatio?.(Math.min(1,watched.current/v.duration/0.9));
    if(!done.current&&v.duration&&watched.current>=v.duration*0.9){done.current=true;onWatched();}
  };
  return <video className="video-player" controls preload="metadata" src={fileUrl(file)} onTimeUpdate={update}
    onSeeking={e=>{last.current=e.currentTarget.currentTime;}} controlsList="nodownload"/>;
}
function SlideViewer({files,onRatio}){
  const [i,setI]=useState(0);
  const seen=useRef(new Set());
  useEffect(()=>{seen.current.add(i);onRatio?.(seen.current.size/files.length);},[i,files.length]);
  useEffect(()=>{
    const key=e=>{if(e.key==='ArrowRight')setI(x=>Math.min(files.length-1,x+1));if(e.key==='ArrowLeft')setI(x=>Math.max(0,x-1));};
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  },[files.length]);
  const f=files[Math.min(i,files.length-1)];
  return <div className="slide-viewer"><div className="slide-stage"><img src={fileUrl(f)} alt={f.name}/></div>
    <div className="slide-controls"><button className="icon-button" disabled={i===0} onClick={()=>setI(i-1)} aria-label="Önceki"><ChevronLeft size={20}/></button>
      <span>{i+1} / {files.length}</span>
      <button className="icon-button" disabled={i>=files.length-1} onClick={()=>setI(i+1)} aria-label="Sonraki"><ChevronRight size={20}/></button></div></div>;
}

// ---------------- Sınav ekranı ----------------
function ExamRunner({attemptId,notify,onExit}){
  const [attempt,setAttempt]=useState(null);
  const [answers,setAnswers]=useState({});
  const [left,setLeft]=useState(null);
  const [busy,setBusy]=useState(false);
  const [step,setStep]=useState(0); // telefonda tek soru gösterilir
  const saveTimer=useRef(null);
  useEffect(()=>{document.body.classList.add('in-exam');return ()=>document.body.classList.remove('in-exam');},[]);
  useEffect(()=>{api('/attempts/'+attemptId).then(r=>{setAttempt(r.attempt);setAnswers(r.attempt.savedAnswers||{});}).catch(e=>{notify(e.message,true);onExit();});},[attemptId]);
  const submit=useCallback(async(auto=false)=>{
    if(!auto&&!window.confirm('Sınavı göndermek istiyor musunuz? Gönderdikten sonra cevaplar değiştirilemez.'))return;
    setBusy(true);clearTimeout(saveTimer.current);
    try{const r=await api('/attempts/'+attemptId+'/submit',{method:'POST',body:{answers:answersRef.current}});setAttempt(r.attempt);
      if(auto)notify('Süre doldu, sınav otomatik gönderildi.');}
    catch(e){notify(e.message,true);if(e.status===409)api('/attempts/'+attemptId).then(r=>setAttempt(r.attempt));}
    finally{setBusy(false);}
  },[attemptId]);
  const answersRef=useRef(answers);answersRef.current=answers;
  useEffect(()=>{
    if(!attempt?.deadlineAt||attempt.submittedAt)return;
    let t=null;let sent=false;
    const tick=()=>{const s=Math.max(0,Math.round((attempt.deadlineAt-Date.now())/1000));setLeft(s);if(s===0&&!sent){sent=true;clearInterval(t);submit(true);}};
    t=setInterval(tick,1000);tick();return ()=>clearInterval(t);
  },[attempt?.deadlineAt,attempt?.submittedAt,submit]);
  const choose=(qid,i)=>{
    const next={...answers,[qid]:i};setAnswers(next);
    clearTimeout(saveTimer.current);
    saveTimer.current=setTimeout(()=>api('/attempts/'+attemptId,{method:'PATCH',body:{answers:next}}).catch(()=>{}),700);
  };
  if(!attempt)return <div className="spinner center-spinner"/>;
  if(attempt.submittedAt)return <ExamResult attempt={attempt} onExit={onExit}/>;
  const answered=attempt.questions.filter(q=>answers[q.id]!==undefined).length;
  const last=attempt.questions.length-1;
  const go=n=>{setStep(Math.max(0,Math.min(last,n)));window.scrollTo?.(0,0);};
  return <div className="exam-page stepper">
    <div className="exam-bar"><button className="back-link" onClick={onExit}><ArrowLeft size={16}/> Çık (cevaplar kaydedilir)</button>
      <span className="exam-count">{answered}/{attempt.questions.length} cevaplandı</span>
      {left!==null&&<span className={'exam-timer '+(left<60?'urgent':'')}><Timer size={16}/> {String(Math.floor(left/60)).padStart(2,'0')}:{String(left%60).padStart(2,'0')}</span>}</div>
    <div className="tiny-progress exam-progress"><i style={{width:(answered/attempt.questions.length*100)+'%'}}/></div>
    {attempt.questions.map((q,n)=><section className={'panel padded question-card '+(n===step?'current':'')} key={q.id}>
      <span className="eyebrow">SORU {n+1} / {attempt.questions.length}</span><h3>{q.text}</h3>
      <div role="radiogroup" className="option-list">{q.options.map((o,i)=><label key={i} className={'option-row '+(answers[q.id]===i?'selected':'')}>
        <input type="radio" name={q.id} checked={answers[q.id]===i} onChange={()=>choose(q.id,i)}/>
        <span className="option-letter">{String.fromCharCode(65+i)}</span><span>{o}</span></label>)}</div>
    </section>)}
    <div className="form-actions exam-submit">{answered<attempt.questions.length&&<span className="hint-text">{attempt.questions.length-answered} soru boş.</span>}
      <button className="btn btn-primary" disabled={busy} onClick={()=>submit(false)}><CheckCircle2 size={16}/> Sınavı gönder</button></div>
    <div className="exam-step-bar">
      <button className="btn btn-outline" disabled={step===0} onClick={()=>go(step-1)}><ChevronLeft size={18}/> Geri</button>
      {step<last?<button className="btn btn-primary" onClick={()=>go(step+1)}>Sonraki <ChevronRight size={18}/></button>
        :<button className="btn btn-primary" disabled={busy} onClick={()=>submit(false)}><CheckCircle2 size={17}/> Gönder</button>}
    </div>
  </div>;
}
function ExamResult({attempt,onExit,inline=false}){
  const reveal=attempt.questions.some(q=>q.correct!==undefined);
  return <div className={inline?'':'exam-page'}>
    {!inline&&<button className="back-link" onClick={onExit}><ArrowLeft size={16}/> Eğitime dön</button>}
    <div className={'result-card '+(attempt.passed?'passed':'failed')}>
      <div className="score-ring"><strong>{attempt.score}</strong><small>puan</small></div>
      <div><h2>{attempt.passed?'Tebrikler, sınavı geçtin!':'Sınavı geçemedin'}</h2>
        <p>{attempt.correctCount} / {attempt.total} doğru · {niceDateTime(attempt.submittedAt)}</p>
        {!attempt.passed&&!inline&&<p>Eğitimi tekrar gözden geçirip deneme hakkın varsa yeniden girebilirsin.</p>}</div>
    </div>
    {reveal&&attempt.questions.map((q,n)=><section className="panel padded question-card" key={q.id}>
      <span className="eyebrow">SORU {n+1} · {q.answer===q.correct?'DOĞRU':q.answer===null?'BOŞ':'YANLIŞ'}</span><h3>{q.text}</h3>
      <div className="option-list">{q.options.map((o,i)=><div key={i} className={'option-row '+(i===q.correct?'correct':i===q.answer?'wrong':'')}>
        <span className="option-letter">{String.fromCharCode(65+i)}</span><span>{o}</span>
        {i===q.correct&&<CheckCircle2 size={16}/>}{i===q.answer&&i!==q.correct&&<CircleX size={16}/>}</div>)}</div>
    </section>)}
  </div>;
}

// ---------------- Eğitim düzenleyici ----------------
function TrainingEditor({training,onClose,onSaved,onFilesChanged,notify}){
  const [methods,setMethods]=useState([]);
  useEffect(()=>{api('/methods').then(r=>setMethods(r.methods)).catch(()=>{});},[]);
  const [draft,setDraft]=useState({methodId:training?.methodId||'',title:training?.title||'',description:training?.description||'',category:training?.category||'',
    body:training?.body||'',audience:training?.audience||'assigned',status:training?.status||'draft'});
  const [busy,setBusy]=useState(false);
  const [files,setFiles]=useState(training?.files||[]);
  const [uploads,setUploads]=useState([]);
  const set=(k,v)=>setDraft(d=>({...d,[k]:v}));
  const save=async e=>{
    e.preventDefault();setBusy(true);
    try{
      if(training){await api('/trainings/'+training.id,{method:'PUT',body:draft});notify('Eğitim kaydedildi.');onSaved(training.id);}
      else{const r=await api('/trainings',{method:'POST',body:draft});notify('Eğitim oluşturuldu. Şimdi dosya, sınav ve atama ekleyebilirsiniz.');onSaved(r.id);}
    }catch(err){notify(err.message,true);}finally{setBusy(false);}
  };
  const upload=list=>{
    for(const file of list){
      const key=Math.random().toString(36).slice(2);
      setUploads(u=>[...u,{key,name:file.name,pct:0}]);
      const xhr=new XMLHttpRequest();
      xhr.upload.onload=()=>setUploads(u=>u.map(x=>x.key===key?{...x,pct:100,converting:/\.(docx?|odt|rtf|pptx?|odp|xlsx?|ods)$/i.test(file.name)}:x));
      xhr.open('POST',base+'/trainings/'+training.id+'/files?name='+encodeURIComponent(file.name));
      xhr.setRequestHeader('Content-Type','application/octet-stream');
      xhr.upload.onprogress=e=>e.lengthComputable&&setUploads(u=>u.map(x=>x.key===key?{...x,pct:Math.round(e.loaded/e.total*100)}:x));
      xhr.onload=()=>{
        setUploads(u=>u.filter(x=>x.key!==key));
        let data={};try{data=JSON.parse(xhr.responseText);}catch{}
        if(xhr.status===201){setFiles(f=>[...f,data.file]);onFilesChanged?.();notify(file.name+' yüklendi.');}
        else notify(data.error||(xhr.status===413?'Dosya çok büyük.':'Yükleme başarısız.'),true);
      };
      xhr.onerror=()=>{setUploads(u=>u.filter(x=>x.key!==key));notify(file.name+' yüklenemedi.',true);};
      xhr.send(file);
    }
  };
  const remove=async f=>{
    if(!window.confirm(f.name+' silinsin mi?'))return;
    try{await api('/trainings/'+training.id+'/files/'+f.id,{method:'DELETE',body:{}});setFiles(x=>x.filter(y=>y.id!==f.id));onFilesChanged?.();}
    catch(e){notify(e.message,true);}
  };
  const move=async(i,dir)=>{
    const next=[...files];const j=i+dir;if(j<0||j>=next.length)return;
    [next[i],next[j]]=[next[j],next[i]];setFiles(next);
    try{await api('/trainings/'+training.id+'/files/order',{method:'PATCH',body:{ids:next.map(f=>f.id)}});onFilesChanged?.();}catch(e){notify(e.message,true);}
  };
  return <Overlay onClose={onClose}><div className="drawer"><div className="drawer-head"><div><span className="eyebrow">KALİTE İŞLEMİ</span><h2>{training?'Eğitimi düzenle':'Yeni eğitim'}</h2></div>
    <button className="icon-button" onClick={onClose} aria-label="Kapat"><X size={20}/></button></div>
    <form className="drawer-body stack" onSubmit={save}>
      <label className="field-label">Eğitim adı<input value={draft.title} onChange={e=>set('title',e.target.value)} required placeholder="Örn. ISO 17025 Farkındalık Eğitimi"/></label>
      <div className="form-grid"><label className="field-label">Kategori<input list="training-cats" value={draft.category} onChange={e=>set('category',e.target.value)} placeholder="İSG, Kalite, Metot..."/>
        <datalist id="training-cats"><option>İSG</option><option>Kalite</option><option>Metot</option><option>Cihaz</option><option>Oryantasyon</option></datalist></label>
        <label className="field-label">Durum<select value={draft.status} onChange={e=>set('status',e.target.value)}><option value="draft">Taslak (personel görmez)</option><option value="published">Yayında</option><option value="archived">Arşiv</option></select></label></div>
      <label className="field-label">Bağlı metot <small>İsteğe bağlı · metot kartı eğitimin içinde gösterilir</small><select value={draft.methodId} onChange={e=>set('methodId',e.target.value)}>
        <option value="">Metot bağlama</option>{methods.map(m=><option key={m.id} value={m.id}>{m.id} · {m.title}</option>)}</select></label>
      <label className="field-label">Kimler görebilir<select value={draft.audience} onChange={e=>set('audience',e.target.value)}><option value="assigned">Sadece atanan personel</option><option value="all">Tüm personel</option></select></label>
      <label className="field-label">Kısa açıklama<textarea rows={2} value={draft.description} onChange={e=>set('description',e.target.value)}/></label>
      <label className="field-label">Eğitim metni <small>İsteğe bağlı · "# " başlık, "- " madde işareti</small><textarea rows={10} value={draft.body} onChange={e=>set('body',e.target.value)} placeholder={'# Amaç\nBu eğitimin amacı...\n\n- Madde 1\n- Madde 2'}/></label>
      <div className="editor-subtitle"><h3>Video, slayt ve dosyalar</h3>
        <p>Video: MP4/WebM · Word, PowerPoint, Excel ve PDF dosyaları <b>doğrudan sayfada gösterilir</b> (orijinali indirilebilir kalır) · Slayt görselleri: PNG/JPG. Büyük belgelerin dönüştürülmesi birkaç saniye sürebilir.</p></div>
      {training?<>
        <label className="upload-zone" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();upload([...e.dataTransfer.files]);}}>
          <Upload size={22}/><span><strong>Dosya seç</strong> veya buraya sürükle</span>
          <input type="file" multiple accept=".pdf,.mp4,.m4v,.webm,.mp3,.png,.jpg,.jpeg,.webp,.docx,.doc,.odt,.rtf,.pptx,.ppt,.odp,.xlsx,.xls,.ods" onChange={e=>{upload([...e.target.files]);e.target.value='';}}/></label>
        {uploads.map(u=><div key={u.key} className="file-row uploading"><Upload size={15}/><span>{u.name}</span><div className="tiny-progress"><i style={{width:u.pct+'%'}}/></div><small>{u.converting?'Sayfa görünümü hazırlanıyor...':'%'+u.pct}</small></div>)}
        {files.map((f,i)=>{const I=KIND_ICON[f.kind]||FileText;return <div key={f.id} className="file-row"><I size={15}/><span>{f.name}</span><small>{KIND_LABEL[f.kind]}{f.kind==='office'&&(f.preview?' · sayfada görünür':' · önizleme yok')} · {fileSize(f.size)}</small>
          <button type="button" className="icon-button small" onClick={()=>move(i,-1)} disabled={i===0} aria-label="Yukarı"><ArrowUp size={14}/></button>
          <button type="button" className="icon-button small" onClick={()=>move(i,1)} disabled={i===files.length-1} aria-label="Aşağı"><ArrowDown size={14}/></button>
          <button type="button" className="icon-button small danger" onClick={()=>remove(f)} aria-label="Sil"><Trash2 size={14}/></button></div>;})}
      </>:<p className="hint-text">Dosya yüklemek için önce eğitimi kaydedin.</p>}
      <div className="drawer-footer"><button type="button" className="btn btn-outline" onClick={onClose}>Kapat</button>
        <button className="btn btn-primary" disabled={busy}><Save size={16}/>{busy?'Kaydediliyor...':training?'Kaydet':'Oluştur ve devam et'}</button></div>
    </form></div></Overlay>;
}

// ---------------- Sınav düzenleyici ----------------
const blankQuestion=()=>({id:Math.random().toString(36).slice(2,10),text:'',options:['',''],correct:0});
function ExamEditor({training,onClose,onSaved,notify}){
  const e=training.exam;
  const [s,setS]=useState({title:e?.title||training.title+' sınavı',passScore:e?.passScore??70,timeLimitMin:e?.timeLimitMin??0,
    maxAttempts:e?.maxAttempts??3,requireCompletion:e?.requireCompletion??true,shuffle:e?.shuffle??true,showAnswers:e?.showAnswers??false,active:e?.active??true});
  const [qs,setQs]=useState(e?.questions?.length?structuredClone(e.questions):[blankQuestion()]);
  const [busy,setBusy]=useState(false);
  const setQ=(i,patch)=>setQs(list=>list.map((q,j)=>j===i?{...q,...patch}:q));
  const save=async ev=>{
    ev.preventDefault();setBusy(true);
    try{await api('/trainings/'+training.id+'/exam',{method:'PUT',body:{...s,questions:qs}});notify('Sınav kaydedildi.');onSaved();}
    catch(err){notify(err.message,true);}finally{setBusy(false);}
  };
  const num=(k,v)=>setS({...s,[k]:v===''?'':Math.max(0,parseInt(v,10)||0)});
  return <Overlay onClose={onClose}><div className="drawer drawer-wide"><div className="drawer-head"><div><span className="eyebrow">SINAV HAZIRLAMA</span><h2>{training.title}</h2></div>
    <button className="icon-button" onClick={onClose} aria-label="Kapat"><X size={20}/></button></div>
    <form className="drawer-body stack" onSubmit={save}>
      <label className="field-label">Sınav adı<input value={s.title} onChange={ev=>setS({...s,title:ev.target.value})}/></label>
      <div className="form-grid three"><label className="field-label">Geçme notu (0-100)<input type="number" min={1} max={100} value={s.passScore} onChange={ev=>num('passScore',ev.target.value)}/></label>
        <label className="field-label">Süre (dk) <small>0 = sınırsız</small><input type="number" min={0} max={600} value={s.timeLimitMin} onChange={ev=>num('timeLimitMin',ev.target.value)}/></label>
        <label className="field-label">Deneme hakkı <small>0 = sınırsız</small><input type="number" min={0} max={50} value={s.maxAttempts} onChange={ev=>num('maxAttempts',ev.target.value)}/></label></div>
      <div className="toggle-list">
        {[['requireCompletion','Sınava girmeden önce eğitim tamamlanmalı'],['shuffle','Soru ve şık sırasını karıştır'],['showAnswers','Sınav sonrası doğru cevapları personele göster'],['active','Sınav aktif']].map(([k,l])=>
          <label key={k} className={'check-row '+(s[k]?'checked':'')}><input type="checkbox" checked={!!s[k]} onChange={ev=>setS({...s,[k]:ev.target.checked})}/><span className="custom-check"><CheckCircle2 size={13}/></span><span>{l}</span></label>)}
      </div>
      {e&&<p className="hint-text"><TriangleAlert size={14}/> Kaydedilen değişiklikler yalnızca yeni denemelere uygulanır; geçmiş sonuçlar korunur.</p>}
      <div className="editor-subtitle"><h3>Sorular ({qs.length})</h3><p>Her soru için doğru şıkkı soldaki daireden işaretleyin.</p></div>
      {qs.map((q,i)=><div className="question-editor" key={q.id}>
        <div className="question-editor-head"><span className="eyebrow">SORU {i+1}</span>
          <button type="button" className="icon-button small danger" disabled={qs.length===1} onClick={()=>setQs(qs.filter((_,j)=>j!==i))} aria-label="Soruyu sil"><Trash2 size={14}/></button></div>
        <textarea rows={2} value={q.text} onChange={ev=>setQ(i,{text:ev.target.value})} placeholder="Soru metni" required/>
        {q.options.map((o,k)=><div className="option-editor" key={k}>
          <input type="radio" name={'c-'+q.id} checked={q.correct===k} onChange={()=>setQ(i,{correct:k})} aria-label="Doğru cevap"/>
          <input value={o} onChange={ev=>setQ(i,{options:q.options.map((x,m)=>m===k?ev.target.value:x)})} placeholder={'Şık '+String.fromCharCode(65+k)} required/>
          <button type="button" className="icon-button small" disabled={q.options.length<=2} onClick={()=>setQ(i,{options:q.options.filter((_,m)=>m!==k),correct:q.correct===k?0:q.correct>k?q.correct-1:q.correct})} aria-label="Şıkkı sil"><X size={14}/></button></div>)}
        {q.options.length<8&&<button type="button" className="text-button" onClick={()=>setQ(i,{options:[...q.options,'']})}><Plus size={13}/> Şık ekle</button>}
      </div>)}
      <div className="row-gap"><button type="button" className="btn btn-outline btn-small" onClick={()=>setQs([...qs,blankQuestion()])}><Plus size={14}/> Soru ekle</button>
        <button type="button" className="btn btn-outline btn-small" onClick={()=>setQs([...qs,{...blankQuestion(),options:['Doğru','Yanlış']}])}><Plus size={14}/> Doğru / Yanlış sorusu</button></div>
      <div className="drawer-footer"><button type="button" className="btn btn-outline" onClick={onClose}>Vazgeç</button><button className="btn btn-primary" disabled={busy}><Save size={16}/> Sınavı kaydet</button></div>
    </form></div></Overlay>;
}

// ---------------- Personel atama ----------------
function AssignModal({training,onClose,onSaved,notify}){
  const [tab,setTab]=useState('units');
  return <Overlay onClose={onClose}><div className="modal modal-wide"><div className="modal-head"><span className="modal-symbol"><UserCheck size={23}/></span><button className="icon-button" onClick={onClose}><X size={20}/></button></div>
    <h2>Eğitimi ata</h2><p className="muted">{training.title}</p>
    <div className="segmented wide"><button className={tab==='units'?'active':''} onClick={()=>setTab('units')}><Building2 size={14}/> Birim / Herkes</button>
      <button className={tab==='people'?'active':''} onClick={()=>setTab('people')}><Users size={14}/> Kişiler</button></div>
    {tab==='units'?<AssignUnits training={training} notify={notify} onClose={onClose} onSaved={onSaved}/>:<AssignPeople training={training} notify={notify} onClose={onClose} onSaved={onSaved}/>}
  </div></Overlay>;
}
function AssignUnits({training,notify,onClose,onSaved}){
  const [units,setUnits]=useState(null);
  const [targets,setTargets]=useState(training.targets||[]);
  const [sel,setSel]=useState(new Set());const [all,setAll]=useState(false);
  const [due,setDue]=useState(new Date(Date.now()+14*86400000).toISOString().slice(0,10));const [busy,setBusy]=useState(false);
  useEffect(()=>{api('/units').then(r=>setUnits(r.units)).catch(e=>notify(e.message,true));},[]);
  const has=id=>targets.some(t=>t.unitId===id);const hasAll=targets.some(t=>t.allUsers);
  const toggle=id=>setSel(s=>{const n=new Set(s);n.has(id)?n.delete(id):n.add(id);return n;});
  const drop=async t=>{
    try{const r=await api('/trainings/'+training.id+'/targets/'+t.id,{method:'DELETE',body:{}});setTargets(r.targets);notify('Kural kaldırıldı; mevcut atamalar korunur.');}
    catch(e){notify(e.message,true);}
  };
  const save=async()=>{
    setBusy(true);
    try{const r=await api('/trainings/'+training.id+'/targets',{method:'POST',body:{unitIds:[...sel],all,dueDate:due||null}});
      notify('Atandı'+(r.added?' · '+r.added+' personele yeni atama':'')+'.');onSaved();}catch(e){notify(e.message,true);}finally{setBusy(false);}
  };
  return <>
    {targets.length>0&&<div className="target-list"><span className="field-caption">Mevcut atama kuralları</span>
      {targets.map(t=><div key={t.id} className="target-row"><span className="target-icon">{t.allUsers?<Users size={15}/>:<Building2 size={15}/>}</span>
        <span><strong>{t.allUsers?'Herkes':t.unitName}</strong><small>{t.memberCount} personel · {t.dueDate?'son tarih '+niceDate(t.dueDate):'son tarih yok'}</small></span>
        <button className="icon-button small" onClick={()=>drop(t)} aria-label="Kuralı kaldır" title="Kuralı kaldır"><X size={14}/></button></div>)}</div>}
    <div className="unit-grid">
      <label className={'unit-option everyone '+(all?'on':'')+(hasAll?' done':'')}><input type="checkbox" checked={all} disabled={hasAll} onChange={e=>setAll(e.target.checked)}/>
        <Users size={18}/><span><strong>Herkes</strong><small>{hasAll?'Zaten atanmış':'Tüm aktif personel'}</small></span></label>
      {units===null?<div className="spinner center-spinner"/>:units.map(u=><label key={u.id} className={'unit-option '+(sel.has(u.id)?'on':'')+(has(u.id)?' done':'')}>
        <input type="checkbox" checked={sel.has(u.id)} disabled={has(u.id)} onChange={()=>toggle(u.id)}/><Building2 size={18}/>
        <span><strong>{u.name}</strong><small>{has(u.id)?'Zaten atanmış':u.memberCount+' personel'}</small></span></label>)}
    </div>
    <div className="info-callout"><Building2 size={16}/><span>Birime veya herkese yapılan atama <b>kalıcıdır</b>: birime sonradan katılan personele de bu eğitim otomatik atanır. Zaten atanmış ya da tamamlamış kişilere dokunulmaz.</span></div>
    <label className="field-label">Son tarih<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label>
    <div className="form-actions"><button className="btn btn-outline" onClick={onClose}>Kapat</button><button className="btn btn-primary" disabled={busy||(!sel.size&&!all)} onClick={save}>Seçilenlere ata</button></div>
  </>;
}
function AssignPeople({training,onClose,onSaved,notify}){
  const [users,setUsers]=useState(null);
  const [map,setMap]=useState(()=>new Map((training.assignments||[]).map(a=>[a.userId,a.dueDate||''])));
  const [q,setQ]=useState('');const [unit,setUnit]=useState('');const [due,setDue]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{api('/users').then(r=>setUsers(r.users.filter(u=>u.active))).catch(e=>notify(e.message,true));},[]);
  const unitList=[...new Map((users||[]).flatMap(u=>u.units||[]).map(u=>[u.id,u])).values()].sort((a,b)=>a.name.localeCompare(b.name,'tr'));
  const shown=(users||[]).filter(u=>(!unit||(u.units||[]).some(x=>x.id===unit))&&(u.fullName+' '+u.username+' '+u.employeeNo).toLocaleLowerCase('tr-TR').includes(q.toLocaleLowerCase('tr-TR')));
  const toggle=u=>setMap(m=>{const n=new Map(m);n.has(u.id)?n.delete(u.id):n.set(u.id,due);return n;});
  const all=()=>setMap(m=>{const n=new Map(m);const every=shown.every(u=>n.has(u.id));shown.forEach(u=>every?n.delete(u.id):n.set(u.id,n.get(u.id)??due));return n;});
  const applyDue=()=>setMap(m=>new Map([...m].map(([k])=>[k,due])));
  const save=async()=>{
    setBusy(true);
    try{await api('/trainings/'+training.id+'/assignments',{method:'PUT',body:{assignments:[...map].map(([userId,dueDate])=>({userId,dueDate:dueDate||null}))}});
      notify(map.size+' personel atandı.');onSaved();}catch(e){notify(e.message,true);}finally{setBusy(false);}
  };
  return <>
    <div className="assign-tools"><div className="search-field"><Search size={16}/><input placeholder="Ad, kullanıcı adı, sicil no" value={q} onChange={e=>setQ(e.target.value)}/></div>
      {unitList.length>0&&<select className="plain-select" value={unit} onChange={e=>setUnit(e.target.value)}><option value="">Tüm birimler</option>{unitList.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select>}</div>
    <div className="assign-tools"><label className="inline-label">Son tarih<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label>
      <button className="mini-button" onClick={applyDue} disabled={!map.size}>Seçilenlerin tümüne uygula</button>
      <button className="mini-button" onClick={all}>Listedekileri seç / bırak</button></div>
    <div className="assign-list">{users===null?<div className="spinner center-spinner"/>:shown.map(u=><label key={u.id} className={'check-row '+(map.has(u.id)?'checked':'')}>
      <input type="checkbox" checked={map.has(u.id)} onChange={()=>toggle(u)}/><span className="custom-check"><CheckCircle2 size={13}/></span>
      <span className="assign-name"><strong>{u.fullName}</strong><small>{[u.employeeNo,(u.units||[]).map(x=>x.name).join(', '),roleLabel(u.role)].filter(Boolean).join(' · ')}</small></span>
      {map.has(u.id)&&<input type="date" className="row-date" value={map.get(u.id)||''} onClick={e=>e.stopPropagation()} onChange={e=>{const v=e.target.value;setMap(m=>new Map(m).set(u.id,v));}}/>}
    </label>)}</div>
    <div className="form-actions"><span className="hint-text">{map.size} kişi seçili · seçimi kaldırılanın geçmiş kayıtları silinmez</span><button className="btn btn-outline" onClick={onClose}>Vazgeç</button><button className="btn btn-primary" disabled={busy} onClick={save}>Atamayı kaydet</button></div>
  </>;
}

// ---------------- Raporlar ----------------
function ReportTable({rows,columns,onRow,empty='Kayıt yok.'}){
  if(!rows.length)return <p className="muted table-empty">{empty}</p>;
  return <div className="table-wrap"><table className="data-table"><thead><tr>{columns.map(c=><th key={c.label}>{c.label}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={r.id||r.userId+':'+r.trainingId||i} onClick={onRow?()=>onRow(r):undefined} className={onRow?'clickable':''}>{columns.map(c=><td key={c.label} data-label={c.label}>{c.render(r)}</td>)}</tr>)}</tbody></table></div>;
}
const examCell=r=>!r.hasExam?'—':r.examPassed?<Pill tone="green">Geçti · {r.bestScore}</Pill>:r.attemptCount?<Pill tone="red">Kaldı · {r.bestScore}</Pill>:<Pill>Girmedi</Pill>;
function TrainingReport({id,notify}){
  const [data,setData]=useState(null);
  const [picked,setPicked]=useState(new Set());
  const [retrain,setRetrain]=useState(null);
  const load=()=>api('/reports/trainings/'+id).then(setData).catch(e=>notify(e.message,true));
  useEffect(()=>{load();},[id]);
  if(!data)return <div className="spinner center-spinner"/>;
  const done=data.rows.filter(r=>r.status==='completed').length;
  const toggle=uid=>setPicked(p=>{const n=new Set(p);n.has(uid)?n.delete(uid):n.add(uid);return n;});
  const people=ids=>data.rows.filter(r=>ids.includes(r.userId)).map(r=>({id:r.userId,fullName:r.fullName}));
  return <section className="panel"><div className="panel-header"><div><span className="eyebrow">KATILIM</span><h2>{done} / {data.rows.length} personel tamamladı</h2></div>
      {picked.size>0&&<button className="btn btn-primary btn-small" onClick={()=>setRetrain(people([...picked]))}><RotateCcw size={14}/> Seçilenlere tekrar ata ({picked.size})</button>}</div>
    <ReportTable rows={data.rows} empty="Henüz atama veya görüntüleme yok." columns={[
      {label:'',render:r=><input type="checkbox" className="row-check" aria-label={r.fullName+' seç'} checked={picked.has(r.userId)} onChange={()=>toggle(r.userId)}/>},
      {label:'Personel',render:r=><><strong>{r.fullName}</strong><small className="cell-sub">{[r.employeeNo,r.units.join(', ')].filter(Boolean).join(' · ')}{r.cycle>1&&' · '+r.cycle+'. atama'}</small></>},
      {label:'Kaynak',render:r=>!r.assigned?'—':r.source==='all'?<Pill>Herkes</Pill>:r.source.startsWith('unit:')?<Pill tone="blue">Birim</Pill>:<Pill tone="neutral">Kişisel</Pill>},
      {label:'Durum',render:r=><StatusPill status={r.status} overdue={r.overdue} percent={r.percent}/>},
      {label:'Son tarih',render:r=>niceDate(r.dueDate)},
      {label:'Görüntüleme',render:r=>r.viewCount},
      {label:'Süre',render:r=>duration(r.secondsSpent)},
      {label:'Son erişim',render:r=>niceDateTime(r.lastViewedAt)},
      {label:'Sınav',render:examCell},
      {label:'İşlem',render:r=><button className="mini-button" onClick={()=>setRetrain(people([r.userId]))}><RotateCcw size={12}/> Tekrar ata</button>}]}/>
    {retrain&&<RetrainModal training={data.training} users={retrain} notify={notify} onClose={()=>setRetrain(null)} onDone={()=>{setRetrain(null);setPicked(new Set());load();}}/>}
  </section>;
}
export function ReportsPage({notify,initialSelected}){
  const [view,setView]=useState('people');
  const [list,setList]=useState(null);
  const [q,setQ]=useState('');const [dept,setDept]=useState('');
  const [selected,setSelected]=useState(initialSelected||null);
  useEffect(()=>{api('/reports/employees').then(r=>setList(r.employees)).catch(e=>notify(e.message,true));},[]);
  if(selected)return <EmployeeReport id={selected} notify={notify} onBack={()=>setSelected(null)}/>;
  const tabs=<div className="segmented report-tabs"><button className={view==='people'?'active':''} onClick={()=>setView('people')}><Users size={14}/> Personel bazında</button>
    <button className={view==='training'?'active':''} onClick={()=>setView('training')}><GraduationCap size={14}/> Eğitim bazında</button></div>;
  if(view==='training')return <>
    <SectionHeading kicker="KALİTE · TAKİP" title="Eğitim Raporları" description="Bir eğitim seçin: kim hiç açmadı, kim ne kadar okudu, kim sınavda kaldı."/>
    {tabs}<TrainingStatusView notify={notify} onOpenEmployee={setSelected}/></>;
  const people=(list||[]).filter(u=>u.active&&u.role!=='admin');
  const depts=[...new Map(people.flatMap(u=>u.units||[]).map(u=>[u.id,u])).values()].sort((a,b)=>a.name.localeCompare(b.name,'tr'));
  const shown=people.filter(u=>(!dept||(dept==='none'?!(u.units||[]).length:(u.units||[]).some(x=>x.id===dept)))&&(u.fullName+' '+u.username+' '+u.employeeNo+' '+(u.units||[]).map(x=>x.name).join(' ')).toLocaleLowerCase('tr-TR').includes(q.toLocaleLowerCase('tr-TR')));
  const sum=k=>people.reduce((n,u)=>n+u[k],0);
  const totalAssigned=sum('assigned');
  const scored=people.filter(u=>u.averageScore!==null);
  return <>
    <SectionHeading kicker="KALİTE · PERSONEL YETKİNLİĞİ" title="Eğitim Raporları" description="Personelin eğitim durumu, izleme süreleri ve sınav sonuçları."
      action={<a className="btn btn-outline" href={base+'/reports/export.csv'}><Download size={16}/> Excel (CSV) indir</a>}/>
    {tabs}
    <div className="stats-grid four">
      <div className="stat-card"><div className="stat-icon blue"><Users size={21}/></div><span>Personel</span><strong>{people.length}</strong><small>Aktif hesap</small></div>
      <div className="stat-card"><div className="stat-icon green"><CheckCircle2 size={21}/></div><span>Tamamlanma</span><strong>{totalAssigned?Math.round(sum('completed')/Math.max(1,sum('completed')+sum('inProgress')+sum('notStarted'))*100)+'%':'—'}</strong><small>{sum('completed')} tamamlanan eğitim</small></div>
      <div className="stat-card"><div className="stat-icon lilac"><Clock3 size={21}/></div><span>Geciken</span><strong>{sum('overdue')}</strong><small>Son tarihi geçmiş atama</small></div>
      <div className="stat-card"><div className="stat-icon blue"><Award size={21}/></div><span>Ortalama puan</span><strong>{scored.length?Math.round(scored.reduce((n,u)=>n+u.averageScore,0)/scored.length):'—'}</strong><small>{sum('examsPassed')} geçti · {sum('examsFailed')} kaldı</small></div>
    </div>
    <div className="filter-bar training-filter"><div className="search-field"><Search size={18}/><input placeholder="Personel adı, sicil no veya birim ara..." value={q} onChange={e=>setQ(e.target.value)}/></div>
      <select className="plain-select" value={dept} onChange={e=>setDept(e.target.value)}><option value="">Tüm birimler</option>{depts.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}<option value="none">Birimi olmayanlar</option></select></div>
    <section className="panel">{list===null?<div className="spinner center-spinner"/>:<ReportTable rows={shown} onRow={u=>setSelected(u.id)} empty="Personel bulunamadı." columns={[
      {label:'Personel',render:u=><><strong>{u.fullName}</strong><small className="cell-sub">{[u.employeeNo,roleLabel(u.role)].filter(Boolean).join(' · ')}</small></>},
      {label:'Birimler',render:u=><UnitChips units={u.units} max={2}/>},
      {label:'Atanan',render:u=>u.assigned},
      {label:'Tamamlanan',render:u=><span className="progress-cell"><span>{u.completed}</span><span className="tiny-progress"><i style={{width:(u.completed+u.inProgress+u.notStarted?u.completed/(u.completed+u.inProgress+u.notStarted)*100:0)+'%'}}/></span></span>},
      {label:'Bekleyen',render:u=>u.inProgress+u.notStarted},
      {label:'Geciken',render:u=>u.overdue?<Pill tone="red">{u.overdue}</Pill>:'0'},
      {label:'Sınav',render:u=>u.examsPassed+u.examsFailed?<>{u.examsPassed} geçti{u.examsFailed?' · '+u.examsFailed+' kaldı':''}</>:'—'},
      {label:'Ort. puan',render:u=>u.averageScore??'—'},
      {label:'Toplam süre',render:u=>duration(u.secondsSpent)},
      {label:'Son aktivite',render:u=>niceDateTime(u.lastActivity)},
      {label:'',render:()=><ChevronRight size={16}/>}]}/>}</section>
  </>;
}
function EmployeeReport({id,notify,onBack}){
  const [data,setData]=useState(null);const [attempt,setAttempt]=useState(null);
  const [retrain,setRetrain]=useState(null);const [assign,setAssign]=useState(false);
  const load=()=>api('/reports/employees/'+id).then(setData).catch(e=>notify(e.message,true));
  useEffect(()=>{load();},[id]);
  if(!data)return <div className="spinner center-spinner"/>;
  const e=data.employee;
  const openAttempt=async a=>{try{setAttempt((await api('/attempts/'+a.id)).attempt);}catch(err){notify(err.message,true);}};
  return <div className="detail-page"><button className="back-link" onClick={onBack}><ArrowLeft size={16}/> Personel listesine dön</button>
    <div className="detail-hero"><div><span className="eyebrow">PERSONEL EĞİTİM KARTI</span><h1>{e.fullName}</h1>
      <p>@{e.username}{e.employeeNo&&' · Sicil '+e.employeeNo}</p>
      <div className="hero-units"><UnitChips units={e.units} max={6}/></div>
      <div className="inline-tags"><Pill tone="blue">{roleLabel(e.role)}</Pill><Pill tone={e.active?'green':'neutral'}>{e.active?'Aktif':'Pasif'}</Pill></div></div>
      <div className="detail-actions wrap"><button className="btn btn-primary" onClick={()=>setAssign(true)}><Plus size={16}/> Eğitim / metot ata</button>
        <button className="btn btn-outline" onClick={()=>window.print()}><FileText size={16}/> Yazdır / PDF</button></div></div>
    <section className="panel stack-gap"><div className="panel-header"><div><span className="eyebrow">EĞİTİMLER</span><h2>Atanan ve görüntülenen eğitimler</h2></div></div>
      <ReportTable rows={data.trainings} empty="Bu personele atanmış eğitim yok." columns={[
        {label:'Eğitim',render:r=><><strong>{r.title}</strong><small className="cell-sub">{r.category}{!r.assigned&&' · atanmamış, kendisi açtı'}{r.cycle>1&&' · '+r.cycle+'. atama'}{r.cycle>1&&r.assignReason&&' — '+r.assignReason}</small></>},
        {label:'Durum',render:r=><StatusPill status={r.status} overdue={r.overdue} percent={r.percent}/>},
        {label:'Son tarih',render:r=>niceDate(r.dueDate)},
        {label:'Görüntüleme',render:r=>r.viewCount},
        {label:'Süre',render:r=>duration(r.secondsSpent)},
        {label:'İlk / son erişim',render:r=><>{niceDate(r.firstViewedAt)}<small className="cell-sub">{niceDateTime(r.lastViewedAt)}</small></>},
        {label:'Tamamlama',render:r=>niceDateTime(r.completedAt)},
        {label:'Sınav',render:examCell},
        {label:'İşlem',render:r=><button className="mini-button" onClick={()=>setRetrain({training:{id:r.trainingId,title:r.title}})}><RotateCcw size={12}/> Tekrar ata</button>}]}/></section>
    {data.history?.length>0&&<section className="panel stack-gap"><div className="panel-header"><div><span className="eyebrow">GEÇMİŞ</span><h2>Önceki atamalar ve tekrar eğitimler</h2></div></div>
      <ReportTable rows={data.history} empty="" columns={[
        {label:'Eğitim',render:h=><><strong>{h.title}</strong><small className="cell-sub">{h.cycle?h.cycle+'. atama':'Atamasız görüntüleme'} · {niceDate(h.assignedAt)}</small></>},
        {label:'O dönemki sonuç',render:h=>h.completedAt?<Pill tone="green">Tamamlandı · {niceDate(h.completedAt)}</Pill>:<Pill>Tamamlanmadı</Pill>},
        {label:'Sınav',render:h=>h.bestScore===null?'—':<Pill tone={h.passed?'green':'red'}>{h.bestScore} · {h.passed?'Geçti':'Kaldı'}</Pill>},
        {label:'Süre',render:h=>duration(h.secondsSpent)},
        {label:'Tekrar atama',render:h=><>{niceDate(h.closedAt)}<small className="cell-sub">{h.closedBy}{h.nextReason&&' — '+h.nextReason}</small></>}]}/></section>}
    <section className="panel"><div className="panel-header"><div><span className="eyebrow">SINAVLAR</span><h2>Sınav denemeleri</h2></div></div>
      <ReportTable rows={data.attempts} onRow={openAttempt} empty="Sınav denemesi yok." columns={[
        {label:'Eğitim',render:a=>a.trainingTitle},
        {label:'Başlama',render:a=>niceDateTime(a.startedAt)},
        {label:'Gönderme',render:a=>a.submittedAt?niceDateTime(a.submittedAt):<Pill tone="amber">Devam ediyor</Pill>},
        {label:'Doğru',render:a=>a.submittedAt?a.correctCount+' / '+a.total:'—'},
        {label:'Puan',render:a=>a.submittedAt?<Pill tone={a.passed?'green':'red'}>{a.score} · {a.passed?'Geçti':'Kaldı'}</Pill>:'—'},
        {label:'',render:()=><span className="text-button">Cevaplar <ChevronRight size={14}/></span>}]}/></section>
    {attempt&&<Overlay onClose={()=>setAttempt(null)}><div className="drawer drawer-wide"><div className="drawer-head"><div><span className="eyebrow">SINAV CEVAPLARI</span><h2>{e.fullName}</h2></div>
      <button className="icon-button" onClick={()=>setAttempt(null)}><X size={20}/></button></div>
      <div className="drawer-body">{attempt.submittedAt?<ExamResult attempt={attempt} inline/>:<p className="muted">Bu deneme henüz gönderilmedi.</p>}</div></div></Overlay>}
    {retrain&&<RetrainModal training={retrain.training} users={[{id:e.id,fullName:e.fullName}]} notify={notify} onClose={()=>setRetrain(null)} onDone={()=>{setRetrain(null);load();}}/>}
    {assign&&<AssignToEmployeeModal employee={e} current={data.trainings} notify={notify} onClose={()=>setAssign(false)} onDone={()=>{setAssign(false);load();}}/>}
  </div>;
}

// ---------------- Metot kartı (eğitim içinde) ----------------
export function MethodContent({method}){
  return <section className="panel padded method-content">
    <div className="method-content-head"><span className="method-icon"><BookOpen size={20}/></span><div><span className="eyebrow">METOT KARTI · {method.id} · SÜRÜM {method.version}</span>
      <h3>{method.title}</h3><p>{method.standard}</p></div></div>
    {method.summary&&<p className="method-summary">{method.summary}</p>}
    <div className="method-columns">
      {method.critical?.filter(Boolean).length>0&&<div className="method-box warn"><strong><TriangleAlert size={15}/> Kritik noktalar</strong><ul>{method.critical.filter(Boolean).map((x,i)=><li key={i}>{x}</li>)}</ul></div>}
      {method.stop?.filter(Boolean).length>0&&<div className="method-box stop"><strong><ShieldCheck size={15}/> Durdurma / uygunsuzluk</strong><ul>{method.stop.filter(Boolean).map((x,i)=><li key={i}>{x}</li>)}</ul></div>}
    </div>
    {method.phases.map((p,i)=><div key={p.id} className="method-phase"><span className="phase-no">{String(i+1).padStart(2,'0')}</span><div><h4>{p.title}</h4>
      <ol>{p.items.filter(Boolean).map((x,k)=><li key={k}>{x}</li>)}</ol></div></div>)}
  </section>;
}

// ---------------- Tekrar atama ----------------
const RETRAIN_REASONS=['Sahada hatalı uygulama gözlendi','Sınav sonucu yetersiz','Metot / talimat revize edildi','İç tetkik bulgusu','Periyodik tekrar eğitimi','Müşteri şikâyeti'];
function ReasonPicker({value,onChange,required}){
  return <div className="reason-picker"><span className="field-caption">Gerekçe{required&&' *'}</span>
    <div className="chip-row">{RETRAIN_REASONS.map(r=><button type="button" key={r} className={'chip '+(value===r?'on':'')} onClick={()=>onChange(r)}>{r}</button>)}</div>
    <textarea rows={2} value={value} onChange={e=>onChange(e.target.value)} placeholder="Gözlemi kısaca yazın (personel bu notu görür)"/></div>;
}
const inDays=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
export function RetrainModal({training,users,notify,onClose,onDone}){
  const [reason,setReason]=useState('');const [due,setDue]=useState(inDays(14));const [busy,setBusy]=useState(false);
  const save=async()=>{
    setBusy(true);
    try{await api('/trainings/'+training.id+'/assign',{method:'POST',body:{userIds:users.map(u=>u.id),dueDate:due||null,reason,restart:true}});
      notify(users.length+' personele tekrar atandı.');onDone();}catch(e){notify(e.message,true);}finally{setBusy(false);}
  };
  return <Overlay onClose={onClose}><div className="modal modal-wide"><div className="modal-head"><span className="modal-symbol"><RotateCcw size={23}/></span><button className="icon-button" onClick={onClose}><X size={20}/></button></div>
    <h2>Tekrar eğitim ata</h2>
    <p className="muted"><b>{training.title}</b> · {users.map(u=>u.fullName).join(', ')}</p>
    <div className="info-callout"><RotateCcw size={16}/><span>Mevcut tamamlama ve sınav sonucu <b>silinmez</b>, personelin geçmişine yazılır. Personel eğitimi baştan alır, sınava yeniden girer; deneme hakkı sıfırlanır.</span></div>
    <ReasonPicker value={reason} onChange={setReason} required/>
    <label className="field-label">Yeni son tarih<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label>
    <div className="form-actions"><button className="btn btn-outline" onClick={onClose}>Vazgeç</button><button className="btn btn-primary" disabled={busy||!reason.trim()} onClick={save}><RotateCcw size={15}/> Tekrar ata</button></div>
  </div></Overlay>;
}
// Personel kartından eğitim veya metot atama
function AssignToEmployeeModal({employee,current,notify,onClose,onDone}){
  const [mode,setMode]=useState('training');
  const [list,setList]=useState(null);const [methods,setMethods]=useState(null);
  const [pick,setPick]=useState('');const [q,setQ]=useState('');
  const [reason,setReason]=useState('');const [due,setDue]=useState(inDays(14));const [busy,setBusy]=useState(false);
  useEffect(()=>{api('/trainings').then(r=>setList(r.trainings.filter(t=>t.publishStatus!=='archived'))).catch(e=>notify(e.message,true));
    api('/methods').then(r=>setMethods(r.methods)).catch(()=>{});},[]);
  const already=new Map(current.filter(r=>r.assigned).map(r=>[r.trainingId,r]));
  const ql=q.toLocaleLowerCase('tr-TR');
  const items=mode==='training'?(list||[]).filter(t=>(t.title+' '+t.category).toLocaleLowerCase('tr-TR').includes(ql)).map(t=>({id:t.id,title:t.title,sub:t.category,done:already.get(t.id)}))
    :(methods||[]).filter(m=>(m.id+' '+m.title+' '+m.standard).toLocaleLowerCase('tr-TR').includes(ql)).map(m=>({id:m.id,title:m.id+' · '+m.title,sub:m.standard,
      done:current.find(r=>r.methodId===m.id&&r.assigned)}));
  const chosen=items.find(i=>i.id===pick);
  const restart=mode==='method'||!!chosen?.done;
  const save=async()=>{
    setBusy(true);
    try{
      if(mode==='method')await api('/methods/'+pick+'/require',{method:'POST',body:{userIds:[employee.id],dueDate:due||null,reason}});
      else await api('/trainings/'+pick+'/assign',{method:'POST',body:{userIds:[employee.id],dueDate:due||null,reason,restart}});
      notify(restart?'Tekrar atandı.':'Eğitim atandı.');onDone();
    }catch(e){notify(e.message,true);}finally{setBusy(false);}
  };
  return <Overlay onClose={onClose}><div className="modal modal-wide"><div className="modal-head"><span className="modal-symbol"><UserCheck size={23}/></span><button className="icon-button" onClick={onClose}><X size={20}/></button></div>
    <h2>{employee.fullName} için atama</h2><p className="muted">Eğitim ya da metot seçin. Daha önce aldığı bir eğitimi seçerseniz tekrar eğitim olarak atanır.</p>
    <div className="segmented wide"><button className={mode==='training'?'active':''} onClick={()=>{setMode('training');setPick('');}}>Eğitim</button><button className={mode==='method'?'active':''} onClick={()=>{setMode('method');setPick('');}}>Metodu zorunlu kıl</button></div>
    <div className="search-field compact"><Search size={16}/><input placeholder={mode==='training'?'Eğitim ara...':'Metot kodu, adı veya standart ara...'} value={q} onChange={e=>setQ(e.target.value)}/></div>
    <div className="pick-list">{(mode==='training'?list:methods)===null?<div className="spinner center-spinner"/>:items.map(i=><label key={i.id} className={'pick-row '+(pick===i.id?'on':'')}>
      <input type="radio" name="pick" checked={pick===i.id} onChange={()=>setPick(i.id)}/><span><strong>{i.title}</strong><small>{i.sub}</small></span>
      {i.done&&<Pill tone={i.done.status==='completed'?'green':'amber'}>{i.done.status==='completed'?'Daha önce tamamladı':'Atanmış'}</Pill>}</label>)}</div>
    {pick&&<>{restart&&<div className="info-callout"><RotateCcw size={16}/><span>{mode==='method'?'Metot eğitimi bu personele zorunlu kılınır; daha önce aldıysa yeni döngü başlar, önceki sonuç geçmişte kalır.':'Bu eğitim zaten atanmış; tekrar eğitim olarak yeniden başlatılır, önceki sonuç geçmişte kalır.'}</span></div>}
      <ReasonPicker value={reason} onChange={setReason} required={restart&&mode==='training'}/>
      <label className="field-label">Son tarih<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label></>}
    <div className="form-actions"><button className="btn btn-outline" onClick={onClose}>Vazgeç</button>
      <button className="btn btn-primary" disabled={busy||!pick||(restart&&mode==='training'&&!reason.trim())} onClick={save}>{restart?<><RotateCcw size={15}/> Tekrar ata</>:<><Plus size={15}/> Ata</>}</button></div>
  </div></Overlay>;
}
// Metot kütüphanesinden: metodu seçili personele zorunlu kıl
export function RequireMethodModal({method,notify,onClose,onDone}){
  const [users,setUsers]=useState(null);const [sel,setSel]=useState(new Set());
  const [q,setQ]=useState('');const [dept,setDept]=useState('');
  const [reason,setReason]=useState('');const [due,setDue]=useState(inDays(14));const [busy,setBusy]=useState(false);
  useEffect(()=>{api('/users').then(r=>setUsers(r.users.filter(u=>u.active&&u.role!=='admin'))).catch(e=>notify(e.message,true));},[]);
  const depts=[...new Map((users||[]).flatMap(u=>u.units||[]).map(u=>[u.id,u])).values()].sort((a,b)=>a.name.localeCompare(b.name,'tr'));
  const shown=(users||[]).filter(u=>(!dept||(u.units||[]).some(x=>x.id===dept))&&(u.fullName+' '+u.employeeNo).toLocaleLowerCase('tr-TR').includes(q.toLocaleLowerCase('tr-TR')));
  const toggle=id=>setSel(s=>{const n=new Set(s);n.has(id)?n.delete(id):n.add(id);return n;});
  const save=async()=>{
    setBusy(true);
    try{const r=await api('/methods/'+method.id+'/require',{method:'POST',body:{userIds:[...sel],dueDate:due||null,reason}});
      notify(method.id+' metodu '+sel.size+' personele zorunlu kılındı.');onDone(r.trainingId);}catch(e){notify(e.message,true);}finally{setBusy(false);}
  };
  return <Overlay onClose={onClose}><div className="modal modal-wide"><div className="modal-head"><span className="modal-symbol"><BookOpen size={23}/></span><button className="icon-button" onClick={onClose}><X size={20}/></button></div>
    <h2>Metodu zorunlu kıl</h2><p className="muted"><b>{method.id} · {method.title}</b><br/>Seçilen personel metot kartını okuyup onaylayana (ve varsa sınavı geçene) kadar bu metot "Eğitimlerim"de bekler. Daha önce okuduysa yeniden okuması istenir.</p>
    <div className="assign-tools"><div className="search-field"><Search size={16}/><input placeholder="Ad veya sicil no" value={q} onChange={e=>setQ(e.target.value)}/></div>
      {depts.length>0&&<select className="plain-select" value={dept} onChange={e=>setDept(e.target.value)}><option value="">Tüm birimler</option>{depts.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>}
      <button className="mini-button" onClick={()=>setSel(s=>{const n=new Set(s);const all=shown.every(u=>n.has(u.id));shown.forEach(u=>all?n.delete(u.id):n.add(u.id));return n;})}>Listedekileri seç / bırak</button></div>
    <div className="assign-list short">{users===null?<div className="spinner center-spinner"/>:shown.map(u=><label key={u.id} className={'check-row '+(sel.has(u.id)?'checked':'')}>
      <input type="checkbox" checked={sel.has(u.id)} onChange={()=>toggle(u.id)}/><span className="custom-check"><CheckCircle2 size={13}/></span>
      <span className="assign-name"><strong>{u.fullName}</strong><small>{[u.employeeNo,(u.units||[]).map(x=>x.name).join(', ')].filter(Boolean).join(' · ')}</small></span></label>)}</div>
    <ReasonPicker value={reason} onChange={setReason}/>
    <label className="field-label">Son tarih<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label>
    <div className="form-actions"><span className="hint-text">{sel.size} kişi seçili</span><button className="btn btn-outline" onClick={onClose}>Vazgeç</button>
      <button className="btn btn-primary" disabled={busy||!sel.size} onClick={save}><ShieldCheck size={15}/> Zorunlu kıl</button></div>
  </div></Overlay>;
}

// ---------------- Eğitim bazında takip ----------------
export function rowState(r){
  if(r.status==='completed')return {g:'done',label:r.hasExam&&r.bestScore!=null?'Tamamladı · '+r.bestScore+' puan':'Tamamladı',tone:'green'};
  if(r.status==='exam_pending')return r.attemptCount?{g:'exam',label:'Sınavı kaldı · '+r.bestScore,tone:'red'}:{g:'exam',label:'Sınav bekliyor',tone:'blue'};
  if(r.status==='in_progress')return {g:'progress',label:'%'+(r.percent||0)+' okundu',tone:'amber'};
  return {g:'none',label:'Açmadı',tone:'neutral'};
}
const GROUPS=[['all','Tümü'],['none','Açmadı'],['progress','Okuyor'],['exam','Sınav aşamasında'],['done','Tamamladı']];
function TrainingStatusView({notify,onOpenEmployee}){
  const [trainings,setTrainings]=useState(null);
  const [tid,setTid]=useState('');
  const [data,setData]=useState(null);
  const [g,setG]=useState('all');const [unit,setUnit]=useState('');const [q,setQ]=useState('');
  const [picked,setPicked]=useState(new Set());const [retrain,setRetrain]=useState(null);
  useEffect(()=>{api('/trainings').then(r=>{const list=r.trainings.filter(t=>t.publishStatus==='published');setTrainings(list);
    setTid(list.find(t=>t.assignedCount)?.id||list[0]?.id||'');}).catch(e=>notify(e.message,true));},[]);
  const load=()=>tid&&api('/reports/trainings/'+tid).then(d=>setData(d)).catch(e=>notify(e.message,true));
  useEffect(()=>{setData(null);setPicked(new Set());load();},[tid]);
  const rows=(data?.rows||[]).filter(r=>r.assigned).map(r=>({...r,st:rowState(r)}));
  const units=[...new Set(rows.flatMap(r=>r.units))].sort((a,b)=>a.localeCompare(b,'tr'));
  const base1=rows.filter(r=>(!unit||r.units.includes(unit))&&(r.fullName+' '+r.employeeNo).toLocaleLowerCase('tr-TR').includes(q.toLocaleLowerCase('tr-TR')));
  const count=k=>k==='all'?base1.length:base1.filter(r=>r.st.g===k).length;
  const shown=base1.filter(r=>g==='all'||r.st.g===g);
  const toggle=id=>setPicked(p=>{const n=new Set(p);n.has(id)?n.delete(id):n.add(id);return n;});
  const exportCsv=()=>{
    const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
    const lines=[['Sicil No','Ad Soyad','Birimler','Durum','Okunan %','Son tarih','Gecikti','Son erişim'].map(cell).join(';'),
      ...shown.map(r=>[r.employeeNo,r.fullName,r.units.join(', '),r.st.label,r.status==='completed'?100:(r.percent??0),r.dueDate||'',r.overdue?'Evet':'',r.lastViewedAt?niceDateTime(r.lastViewedAt):''].map(cell).join(';'))];
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv'}));
    a.download=(data?.training.title||'egitim')+'-durum.csv';a.click();
  };
  const sel=trainings?.find(t=>t.id===tid);
  return <>
    <div className="status-toolbar panel">
      <label className="field-label grow">Eğitim<select id="status-training" value={tid} onChange={e=>{setTid(e.target.value);setG('all');}}>
        {(trainings||[]).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
      <label className="field-label">Birim<select id="status-unit" value={unit} onChange={e=>setUnit(e.target.value)}><option value="">Tüm birimler</option>{units.map(u=><option key={u}>{u}</option>)}</select></label>
      <label className="field-label">Kişi ara<input id="status-q" value={q} onChange={e=>setQ(e.target.value)} placeholder="Ad veya sicil no"/></label>
    </div>
    {!data?<div className="spinner center-spinner"/>:<>
      <div className="status-summary">
        <div className="status-bar" aria-hidden="true">{GROUPS.slice(1).map(([k])=>{const n=count(k);return n?<i key={k} className={'seg-'+k} style={{flexGrow:n}}/>:null;})}</div>
        <div className="status-chips">{GROUPS.map(([k,l])=><button key={k} className={'status-chip chip-'+k+(g===k?' on':'')} onClick={()=>setG(k)}><b>{count(k)}</b> {l}</button>)}</div>
      </div>
      <section className="panel">
        <div className="panel-header"><div><span className="eyebrow">{sel?.hasExam?'SINAVLI EĞİTİM':'EĞİTİM'}</span><h2>{data.training.title}</h2></div>
          <div className="row-gap">{picked.size>0&&<button className="btn btn-primary btn-small" onClick={()=>setRetrain(rows.filter(r=>picked.has(r.userId)).map(r=>({id:r.userId,fullName:r.fullName})))}><RotateCcw size={14}/> Seçilenlere tekrar ata ({picked.size})</button>}
            <button className="btn btn-outline btn-small" onClick={exportCsv}><Download size={14}/> Excel</button>
            <button className="btn btn-outline btn-small" onClick={()=>window.print()}><FileText size={14}/> Yazdır</button></div></div>
        {shown.length?<ul className="status-list">{shown.map(r=>{const p=r.status==='completed'?100:(r.percent||0);return <li key={r.userId} className={'st-'+r.st.g}>
          <input type="checkbox" className="row-check" aria-label={r.fullName+' seç'} checked={picked.has(r.userId)} onChange={()=>toggle(r.userId)}/>
          <button className="status-person" onClick={()=>onOpenEmployee(r.userId)}><strong>{r.fullName}</strong><small>{[r.employeeNo,r.units.join(', ')].filter(Boolean).join(' · ')}</small></button>
          <div className="status-progress"><div className="tiny-progress"><i style={{width:p+'%'}}/></div><span>%{p}</span></div>
          <span className="status-state"><Pill tone={r.st.tone}>{r.st.label}</Pill>{r.overdue&&<Pill tone="red">Gecikti</Pill>}</span>
          <span className="status-meta">{r.lastViewedAt?'Son: '+niceDate(r.lastViewedAt):'Hiç açılmadı'}<small>{r.dueDate?'Son tarih '+niceDate(r.dueDate):'Son tarih yok'}</small></span>
        </li>;})}</ul>:<p className="muted table-empty">Bu filtrede kimse yok.</p>}
      </section></>}
    {retrain&&<RetrainModal training={data.training} users={retrain} notify={notify} onClose={()=>setRetrain(null)} onDone={()=>{setRetrain(null);setPicked(new Set());load();}}/>}
  </>;
}
