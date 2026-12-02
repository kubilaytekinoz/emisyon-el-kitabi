// DEMO: Sunucu yerine tarayıcı içinde çalışan sahte API.
// Gerçek uygulamanın arayüzü değişmeden derlenir; src/api.js bu dosyayla değiştirilir.
// Veriler örnektir; sayfa yenilenince (rol değişimi hariç) başlangıç verisine döner.
import { defaultMethods } from '../server/seed.mjs';
import slide1 from './assets/slayt-01.jpg?inline';
import slide2 from './assets/slayt-02.jpg?inline';
import slide3 from './assets/slayt-03.jpg?inline';
import video from './assets/video.mp4?inline';

const DAY=86400000;
const iso=offsetDays=>new Date(Date.now()+offsetDays*DAY).toISOString();
const dateOnly=offsetDays=>iso(offsetDays).slice(0,10);
const today=()=>new Date().toISOString().slice(0,10);
const uid=()=>Math.random().toString(36).slice(2,10);
const clone=x=>JSON.parse(JSON.stringify(x));
const fail=(status,message)=>{const e=new Error(message);e.status=status;throw e;};

// ---------------- Örnek veri ----------------
const users=[
  {id:'u-admin',username:'admin',fullName:'Sistem Yöneticisi',role:'admin',active:true,employeeNo:'',department:'Yönetim'},
  {id:'u-kalite',username:'ayse.yilmaz',fullName:'Ayşe Yılmaz',role:'quality',active:true,employeeNo:'K-01',department:'Kalite'},
  {id:'u-mehmet',username:'mehmet.demir',fullName:'Mehmet Demir',role:'personnel',active:true,employeeNo:'S-101',department:'Saha'},
  {id:'u-zeynep',username:'zeynep.kaya',fullName:'Zeynep Kaya',role:'personnel',active:true,employeeNo:'L-201',department:'Laboratuvar'},
  {id:'u-ali',username:'ali.celik',fullName:'Ali Çelik',role:'personnel',active:true,employeeNo:'S-102',department:'Saha'},
  {id:'u-elif',username:'elif.sahin',fullName:'Elif Şahin',role:'personnel',active:true,employeeNo:'L-202',department:'Laboratuvar'},
  {id:'u-burak',username:'burak.arslan',fullName:'Burak Arslan',role:'personnel',active:true,employeeNo:'S-103',department:'Saha'}
];
const DOC_HTML=`<h1>ISO/IEC 17025 Farkındalık Notları</h1>
<p>Bu doküman, laboratuvarımızın <strong>TS EN ISO/IEC 17025:2017</strong> kapsamındaki temel sorumluluklarını özetler. Tüm personel yılda bir kez bu eğitimi tamamlamakla yükümlüdür.</p>
<h2>1. Tarafsızlık ve gizlilik</h2>
<p>Ölçüm sonuçları müşteri baskısından bağımsız raporlanır. Müşteri bilgileri yalnızca yetkili personelle paylaşılır.</p>
<h2>2. Personel yetkinliği</h2>
<ul><li>Her metot için yetkilendirme kaydı bulunmalıdır.</li><li>Eğitim ve sınav kayıtları kalite birimi tarafından saklanır.</li><li>Yetkinlik yılda bir gözden geçirilir.</li></ul>
<h2>3. Kayıtların kontrolü</h2>
<table><thead><tr><th>Kayıt</th><th>Saklama süresi</th><th>Sorumlu</th></tr></thead>
<tbody><tr><td>Saha ölçüm föyü</td><td>5 yıl</td><td>Saha sorumlusu</td></tr>
<tr><td>Kalibrasyon sertifikası</td><td>Cihaz ömrü + 2 yıl</td><td>Kalite</td></tr>
<tr><td>Eğitim ve sınav kayıtları</td><td>Personel ayrılışı + 5 yıl</td><td>Kalite</td></tr></tbody></table>
<h2>4. Uygunsuz iş</h2>
<p>Metoda uygun yapılamayan ölçüm durdurulur, <em>uygunsuzluk formu</em> açılır ve teknik sorumlu bilgilendirilir.</p>`;

const trainings=[
  {id:'t-kkd',title:'KKD Kullanımı ve İSG Temel Eğitimi',category:'İSG',status:'published',audience:'assigned',
    description:'Saha personeli için yıllık zorunlu iş sağlığı ve güvenliği eğitimi.',
    body:'# Amaç\nBu eğitim, emisyon ve imisyon saha çalışmalarında kişisel koruyucu donanımın (KKD) doğru kullanımını anlatır.\n\n# Temel kurallar\n- Baret sahada her zaman takılır, çene bağı bağlanır\n- Baca platformunda emniyet kemeri zorunludur\n- Gaz dedektörü çalışmadan bacaya çıkılmaz\n- Kimyasal numune alırken nitril eldiven ve gözlük kullanılır\n\n# Acil durum\nRüzgâr 40 km/sa üzerindeyse veya dedektör alarm verirse çalışma durdurulur ve saha sorumlusu aranır.',
    files:[{id:'f-video',name:'KKD-tanitim.mp4',kind:'video',size:43532,url:video},
      {id:'f-s1',name:'slayt-01.jpg',kind:'image',size:20830,url:slide1},
      {id:'f-s2',name:'slayt-02.jpg',kind:'image',size:22784,url:slide2},
      {id:'f-s3',name:'slayt-03.jpg',kind:'image',size:23114,url:slide3}],
    createdAt:iso(-40),updatedAt:iso(-12)},
  {id:'t-17025',title:'ISO/IEC 17025 Farkındalık Eğitimi',category:'Kalite',status:'published',audience:'assigned',
    description:'Tarafsızlık, yetkinlik, kayıt kontrolü ve uygunsuz iş yönetimi.',body:'',
    files:[{id:'f-doc',name:'17025-farkindalik.docx',kind:'office',size:48211,preview:'html',url:'/files/f-doc'}],
    createdAt:iso(-30),updatedAt:iso(-9)},
  {id:'t-baca',title:'Baca Gazı Numune Alma Talimatı',category:'Metot',status:'published',audience:'assigned',
    description:'K-01 yanma gazları ölçümü için saha uygulama talimatı.',
    body:'# Ölçüm öncesi\n- Analizör sıfır/span kontrolü yapılır ve föye yazılır\n- Prob ve ısıtmalı hat kaçak testi yapılır\n\n# Ölçüm sırasında\n- Numune noktası baca kesitinin merkezine yakın seçilir\n- Kararlı okuma için en az 3 dakika beklenir\n\n# Ölçüm sonrası\nKayıtlar aynı gün sisteme girilir, cihaz temizlenip teslim edilir.',
    files:[],createdAt:iso(-20),updatedAt:iso(-20)},
  {id:'t-yangin',title:'Yangın Söndürücü Kullanımı',category:'İSG',status:'published',audience:'all',
    description:'Tüm çalışanlar için kısa bilgilendirme. Sınav yoktur.',
    body:'# PASS yöntemi\n- Pimi çek\n- Hortumu ateşin dibine yönelt\n- Tetiğe bas\n- Hortumu yelpaze gibi sağa sola hareket ettir\n\nSöndürücü kullanıldıktan sonra mutlaka İSG birimine bildirilir.',
    files:[],createdAt:iso(-60),updatedAt:iso(-60)},
  {id:'t-kalib',title:'Kalibrasyon Kayıtlarının Tutulması',category:'Kalite',status:'draft',audience:'assigned',
    description:'Hazırlanıyor.',body:'',files:[],createdAt:iso(-2),updatedAt:iso(-2)}
];
const exams=[
  {id:'e-kkd',trainingId:'t-kkd',title:'KKD ve İSG Değerlendirme Sınavı',passScore:70,timeLimitMin:10,maxAttempts:3,
    requireCompletion:true,shuffle:true,showAnswers:true,active:true,version:1,questions:[
      {id:'q1',text:'Baca platformunda çalışırken aşağıdakilerden hangisi zorunludur?',options:['Emniyet kemeri','Kulaklık','Reflektörlü yelek','Hiçbiri'],correct:0},
      {id:'q2',text:'Gaz dedektörü alarm verdiğinde ilk yapılması gereken nedir?',options:['Ölçüme devam etmek','Çalışmayı durdurup alanı terk etmek','Dedektörü kapatmak'],correct:1},
      {id:'q3',text:'Baret sahada yalnızca yüksekte çalışırken takılır.',options:['Doğru','Yanlış'],correct:1},
      {id:'q4',text:'Kimyasal numune alırken hangi eldiven kullanılmalıdır?',options:['Kumaş eldiven','Deri eldiven','Nitril eldiven'],correct:2}]},
  {id:'e-17025',trainingId:'t-17025',title:'17025 Farkındalık Sınavı',passScore:80,timeLimitMin:0,maxAttempts:2,
    requireCompletion:true,shuffle:true,showAnswers:false,active:true,version:1,questions:[
      {id:'q1',text:'Eğitim ve sınav kayıtlarını kim saklar?',options:['Saha sorumlusu','Kalite birimi','Muhasebe'],correct:1},
      {id:'q2',text:'Metoda uygun yapılamayan ölçümde ne yapılır?',options:['Sonuç yine raporlanır','Ölçüm durdurulur ve uygunsuzluk formu açılır','Müşteriye sorulur'],correct:1},
      {id:'q3',text:'Müşteri bilgileri tüm personelle paylaşılabilir.',options:['Doğru','Yanlış'],correct:1}]}
];
const assignments=[]; // {trainingId,userId,dueDate,assignedAt}
const progress=[];    // {userId,trainingId,viewCount,secondsSpent,videoPosition,firstViewedAt,lastViewedAt,completedAt}
const attempts=[];    // {id,examId,userId,examVersion,questions,answers,startedAt,deadlineAt,submittedAt,score,correctCount,total,passed}
const staff=['u-mehmet','u-zeynep','u-ali','u-elif','u-burak'];
staff.forEach(u=>assignments.push({trainingId:'t-kkd',userId:u,dueDate:dateOnly(10),assignedAt:iso(-12)}));
staff.forEach(u=>assignments.push({trainingId:'t-17025',userId:u,dueDate:dateOnly(20),assignedAt:iso(-9)}));
['u-mehmet','u-ali','u-burak'].forEach(u=>assignments.push({trainingId:'t-baca',userId:u,dueDate:dateOnly(-3),assignedAt:iso(-20)}));
const P=(userId,trainingId,views,minutes,first,last,done)=>progress.push({userId,trainingId,viewCount:views,secondsSpent:minutes*60,
  videoPosition:0,firstViewedAt:iso(first),lastViewedAt:iso(last),completedAt:done===null?null:iso(done)});
P('u-zeynep','t-kkd',3,26,-11,-8,-8);P('u-ali','t-kkd',2,19,-10,-7,-7);P('u-elif','t-kkd',1,6,-4,-4,null);P('u-burak','t-kkd',4,31,-11,-6,-6);
P('u-zeynep','t-17025',2,22,-8,-5,-5);P('u-elif','t-17025',1,14,-6,-6,-6);P('u-ali','t-17025',1,4,-2,-2,null);
P('u-mehmet','t-baca',2,11,-15,-14,-14);P('u-ali','t-baca',1,3,-5,-5,null);
P('u-zeynep','t-yangin',1,4,-30,-30,-30);P('u-mehmet','t-yangin',1,3,-25,-25,-25);
const A=(examId,userId,day,answers)=>{
  const exam=exams.find(e=>e.id===examId);
  const qs=exam.questions.map(q=>({...q}));
  const correct=qs.filter(q=>answers[q.id]===q.correct).length;
  const score=Math.round(correct/qs.length*100);
  attempts.push({id:uid(),examId,userId,examVersion:1,questions:qs,answers,startedAt:iso(day-0.01),deadlineAt:null,
    submittedAt:iso(day),score,correctCount:correct,total:qs.length,passed:score>=exam.passScore});
};
A('e-kkd','u-zeynep',-8,{q1:0,q2:1,q3:1,q4:2});
A('e-kkd','u-ali',-7,{q1:0,q2:0,q3:0,q4:2});A('e-kkd','u-ali',-6.5,{q1:0,q2:1,q3:1,q4:1});
A('e-kkd','u-burak',-6,{q1:0,q2:1,q3:0,q4:2});
A('e-17025','u-zeynep',-5,{q1:1,q2:1,q3:1});A('e-17025','u-elif',-6,{q1:1,q2:0,q3:1});

const methods=defaultMethods.map(m=>({...m,version:1,updated_at:iso(-90)}));
const fieldSessions=[];

// ---------------- Oturum (rol, adres çubuğundaki #rol ile korunur) ----------------
const ROLE_USERS={calisan:'u-mehmet',kalite:'u-kalite',yonetici:'u-admin'};
let currentId=ROLE_USERS[(location.hash||'').slice(1)]||null;
export const demoUsers=ROLE_USERS;
export function setDemoUser(id){currentId=id;}
const me=()=>users.find(u=>u.id===currentId&&u.active);
const isManager=u=>u?.role==='admin'||u?.role==='quality';
const need=()=>{const u=me();if(!u)fail(401,'Oturum gerekli.');return u;};
const needManager=()=>{const u=need();if(!isManager(u))fail(403,'Kalite veya yönetici yetkisi gerekiyor.');return u;};

// ---------------- Yardımcılar (sunucu mantığının aynısı) ----------------
const assigned=(t,u)=>assignments.find(a=>a.trainingId===t&&a.userId===u);
const prog=(u,t)=>progress.find(p=>p.userId===u&&p.trainingId===t);
const examOf=(t,activeOnly)=>exams.find(e=>e.trainingId===t&&(!activeOnly||e.active));
const userAttempts=(e,u)=>attempts.filter(a=>a.examId===e&&a.userId===u).sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
function canView(u,t){
  if(!t)return false;if(isManager(u))return true;
  return t.status==='published'&&(t.audience==='all'||!!assigned(t.id,u.id));
}
function statusOf(u,t){
  const p=prog(u,t.id);const a=assigned(t.id,u);const e=examOf(t.id,true);
  const sub=e?userAttempts(e.id,u).filter(x=>x.submittedAt):[];
  const passed=sub.some(x=>x.passed);
  const done=!!p?.completedAt;const examOk=!e||passed;
  let status='not_started';if(p?.firstViewedAt)status='in_progress';if(done)status=examOk?'completed':'exam_pending';
  const overdue=!!a?.dueDate&&a.dueDate<today()&&!(done&&examOk);
  return {status,overdue,p,a,e,sub,passed,best:sub.length?Math.max(...sub.map(x=>x.score)):null};
}
function closeExpired(a){
  if(!a.submittedAt&&a.deadlineAt&&Date.now()>a.deadlineAt+60000)grade(a,a.answers);
  return a;
}
function grade(a,answers){
  const exam=exams.find(e=>e.id===a.examId);
  const clean={};let correct=0;
  for(const q of a.questions){const v=answers?.[q.id];
    if(Number.isInteger(v)&&v>=0&&v<q.options.length){clean[q.id]=v;if(v===q.correct)correct++;}}
  a.answers=clean;a.submittedAt=new Date().toISOString();a.correctCount=correct;a.total=a.questions.length;
  a.score=a.total?Math.round(correct/a.total*100):0;a.passed=a.score>=exam.passScore;
}
const summary=a=>({id:a.id,startedAt:a.startedAt,submittedAt:a.submittedAt,score:a.score??null,correctCount:a.correctCount??null,
  total:a.total??null,passed:a.submittedAt?a.passed:null,deadlineAt:a.deadlineAt,examVersion:a.examVersion});
function attemptOut(a,u){
  const exam=exams.find(e=>e.id===a.examId);
  const reveal=isManager(u)||(a.submittedAt&&exam.showAnswers);
  return {...summary(a),questions:a.questions.map(q=>({id:q.id,text:q.text,options:q.options,
    ...(reveal?{correct:q.correct}:{}),...(a.submittedAt?{answer:a.answers[q.id]??null}:{})})),
    ...(a.submittedAt?{}:{savedAnswers:{...a.answers}})};
}
const publicExam=e=>e&&{id:e.id,title:e.title,passScore:e.passScore,timeLimitMin:e.timeLimitMin,maxAttempts:e.maxAttempts,
  requireCompletion:e.requireCompletion,questionCount:e.questions.length,active:e.active};
const fullExam=e=>e&&{...publicExam(e),shuffle:e.shuffle,showAnswers:e.showAnswers,version:e.version,questions:clone(e.questions)};
const fileOut=f=>({id:f.id,name:f.name,kind:f.kind,size:f.size,preview:f.preview||null,url:f.url});
const shuffle=list=>{const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};

function reportRows(filter){
  const rows=[];
  for(const u of users)for(const t of trainings){
    if(t.status==='archived'||!filter(u,t))continue;
    const a=assigned(t.id,u.id),p=prog(u.id,t.id);if(!a&&!p)continue;
    const s=statusOf(u.id,t);
    rows.push({userId:u.id,fullName:u.fullName,username:u.username,employeeNo:u.employeeNo,department:u.department,
      trainingId:t.id,title:t.title,category:t.category,assigned:!!a,dueDate:a?.dueDate||null,viewCount:p?.viewCount||0,
      secondsSpent:p?.secondsSpent||0,firstViewedAt:p?.firstViewedAt||null,lastViewedAt:p?.lastViewedAt||null,
      completedAt:p?.completedAt||null,hasExam:!!s.e,attemptCount:s.sub.length,bestScore:s.best,
      examPassed:s.e?s.passed:null,lastExamAt:s.sub[0]?.submittedAt||null,status:s.status,overdue:s.overdue});
  }
  return rows.sort((a,b)=>a.fullName.localeCompare(b.fullName,'tr')||a.title.localeCompare(b.title,'tr'));
}

// ---------------- Uç noktalar ----------------
const routes=[
  ['POST','/login',(b)=>{
    const u=users.find(x=>x.username===String(b?.username||'').trim().toLowerCase());
    if(!u||!u.active||!b?.password)fail(401,'Kullanıcı adı veya şifre hatalı. (Demo: listedeki bir kullanıcı adı ve herhangi bir şifre)');
    currentId=u.id;return {user:{...u}};}],
  ['POST','/logout',()=>{currentId=null;history.replaceState(null,'',location.pathname);return {ok:true};}],
  ['GET','/me',()=>({user:{...need()}})],
  ['GET','/overview',()=>{const u=need();
    const open=trainings.filter(t=>t.status==='published'&&(t.audience==='all'||assigned(t.id,u.id))&&!prog(u.id,t.id)?.completedAt).length;
    return {methods:methods.length,users:users.filter(x=>x.active).length,
      sessions:u.role==='admin'?fieldSessions.length:fieldSessions.filter(s=>s.user_id===u.id).length,trainingsOpen:open};}],
  ['GET','/methods',()=>{need();return {methods:clone(methods)};}],
  ['PUT','/methods/:id',(b,p)=>{const u=need();if(u.role!=='admin')fail(403,'Yönetici yetkisi gerekiyor.');
    const m=methods.find(x=>x.id===p.id);Object.assign(m,b,{version:m.version+1,updated_at:new Date().toISOString()});return {ok:true,version:m.version};}],
  ['POST','/methods',()=>fail(400,'Demo sürümünde yeni metot eklenmez.')],
  ['GET','/field-sessions',()=>{const u=need();
    return {sessions:clone(fieldSessions.filter(s=>u.role==='admin'||s.user_id===u.id))};}],
  ['POST','/field-sessions',(b)=>{const u=need();const m=methods.find(x=>x.id===b.methodId);const id=uid();const ts=new Date().toISOString();
    fieldSessions.unshift({id,method_id:m.id,method_snapshot:clone(m),user_id:u.id,owner_name:u.fullName,facility:b.facility,sampling_point:b.samplingPoint,
      status:'in_progress',checks:{},notes:'',created_at:ts,updated_at:ts});return {id};}],
  ['PATCH','/field-sessions/:id',(b,p)=>{const s=fieldSessions.find(x=>x.id===p.id);
    Object.assign(s,{checks:b.checks,notes:b.notes,status:b.status,updated_at:new Date().toISOString()});return {ok:true};}],
  ['GET','/users',()=>{needManager();return {users:clone(users).sort((a,b)=>a.fullName.localeCompare(b.fullName,'tr'))};}],
  ['POST','/users',(b)=>{const u=need();if(u.role!=='admin')fail(403,'Yönetici yetkisi gerekiyor.');
    if(!/^[a-z0-9_.-]{3,32}$/.test(b.username||'')||!b.fullName||String(b.password||'').length<10)
      fail(400,'Kullanıcı adı (3–32), ad soyad ve en az 10 karakterli şifre gerekli.');
    if(users.some(x=>x.username===b.username))fail(409,'Bu kayıt zaten mevcut.');
    const n={id:uid(),username:b.username,fullName:b.fullName,role:b.role,active:true,employeeNo:b.employeeNo||'',department:b.department||''};
    users.push(n);return {user:n};}],
  ['PATCH','/users/:id',(b,p)=>{const u=need();if(u.role!=='admin')fail(403,'Yönetici yetkisi gerekiyor.');
    const x=users.find(y=>y.id===p.id);
    for(const k of ['fullName','employeeNo','department','role','active'])if(b[k]!==undefined)x[k]=b[k];return {ok:true};}],

  ['GET','/trainings',()=>{const u=need();const manager=isManager(u);
    return {trainings:trainings.filter(t=>canView(u,t)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).map(t=>{
      const s=statusOf(u.id,t);const kinds=[...new Set(t.files.map(f=>f.kind))];
      return {id:t.id,title:t.title,description:t.description,category:t.category,audience:t.audience,publishStatus:t.status,
        updatedAt:t.updatedAt,fileCount:t.files.length,kinds,hasText:!!t.body.trim(),hasExam:!!s.e,assigned:!!s.a,
        dueDate:s.a?.dueDate||null,bestScore:s.best,examPassed:s.passed,completedAt:s.p?.completedAt||null,status:s.status,overdue:s.overdue,
        ...(manager?{assignedCount:assignments.filter(a=>a.trainingId===t.id).length,
          completedCount:progress.filter(p=>p.trainingId===t.id&&p.completedAt).length}:{})};})};}],
  ['GET','/trainings/:id',(b,p)=>{const u=need();const t=trainings.find(x=>x.id===p.id);
    if(!canView(u,t))fail(404,'Eğitim bulunamadı.');
    const manager=isManager(u);const e=examOf(t.id,false);const a=assigned(t.id,u.id);const pr=prog(u.id,t.id);
    return {training:{id:t.id,title:t.title,description:t.description,category:t.category,body:t.body,audience:t.audience,
      status:t.status,createdAt:t.createdAt,updatedAt:t.updatedAt,files:t.files.map(fileOut),
      progress:pr?{...pr}:null,assigned:!!a,dueDate:a?.dueDate||null,
      exam:manager?fullExam(e):(e?.active?publicExam(e):null),
      attempts:e?userAttempts(e.id,u.id).map(closeExpired).map(summary):[],
      ...(manager?{assignments:assignments.filter(x=>x.trainingId===t.id).map(x=>({userId:x.userId,dueDate:x.dueDate,assignedAt:x.assignedAt}))}:{})}};}],
  ['POST','/trainings',(b)=>{needManager();if(!String(b.title||'').trim())fail(400,'Eğitim başlığı gerekli.');
    const ts=new Date().toISOString();const t={id:uid(),title:b.title.trim(),description:b.description||'',category:b.category||'',
      body:b.body||'',audience:b.audience==='all'?'all':'assigned',status:b.status||'draft',files:[],createdAt:ts,updatedAt:ts};
    trainings.push(t);return {id:t.id};}],
  ['PUT','/trainings/:id',(b,p)=>{needManager();const t=trainings.find(x=>x.id===p.id);
    if(!String(b.title||'').trim())fail(400,'Eğitim başlığı gerekli.');
    Object.assign(t,{title:b.title.trim(),description:b.description||'',category:b.category||'',body:b.body||'',
      audience:b.audience==='all'?'all':'assigned',status:b.status,updatedAt:new Date().toISOString()});return {ok:true};}],
  ['PUT','/trainings/:id/assignments',(b,p)=>{const u=needManager();
    const keep=new Map(b.assignments.map(a=>[a.userId,a.dueDate||null]));
    for(let i=assignments.length-1;i>=0;i--){const a=assignments[i];
      if(a.trainingId!==p.id)continue;if(!keep.has(a.userId))assignments.splice(i,1);else{a.dueDate=keep.get(a.userId);keep.delete(a.userId);}}
    for(const [userId,dueDate] of keep)assignments.push({trainingId:p.id,userId,dueDate,assignedAt:new Date().toISOString(),by:u.id});
    return {ok:true};}],
  ['DELETE','/trainings/:id/files/:fid',(b,p)=>{needManager();const t=trainings.find(x=>x.id===p.id);
    t.files=t.files.filter(f=>f.id!==p.fid);return {ok:true};}],
  ['PATCH','/trainings/:id/files/order',(b,p)=>{needManager();const t=trainings.find(x=>x.id===p.id);
    t.files.sort((x,y)=>b.ids.indexOf(x.id)-b.ids.indexOf(y.id));return {ok:true};}],
  ['POST','/trainings/:id/files/:fid/preview',()=>fail(422,'Demo sürümünde belge dönüştürme yapılmaz.')],
  ['POST','/trainings/:id/progress',(b,p)=>{const u=need();const t=trainings.find(x=>x.id===p.id);
    if(!canView(u,t))fail(404,'Eğitim bulunamadı.');const ts=new Date().toISOString();
    let r=prog(u.id,t.id);if(!r){r={userId:u.id,trainingId:t.id,viewCount:0,secondsSpent:0,videoPosition:0,firstViewedAt:ts,lastViewedAt:ts,completedAt:null};progress.push(r);}
    if(b.open)r.viewCount++;r.secondsSpent+=Math.max(0,Math.min(120,Math.round(Number(b.seconds)||0)));
    r.videoPosition=Math.max(r.videoPosition,Number(b.position)||0);r.lastViewedAt=ts;if(b.complete===true&&!r.completedAt)r.completedAt=ts;
    return {progress:{...r}};}],
  ['PUT','/trainings/:id/exam',(b,p)=>{needManager();
    if(!Array.isArray(b.questions)||!b.questions.length)fail(400,'Sınavda en az 1 soru olmalı.');
    b.questions.forEach((q,i)=>{if(!String(q.text||'').trim()||q.options.length<2||q.options.some(o=>!String(o).trim()))
      fail(400,(i+1)+'. soru: soru metni ve 2-8 dolu seçenek gerekli.');});
    let e=examOf(p.id,false);const data={title:b.title,passScore:+b.passScore||70,timeLimitMin:+b.timeLimitMin||0,maxAttempts:+b.maxAttempts||0,
      requireCompletion:b.requireCompletion!==false,shuffle:b.shuffle!==false,showAnswers:b.showAnswers===true,active:b.active!==false,questions:clone(b.questions)};
    if(e)Object.assign(e,data,{version:e.version+1});else exams.push({id:uid(),trainingId:p.id,version:1,...data});return {ok:true};}],
  ['POST','/exams/:id/attempts',(b,p)=>{const u=need();const exam=exams.find(e=>e.id===p.id);
    const t=trainings.find(x=>x.id===exam?.trainingId);if(!exam||!canView(u,t))fail(404,'Sınav bulunamadı.');
    if(!exam.active)fail(409,'Bu sınav şu anda kapalı.');
    const list=userAttempts(exam.id,u.id).map(closeExpired);const open=list.find(a=>!a.submittedAt);
    if(open)return {attempt:attemptOut(open,u)};
    if(exam.maxAttempts&&list.length>=exam.maxAttempts)fail(409,'Deneme hakkınız doldu. Kalite birimiyle görüşün.');
    if(list.some(a=>a.passed))fail(409,'Bu sınavı zaten geçtiniz.');
    if(exam.requireCompletion&&!isManager(u)&&!prog(u.id,t.id)?.completedAt)fail(409,'Sınava girmeden önce eğitimi tamamlayın.');
    const qs=(exam.shuffle?shuffle(exam.questions):exam.questions).map(q=>{
      const order=exam.shuffle?shuffle(q.options.map((_,i)=>i)):q.options.map((_,i)=>i);
      return {id:q.id,text:q.text,options:order.map(i=>q.options[i]),correct:order.indexOf(q.correct)};});
    const a={id:uid(),examId:exam.id,userId:u.id,examVersion:exam.version,questions:qs,answers:{},startedAt:new Date().toISOString(),
      deadlineAt:exam.timeLimitMin?Date.now()+exam.timeLimitMin*60000:null,submittedAt:null};
    attempts.push(a);return {attempt:attemptOut(a,u)};}],
  ['GET','/attempts/:id',(b,p)=>{const u=need();const a=attempts.find(x=>x.id===p.id);
    if(!a||(a.userId!==u.id&&!isManager(u)))fail(404,'Sınav denemesi bulunamadı.');return {attempt:attemptOut(closeExpired(a),u)};}],
  ['PATCH','/attempts/:id',(b,p)=>{const u=need();const a=attempts.find(x=>x.id===p.id);
    if(!a||a.userId!==u.id)fail(404,'Sınav denemesi bulunamadı.');if(a.submittedAt)fail(409,'Sınav zaten gönderildi.');
    a.answers={...b.answers};return {ok:true};}],
  ['POST','/attempts/:id/submit',(b,p)=>{const u=need();const a=attempts.find(x=>x.id===p.id);
    if(!a||a.userId!==u.id)fail(404,'Sınav denemesi bulunamadı.');if(a.submittedAt)fail(409,'Sınav zaten gönderildi veya süresi doldu.');
    grade(a,b.answers);return {attempt:attemptOut(a,u)};}],
  ['GET','/reports/employees',()=>{needManager();const rows=reportRows(()=>true);
    return {employees:users.map(u=>{const r=rows.filter(x=>x.userId===u.id);const scores=r.filter(x=>x.bestScore!==null).map(x=>x.bestScore);
      const last=r.flatMap(x=>[x.lastViewedAt,x.lastExamAt]).filter(Boolean).sort().pop()||null;
      return {id:u.id,username:u.username,fullName:u.fullName,employeeNo:u.employeeNo,department:u.department,role:u.role,active:u.active,
        assigned:r.filter(x=>x.assigned).length,completed:r.filter(x=>x.status==='completed').length,
        inProgress:r.filter(x=>x.status==='in_progress'||x.status==='exam_pending').length,notStarted:r.filter(x=>x.status==='not_started').length,
        overdue:r.filter(x=>x.overdue).length,examsPassed:r.filter(x=>x.hasExam&&x.attemptCount&&x.examPassed).length,
        examsFailed:r.filter(x=>x.hasExam&&x.attemptCount&&!x.examPassed).length,secondsSpent:r.reduce((n,x)=>n+x.secondsSpent,0),
        lastActivity:last,averageScore:scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):null};})};}],
  ['GET','/reports/employees/:id',(b,p)=>{needManager();const u=users.find(x=>x.id===p.id);
    return {employee:{...u},trainings:reportRows(x=>x.id===u.id),
      attempts:attempts.filter(a=>a.userId===u.id).sort((a,b)=>b.startedAt.localeCompare(a.startedAt)).map(a=>{
        const t=trainings.find(x=>x.id===exams.find(e=>e.id===a.examId).trainingId);
        return {...summary(a),trainingId:t.id,trainingTitle:t.title};})};}],
  ['GET','/reports/trainings/:id',(b,p)=>{needManager();const t=trainings.find(x=>x.id===p.id);
    return {training:{id:t.id,title:t.title},rows:reportRows((u,x)=>x.id===t.id)};}]
];
function match(method,url){
  const path=url.split('?')[0];
  for(const [m,pattern,handler] of routes){
    if(m!==method)continue;
    const keys=[];const re=new RegExp('^'+pattern.replace(/:(\w+)/g,(_,k)=>{keys.push(k);return '([^/]+)';})+'$');
    const hit=path.match(re);if(hit)return {handler,params:Object.fromEntries(keys.map((k,i)=>[k,decodeURIComponent(hit[i+1])]))};
  }
  return null;
}
export async function api(url,options={}){
  const method=options.method||'GET';
  const body=typeof options.body==='string'?JSON.parse(options.body):options.body;
  // Gerçek sunucuda her tarayıcının kendi çerezi vardır; demoda isteği yapan kullanıcı çağrı anında sabitlenir.
  const caller=currentId;
  await new Promise(r=>setTimeout(r,120)); // gerçekçi kısa gecikme
  const route=match(method,url);
  if(!route)fail(404,'Demo: '+method+' '+url+' desteklenmiyor.');
  const active=currentId;currentId=caller;
  try{return clone(route.handler(body||{},route.params));}
  finally{if(currentId===caller)currentId=active;}
}

// ---------------- Tarayıcı yamaları ----------------
// Word önizlemesi DocHtml bileşeni tarafından fetch ile okunur.
const realFetch=window.fetch.bind(window);
window.fetch=(input,init)=>{
  const url=String(input?.url||input);
  if(/\/api\/files\/[^/]+\/preview$/.test(url))return Promise.resolve(new Response(DOC_HTML,{headers:{'content-type':'text/plain'}}));
  return realFetch(input,init);
};
// Dosya yükleme: dosya tarayıcıda okunur, sunucuya gönderilmez.
const KINDS={pdf:'pdf',mp4:'video',m4v:'video',webm:'video',mp3:'audio',png:'image',jpg:'image',jpeg:'image',webp:'image',
  docx:'office',doc:'office',odt:'office',rtf:'office',pptx:'office',ppt:'office',odp:'office',xlsx:'office',xls:'office',ods:'office'};
const RealXHR=window.XMLHttpRequest;
window.XMLHttpRequest=function(){
  const xhr={upload:{},status:0,responseText:'',headers:{},
    open(method,url){this.url=url;},setRequestHeader(){},
    send(file){
      const m=this.url.match(/\/trainings\/([^/]+)\/files\?name=(.*)$/);
      if(!m){const real=new RealXHR();return real.send(file);}
      const t=trainings.find(x=>x.id===m[1]);const name=decodeURIComponent(m[2]);
      const kind=KINDS[name.split('.').pop().toLowerCase()];
      let pct=0;const step=()=>{pct+=25;this.upload.onprogress?.({lengthComputable:true,loaded:pct,total:100});
        if(pct<100)return setTimeout(step,150);
        this.upload.onload?.();
        setTimeout(()=>{
          if(!kind){this.status=400;this.responseText=JSON.stringify({error:'Desteklenmeyen dosya türü.'});}
          else{const f={id:uid(),name,kind,size:file.size,url:URL.createObjectURL(file),preview:kind==='office'&&/\.docx$/i.test(name)?'html':null};
            t.files.push(f);t.updatedAt=new Date().toISOString();this.status=201;this.responseText=JSON.stringify({file:fileOut(f)});}
          this.onload?.();},kind==='office'?900:200);};
      setTimeout(step,100);
    }};
  return xhr;
};
// Korumalı çerçevede confirm/print çalışmayabilir; demo onayları kabul eder.
window.confirm=()=>true;
window.print=()=>{};
document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href]');
  if(a&&/\/api\/(reports\/export\.csv|files\/)/.test(a.getAttribute('href'))){
    e.preventDefault();
    const note=document.getElementById('demo-note');
    if(note){note.textContent='Demo: dosya indirme ve CSV dışa aktarma gerçek sürümde çalışır.';note.hidden=false;setTimeout(()=>{note.hidden=true;},3500);}
  }
},true);
