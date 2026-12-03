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
  {id:'u-burak',username:'burak.arslan',fullName:'Burak Arslan',role:'personnel',active:true,employeeNo:'S-103',department:'Saha'},
  {id:'u-selin',username:'selin.ozturk',fullName:'Selin Öztürk',role:'personnel',active:true,employeeNo:'R-301',department:''},
  {id:'u-can',username:'can.yildiz',fullName:'Can Yıldız',role:'personnel',active:true,employeeNo:'A-401',department:''}
];
// Birimler ve üyelikler (bir personel birden fazla birimde olabilir)
const units=[['un-lab','Laboratuvar'],['un-rap','Raporlama'],['un-ana','Analiz'],['un-emi','Numune Alımı – Emisyon'],['un-su','Numune Alımı – Su'],['un-isg','İSG']]
  .map(([id,name])=>({id,name,description:'',createdAt:new Date(Date.now()-120*86400000).toISOString()}));
const userUnitPairs=[['u-mehmet','un-emi'],['u-mehmet','un-isg'],['u-zeynep','un-lab'],['u-zeynep','un-ana'],['u-ali','un-emi'],['u-ali','un-su'],
  ['u-elif','un-lab'],['u-elif','un-rap'],['u-burak','un-su'],['u-burak','un-isg'],['u-selin','un-rap'],['u-can','un-ana'],['u-can','un-lab']];
const unitsOf=userId=>userUnitPairs.filter(p=>p[0]===userId).map(p=>units.find(u=>u.id===p[1])).filter(Boolean)
  .sort((a,b)=>a.name.localeCompare(b.name,'tr')).map(u=>({id:u.id,name:u.name}));
const withUnits=u=>({...u,units:unitsOf(u.id)});
const targets=[]; // {id,trainingId,unitId,allUsers,dueDate,assignedAt}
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
const assignments=[]; // {trainingId,userId,dueDate,assignedAt,cycle,cycleStartedAt,reason}
const history=[];     // önceki döngüler (tekrar atamada)
const progress=[];    // {userId,trainingId,viewCount,secondsSpent,videoPosition,firstViewedAt,lastViewedAt,completedAt}
const attempts=[];    // {id,examId,userId,examVersion,questions,answers,startedAt,deadlineAt,submittedAt,score,correctCount,total,passed}
const staff=['u-mehmet','u-zeynep','u-ali','u-elif','u-burak'];
const AS=(trainingId,userId,due,at,extra={})=>assignments.push({trainingId,userId,dueDate:dateOnly(due),assignedAt:iso(at),cycle:1,cycleStartedAt:null,reason:'',...extra});
staff.forEach(u=>AS('t-kkd',u,10,-12));
staff.forEach(u=>AS('t-17025',u,20,-9));
['u-mehmet','u-ali','u-burak'].forEach(u=>AS('t-baca',u,-3,-20));
const P=(userId,trainingId,views,minutes,first,last,done,percent=35)=>progress.push({userId,trainingId,viewCount:views,secondsSpent:minutes*60,
  videoPosition:0,firstViewedAt:iso(first),lastViewedAt:iso(last),completedAt:done===null?null:iso(done),percent:done===null?percent:100});
P('u-zeynep','t-kkd',3,26,-11,-8,-8);P('u-ali','t-kkd',2,19,-10,-7,-7);P('u-elif','t-kkd',1,6,-4,-4,null,45);P('u-burak','t-kkd',4,31,-11,-6,-6);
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

// Örnek tekrar eğitim: Burak KKD eğitimini geçmişti, sahada baret kullanmadığı görülünce tekrar atandı.
{const a=assignments.find(x=>x.trainingId==='t-kkd'&&x.userId==='u-burak');
  history.push({id:uid(),trainingId:'t-kkd',userId:'u-burak',cycle:1,assignedAt:iso(-12),dueDate:dateOnly(-2),reason:'',completedAt:iso(-6),
    viewCount:4,secondsSpent:31*60,bestScore:75,passed:true,closedAt:iso(-1),closedBy:'Ayşe Yılmaz',nextReason:'Sahada baret kullanılmadığı gözlendi'});
  Object.assign(a,{cycle:2,cycleStartedAt:iso(-1),assignedAt:iso(-1),dueDate:dateOnly(6),reason:'Sahada baret kullanılmadığı gözlendi'});
  const p=progress.findIndex(x=>x.trainingId==='t-kkd'&&x.userId==='u-burak');progress.splice(p,1);}
// Örnek metot eğitimi: K-01 metodu saha ekibine zorunlu kılındı.
{const m=methods[0];
  trainings.push({id:'t-k01',title:m.id+' · '+m.title+' — Metot Eğitimi',category:'Metot',status:'published',audience:'assigned',methodId:m.id,
    description:m.standard,body:'Bu eğitim, '+m.id+' metodunun uygulama adımlarını, kritik noktalarını ve durdurma koşullarını kapsar. Metot kartını sonuna kadar okuyun ve "Metodu okudum, anladım" ile onaylayın.',
    files:[],createdAt:iso(-4),updatedAt:iso(-4)});
  ['u-mehmet','u-ali','u-burak'].forEach(u=>AS('t-k01',u,5,-4,{reason:'Metot revize edildi'}));
  P('u-ali','t-k01',1,9,-3,-3,-3);}
// ENLAB doküman listesinden (Dahili Doküman Listeleri) farklı türlerden seçilmiş dokümanlar, ilgili birim/kişilere atanmış halde.
const enlabTargets=[];
const docPreviews={}; // dosya id -> sayfada gösterilecek HTML
{
  const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const mdHtml=md=>md.split('\n\n').map(b=>b.startsWith('# ')?'<h2>'+esc(b.slice(2))+'</h2>'
    :b.split('\n').every(l=>l.startsWith('- '))?'<ul>'+b.split('\n').map(l=>'<li>'+esc(l.slice(2))+'</li>').join('')+'</ul>':'<p>'+esc(b)+'</p>').join('');
  const D=(id,code,rev,date,type,title,scope,description,body,extra={})=>{
    const fid='f-'+id;
    docPreviews[fid]='<table><tbody><tr><th>Doküman No</th><td>'+code+'</td><th>Rev.</th><td>'+rev+'</td></tr><tr><th>Türü</th><td>'+type+'</td><th>Tarih</th><td>'+date+'</td></tr><tr><th>Kapsam</th><td colspan="3">'+scope+'</td></tr></tbody></table><h1>'+esc(title)+'</h1>'+mdHtml(body);
    trainings.push({id,title:code+' · '+title,category:type,status:'published',audience:extra.all?'all':'assigned',
      description:type+' · Rev.'+rev+' · '+date+' · '+scope+'. '+description,body,
      files:[{id:fid,name:code.replace(/[^\w.-]+/g,'')+'_Rev'+rev+'.docx',kind:'office',size:60000+((id.length*7919)%90000),preview:'html',url:'/files/'+fid}],
      createdAt:iso(extra.created??-14),updatedAt:iso(extra.created??-14)});
  };
  D('t-tl09','TL09','13','02.11.2026','Talimat','BACADA TOZ ÖRNEKLEMESİ STANDART İŞLETME TALİMATI','Emisyon ve İmisyon',
    'İzokinetik toz örneklemesinin saha uygulama adımları.',
    '# Amaç\nBaca gazında partikül madde (toz) örneklemesinin izokinetik koşullarda, tekrarlanabilir şekilde yapılması.\n\n# Ölçüm öncesi\n- Baca kesiti ölçülür, örnekleme noktaları hesaplanır\n- Filtreler önceden tartılmış ve kodlanmış olmalıdır\n- Sızdırmazlık testi yapılır ve föye yazılır\n\n# Ölçüm sırasında\n- İzokinetik oran %95–115 aralığında tutulur\n- Her noktada eşit süre örnekleme yapılır\n\n# Ölçüm sonrası\nFiltreler kapalı kapta laboratuvara teslim edilir, FR45 Emisyon Ölçüm Kayıtları Formu aynı gün doldurulur.',{created:-25});
  D('t-tl65','TL65','10','02.11.2026','Talimat','HAVUZ SULARINDAN NUMUNE ALMA VE SAKLAMA STANDART İŞLETME TALİMATI','Havuz Suyu',
    'Havuz suyu numunesinin alınması, korunması ve laboratuvara taşınması.',
    '# Numune alma\n- Numune havuz yüzeyinin 30 cm altından, giriş ağızlarından uzak noktadan alınır\n- Mikrobiyoloji için steril, tiyosülfatlı şişe kullanılır\n- Serbest klor ve pH yerinde ölçülür\n\n# Saklama ve taşıma\n- Numuneler 2–8 °C soğuk zincirde taşınır\n- Mikrobiyolojik numuneler en geç 24 saat içinde analize alınır\n\n# Kayıt\nFR107 Havuz Suyu Numune Alma Tutanağı eksiksiz doldurulur ve müşteriye imzalatılır.',{created:-18});
  D('t-tl326','TL326','00','16.11.2026','Talimat','SHİMADZU UV-1900İ UV SPEKTROFOTOMETRE KULLANMA VE BAKIM TALİMATI','Genel',
    'Yeni gelen spektrofotometrenin kullanım ve bakım kuralları.',
    '# Kullanım\n- Cihaz açıldıktan sonra en az 30 dakika ısınma beklenir\n- Her seride kör (blank) ile sıfırlama yapılır\n- Küvetler parmak izi bırakmadan, buzlu yüzünden tutulur\n\n# Günlük kontrol\n- Dalga boyu doğrulaması kontrol standardı ile yapılır\n- Sonuç kabul aralığı dışındaysa cihaz kullanılmaz, kaliteye bildirilir\n\n# Bakım\nKüvet bölmesi her gün, lamba saati ayda bir kontrol edilir ve cihaz kartına işlenir.',{created:-6});
  D('t-pr78','PR.7.8','00','12.01.2026','Prosedür','SONUÇLARIN RAPORLANMASI PROSEDÜRÜ','Kalite',
    'Deney raporlarının hazırlanması, kontrolü ve onayı.',
    '# Kapsam\nTüm deney ve ölçüm raporlarının hazırlanmasından müşteriye gönderilmesine kadar olan süreç.\n\n# Rapor içeriği\n- Rapor numarası, müşteri ve numune bilgileri\n- Kullanılan metot ve varsa sapmalar\n- Ölçüm belirsizliği (gerektiğinde)\n- Onaylayan yetkili personelin adı ve imzası\n\n# Kontrol\nHer rapor FR28 Rapor Kontrol Formu ile ikinci bir kişi tarafından kontrol edilir. Revize raporlar yeni numarayla yayımlanır, eski rapora atıf yapılır.',{created:-30});
  D('t-pr710','PR.7.10','00','12.01.2026','Prosedür','UYGUN OLMAYAN İŞ PROSEDÜRÜ','Kalite',
    'Tüm personel için: uygunsuzluk görüldüğünde ne yapılır?',
    '# Uygun olmayan iş nedir?\nMetoda, müşteri şartına veya yönetim sistemine uymayan her türlü laboratuvar ya da saha faaliyeti.\n\n# Ne yapılır?\n- İş durdurulur, gerekirse rapor yayımı bekletilir\n- FR24 Uygun Olmayan İş / Düzeltici Faaliyet Formu açılır\n- Teknik müdür ve kalite yöneticisi bilgilendirilir\n\n# Değerlendirme\nEtkinin büyüklüğü değerlendirilir; gerekiyorsa müşteri bilgilendirilir ve düzeltici faaliyet (PR.8.7) başlatılır.',{created:-35,all:true});
  D('t-fr142','FR142','04','05.01.2026','Form','TARAFSIZLIK VE GİZLİLİK BEYANI (PERSONEL)','2 Kapsam',
    'Yıllık yenilenen personel beyanı: okunup onaylanır.',
    '# Beyan\nLaboratuvarda yürüttüğüm tüm faaliyetlerde tarafsız davranacağımı, ticari, mali veya başka baskılardan etkilenmeyeceğimi beyan ederim.\n\n# Gizlilik\n- Müşteriye ait bilgi ve sonuçlar yalnızca yetkili kişilerle paylaşılır\n- Laboratuvardan ayrıldıktan sonra da gizlilik yükümlülüğü sürer\n\n# Çıkar çatışması\nTarafsızlığı etkileyebilecek her türlü ilişki kalite yöneticisine yazılı bildirilir.',{created:-40,all:true});
  D('t-gt10','GT10','05','29.07.2025','Görev Tanımları','NUMUNE ALMA SORUMLUSU GÖREV TANIMI','7 Kapsam',
    'Numune alma ekibinin yetki ve sorumlulukları.',
    '# Görevin amacı\nMüşteri tesislerinde numunenin metoda uygun alınması, korunması ve laboratuvara güvenle ulaştırılması.\n\n# Sorumluluklar\n- Numune alma planına uymak, sapmaları kayıt altına almak\n- Saha cihazlarının kontrol ve kalibrasyon durumunu teslim almadan önce kontrol etmek\n- Numune alma tutanaklarını eksiksiz doldurmak\n\n# Yetkiler\nGüvenli olmayan koşullarda numune almayı durdurmak ve teknik müdüre bildirmek.',{created:-28});
  D('t-gt1101','GT11-01','01','29.07.2025','Görev Tanımları','RAPORLAMA PERSONELİ GÖREV TANIMI','2 Kapsam',
    'Raporlama biriminin görev ve sorumlulukları.',
    '# Görevin amacı\nAnaliz ve ölçüm sonuçlarının doğru, eksiksiz ve zamanında rapora dönüştürülmesi.\n\n# Sorumluluklar\n- Ham verileri sisteme aktarmak ve hesaplamaları kontrol etmek\n- Raporu PR.7.8 Sonuçların Raporlanması Prosedürüne göre hazırlamak\n- Rapor listesini (LT09) güncel tutmak',{created:-22});
  D('t-kmvo14','KMVÖ14','09','24.07.2024','Metod Validasyon ve Ölçüm Belirsizliği Raporları','SU, ATIKSU, DENİZSUYU VE HAVUZSULARINDA pH TAYİNİ METOD VERİFİKASYON VE ÖLÇÜM BELİRSİZLİĞİ','7 Kapsam',
    'pH metodunun doğrulama çalışması ve belirsizlik bütçesi.',
    '# Doğrulama parametreleri\n- Tekrarlanabilirlik: aynı numunede 10 tekrar ölçüm\n- Tekrar üretilebilirlik: farklı analist ve farklı günlerde ölçüm\n- Doğruluk: sertifikalı tampon çözeltilerle geri kazanım\n\n# Belirsizlik kaynakları\n- Tampon çözelti sertifika belirsizliği\n- Sıcaklık etkisi\n- Cihaz çözünürlüğü ve tekrarlanabilirlik\n\n# Sonuç\nGenişletilmiş belirsizlik (k=2) rapora eklenir; analistler sonuç değerlendirmede bu değeri kullanır.',{created:-16});
  D('t-fr45','FR45','12','23.11.2026','Form','EMİSYON ÖLÇÜM KAYITLARI FORMU','Emisyon ve İmisyon',
    'Revize edilen form: yeni alanlar ve doldurma kuralları.',
    '# Neler değişti? (Rev.12)\n- Sızdırmazlık testi sonucu için ayrı alan eklendi\n- İzokinetik oran her nokta için ayrı yazılır\n- Ortam sıcaklığı ve basıncı zorunlu alan oldu\n\n# Doldurma kuralları\n- Form sahada, ölçüm sırasında doldurulur; sonradan tamamlanmaz\n- Silinti yapılmaz; hatalı kayıt tek çizgiyle çizilip paraf atılır',{created:-5});
  // Atamalar: birim kuralı + o birimdeki kişiler (son tarih ve atama günü, bugüne göre)
  const has=(t,u)=>assignments.some(a=>a.trainingId===t&&a.userId===u);
  const G=(trainingId,unitId,due,at)=>enlabTargets.push({id:'eg-'+trainingId+'-'+(unitId||'all'),trainingId,unitId,allUsers:!unitId,dueDate:dateOnly(due),assignedAt:iso(at)});
  const assignUnit=(trainingId,unitId,due,at)=>{G(trainingId,unitId,due,at);
    userUnitPairs.filter(p=>p[1]===unitId).forEach(([u])=>{if(!has(trainingId,u))AS(trainingId,u,due,at);});};
  assignUnit('t-tl09','un-emi',-2,-25);                       // Emisyon numune ekibi — süresi geçmiş
  assignUnit('t-fr45','un-emi',9,-5);
  assignUnit('t-tl65','un-su',4,-18);
  assignUnit('t-gt10','un-emi',12,-28);assignUnit('t-gt10','un-su',12,-28);
  assignUnit('t-tl326','un-ana',14,-6);assignUnit('t-tl326','un-lab',14,-6);
  assignUnit('t-kmvo14','un-ana',7,-16);
  assignUnit('t-pr78','un-rap',-4,-30);                      // Raporlama — Selin gecikti
  assignUnit('t-gt1101','un-rap',15,-22);
  G('t-pr710',null,18,-35);G('t-fr142',null,25,-40);          // Herkese
  staff.concat(['u-selin','u-can']).forEach(u=>{AS('t-pr710',u,18,-35);AS('t-fr142',u,25,-40);});
  // İlerleme kayıtları
  P('u-mehmet','t-tl09',3,24,-22,-12,-12);P('u-ali','t-tl09',1,5,-9,-9,null,30);
  P('u-mehmet','t-fr45',1,7,-3,-3,-3);P('u-ali','t-fr45',1,2,-1,-1,null,20);
  P('u-burak','t-tl65',2,13,-14,-10,-10);P('u-ali','t-tl65',1,6,-4,-4,null,55);
  P('u-mehmet','t-gt10',1,8,-20,-20,-20);P('u-burak','t-gt10',1,9,-19,-19,-19);P('u-ali','t-gt10',1,4,-11,-11,null,60);
  P('u-zeynep','t-tl326',2,17,-5,-2,-2);P('u-can','t-tl326',1,6,-3,-3,null,40);
  P('u-zeynep','t-kmvo14',2,21,-12,-9,-9);P('u-can','t-kmvo14',3,28,-14,-7,-7);
  P('u-elif','t-pr78',2,18,-25,-21,-21);P('u-selin','t-pr78',1,3,-10,-10,null,15);
  P('u-selin','t-gt1101',1,9,-18,-18,-18);P('u-elif','t-gt1101',1,5,-6,-6,null,70);
  P('u-zeynep','t-pr710',1,12,-30,-30,-30);P('u-mehmet','t-pr710',1,10,-28,-28,-28);P('u-elif','t-pr710',1,11,-26,-26,-26);
  P('u-can','t-pr710',1,9,-20,-20,-20);P('u-burak','t-pr710',1,4,-8,-8,null,40);
  ['u-mehmet','u-zeynep','u-ali','u-elif','u-can','u-selin'].forEach((u,i)=>P(u,'t-fr142',1,3,-38+i*3,-38+i*3,-38+i*3));
  // Sınavlar
  exams.push({id:'e-tl09',trainingId:'t-tl09',title:'TL09 Toz Örneklemesi Sınavı',passScore:70,timeLimitMin:10,maxAttempts:3,
    requireCompletion:true,shuffle:true,showAnswers:true,active:true,version:1,questions:[
      {id:'q1',text:'İzokinetik oran hangi aralıkta tutulmalıdır?',options:['%80–100','%95–115','%100–130'],correct:1},
      {id:'q2',text:'Ölçüm kayıtları hangi forma yazılır?',options:['FR45 Emisyon Ölçüm Kayıtları Formu','FR107 Havuz Suyu Tutanağı','FR24 Uygun Olmayan İş Formu'],correct:0},
      {id:'q3',text:'Sızdırmazlık testi ölçümden sonra yapılır, öncesinde gerek yoktur.',options:['Doğru','Yanlış'],correct:1}]},
    {id:'e-pr710',trainingId:'t-pr710',title:'Uygun Olmayan İş Sınavı',passScore:70,timeLimitMin:0,maxAttempts:2,
    requireCompletion:true,shuffle:true,showAnswers:false,active:true,version:1,questions:[
      {id:'q1',text:'Uygunsuzluk fark edildiğinde ilk adım nedir?',options:['İşe devam edip sonra bildirmek','İşi durdurup FR24 formunu açmak','Müşteriyi aramak'],correct:1},
      {id:'q2',text:'Düzeltici faaliyetler hangi prosedüre göre yürütülür?',options:['PR.8.7','PR.7.8','PR.6.4'],correct:0}]});
  A('e-tl09','u-mehmet',-12,{q1:1,q2:0,q3:1});
  A('e-pr710','u-zeynep',-30,{q1:1,q2:0});A('e-pr710','u-mehmet',-28,{q1:1,q2:1});A('e-pr710','u-mehmet',-27.5,{q1:1,q2:0});
  A('e-pr710','u-elif',-26,{q1:1,q2:0});A('e-pr710','u-can',-20,{q1:1,q2:0});
}
// Birim / herkes kuralları: KKD herkese, 17025 lab-analiz-raporlama birimlerine, baca talimatı emisyon numune birimine.
targets.push({id:'g1',trainingId:'t-kkd',unitId:null,allUsers:true,dueDate:dateOnly(10),assignedAt:iso(-12)},
  {id:'g2',trainingId:'t-17025',unitId:'un-lab',allUsers:false,dueDate:dateOnly(20),assignedAt:iso(-9)},
  {id:'g3',trainingId:'t-17025',unitId:'un-ana',allUsers:false,dueDate:dateOnly(20),assignedAt:iso(-9)},
  {id:'g4',trainingId:'t-17025',unitId:'un-rap',allUsers:false,dueDate:dateOnly(20),assignedAt:iso(-9)},
  {id:'g5',trainingId:'t-baca',unitId:'un-emi',allUsers:false,dueDate:dateOnly(-3),assignedAt:iso(-20)});
targets.push(...enlabTargets);
for(const a of assignments){
  if(a.trainingId==='t-kkd'||targets.some(t=>t.trainingId===a.trainingId&&t.allUsers))a.source='all';
  else{const g=targets.find(t=>t.trainingId===a.trainingId&&t.unitId&&userUnitPairs.some(p=>p[0]===a.userId&&p[1]===t.unitId));a.source=g?'unit:'+g.unitId:'';}
}
const fieldSessions=[];

// ---------------- Oturum (rol, adres çubuğundaki #rol ile korunur) ----------------
const ROLE_USERS={calisan:'u-burak',kalite:'u-kalite',yonetici:'u-admin'};
let currentId=ROLE_USERS[(location.hash||'').slice(1)]||null;
export const demoUsers=ROLE_USERS;
export function setDemoUser(id){currentId=id;}
const me=()=>users.find(u=>u.id===currentId&&u.active);
const isManager=u=>u?.role==='admin'||u?.role==='quality';
const need=()=>{const u=me();if(!u)fail(401,'Oturum gerekli.');return u;};
const needManager=()=>{const u=need();if(!isManager(u))fail(403,'Kalite veya yönetici yetkisi gerekiyor.');return u;};

// ---------------- Yardımcılar (sunucu mantığının aynısı) ----------------
const assigned=(t,u)=>assignments.find(a=>a.trainingId===t&&a.userId===u);
const cycleStart=(t,u)=>assigned(t,u)?.cycleStartedAt||'';
const prog=(u,t)=>progress.find(p=>p.userId===u&&p.trainingId===t);
const examOf=(t,activeOnly)=>exams.find(e=>e.trainingId===t&&(!activeOnly||e.active));
const userAttempts=(e,u)=>attempts.filter(a=>a.examId===e&&a.userId===u).sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
function canView(u,t){
  if(!t)return false;if(isManager(u))return true;
  return t.status==='published'&&(t.audience==='all'||!!assigned(t.id,u.id));
}
function statusOf(u,t){
  const p=prog(u,t.id);const a=assigned(t.id,u);const e=examOf(t.id,true);
  const sub=e?userAttempts(e.id,u).filter(x=>x.submittedAt&&x.startedAt>=cycleStart(t.id,u)):[];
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
    rows.push({userId:u.id,fullName:u.fullName,username:u.username,employeeNo:u.employeeNo,department:unitsOf(u.id).map(x=>x.name).join(', '),
      units:unitsOf(u.id).map(x=>x.name),source:a?.source||'',
      trainingId:t.id,title:t.title,category:t.category,assigned:!!a,dueDate:a?.dueDate||null,viewCount:p?.viewCount||0,
      secondsSpent:p?.secondsSpent||0,firstViewedAt:p?.firstViewedAt||null,lastViewedAt:p?.lastViewedAt||null,
      completedAt:p?.completedAt||null,percent:p?(p.completedAt?100:Math.round(p.percent||0)):null,hasExam:!!s.e,attemptCount:s.sub.length,bestScore:s.best,
      examPassed:s.e?s.passed:null,lastExamAt:s.sub[0]?.submittedAt||null,status:s.status,overdue:s.overdue,
      cycle:a?.cycle||null,assignReason:a?.reason||'',methodId:t.methodId||null});
  }
  return rows.sort((a,b)=>a.fullName.localeCompare(b.fullName,'tr')||a.title.localeCompare(b.title,'tr'));
}

// ---------------- İşlem kayıtları (yalnızca ekleme; silme/değiştirme yok) ----------------
const ua=navigator.userAgent;
const myDevice=(/Mobi|Android|iPhone/i.test(ua)?'Telefon':'Bilgisayar')+' · '+(/Edg\//.test(ua)?'Edge':/Chrome\//.test(ua)?'Chrome':/Firefox\//.test(ua)?'Firefox':/Safari\//.test(ua)?'Safari':'Tarayıcı');
const ipOf=id=>'10.0.1.'+(20+[...String(id||'x')].reduce((n,c)=>n+c.charCodeAt(0),0)%200);
const audit=[];const lastSeen={};
function log(action,{userId=currentId,detail='',at=new Date().toISOString(),ip,device}={}){
  audit.push({id:uid(),at,userId,action,detail,ip:ip||ipOf(userId),device:device||myDevice});
}
const titleOf=id=>trainings.find(t=>t.id===id)?.title||'';
const nameOf=id=>users.find(u=>u.id===id)?.fullName||'';
const unitName=id=>units.find(u=>u.id===id)?.name||'';
const AUDIT={
  'POST /exams/:id/attempts':(b,p)=>['exam.start',titleOf(exams.find(e=>e.id===p.id)?.trainingId)],
  'POST /attempts/:id/submit':(b,p,r)=>['exam.submit',titleOf(exams.find(e=>e.id===attempts.find(a=>a.id===p.id)?.examId)?.trainingId)+' · '+r.attempt.score+' puan · '+(r.attempt.passed?'geçti':'kaldı')],
  'POST /trainings/:id/assign':(b,p)=>[b.restart?'training.reassign':'training.assign',titleOf(p.id)+' → '+b.userIds.map(nameOf).join(', ')+(b.reason?' · '+b.reason:'')],
  'PUT /trainings/:id/assignments':(b,p)=>['training.assign',titleOf(p.id)+' → '+b.assignments.length+' kişi'],
  'POST /trainings/:id/targets':(b,p)=>['training.target',titleOf(p.id)+' → '+[b.all&&'Herkes',...(b.unitIds||[]).map(unitName)].filter(Boolean).join(', ')],
  'DELETE /trainings/:id/targets/:tid':(b,p)=>['training.target.delete',titleOf(p.id)],
  'POST /methods/:id/require':(b,p)=>['method.require',p.id+' → '+b.userIds.map(nameOf).join(', ')],
  'POST /trainings':(b)=>['training.create',b.title],
  'PUT /trainings/:id':(b)=>['training.update',b.title+' · '+({draft:'taslak',published:'yayında',archived:'arşiv'}[b.status]||'')],
  'PUT /trainings/:id/exam':(b,p)=>['exam.save',titleOf(p.id)+' · '+b.questions.length+' soru'],
  'DELETE /trainings/:id/files/:fid':(b,p)=>['file.delete',titleOf(p.id)],
  'POST /users':(b)=>['user.create',b.fullName+' (@'+b.username+')'],
  'PATCH /users/:id':(b,p)=>['user.update',nameOf(p.id)+(b.password?' · şifre değişti':'')+(b.active===false?' · hesap kapatıldı':b.active===true?' · hesap açıldı':'')],
  'POST /units':(b)=>['unit.create',b.name],
  'PATCH /units/:id':(b)=>['unit.update',b.name],
  'DELETE /units/:id':(b,p)=>['unit.delete',''],
  'PUT /units/:id/members':(b,p)=>['unit.members',unitName(p.id)+' · '+b.userIds.length+' üye'],
  'POST /methods':(b)=>['method.create',b.id+' · '+b.title],
  'PUT /methods/:id':(b,p)=>['method.update',p.id]
};

// ---------------- Uç noktalar ----------------
const routes=[
  ['POST','/login',(b)=>{
    const u=users.find(x=>x.username===String(b?.username||'').trim().toLowerCase());
    if(!u||!u.active||!b?.password){log('login.failed',{userId:u?.id||null,detail:'Kullanıcı adı: '+String(b?.username||'').slice(0,40)});
      fail(401,'Kullanıcı adı veya şifre hatalı. (Demo: listedeki bir kullanıcı adı ve herhangi bir şifre)');}
    currentId=u.id;log('login',{userId:u.id});return {user:withUnits(u)};}],
  ['POST','/logout',()=>{if(currentId)log('logout');delete lastSeen[currentId];currentId=null;history.replaceState(null,'',location.pathname);return {ok:true};}],
  ['GET','/me',()=>({user:withUnits(need())})],
  ['GET','/overview',()=>{const u=need();
    const open=trainings.filter(t=>t.status==='published'&&(t.audience==='all'||assigned(t.id,u.id))&&!prog(u.id,t.id)?.completedAt).length;
    return {methods:methods.length,users:users.filter(x=>x.active).length,
      sessions:u.role==='admin'?fieldSessions.length:fieldSessions.filter(s=>s.user_id===u.id).length,trainingsOpen:open};}],
  ['GET','/methods',()=>{need();return {methods:clone(methods)};}],
  ['PUT','/methods/:id',(b,p)=>{needManager();
    const m=methods.find(x=>x.id===p.id);Object.assign(m,b,{version:m.version+1,updated_at:new Date().toISOString()});return {ok:true,version:m.version};}],
  ['POST','/methods',(b)=>{needManager();const id=String(b.id||'').trim().toUpperCase();
    if(!/^[A-Z0-9_-]{3,40}$/.test(id)||!String(b.title||'').trim())fail(400,'Metot kodu, başlığı veya adımları geçersiz.');
    if(methods.some(m=>m.id===id))fail(409,'Bu kayıt zaten mevcut.');
    methods.push({...clone(b),id,version:1,updated_at:new Date().toISOString(),
      phases:b.phases.map((ph,i)=>({id:ph.id||'p'+(i+1),title:ph.title,items:ph.items.filter(Boolean)}))});return {ok:true};}],
  ['POST','/methods/:id/require',(b,p)=>{const u=needManager();const m=methods.find(x=>x.id===p.id);
    if(!b.userIds?.length)fail(400,'Personel seçin.');
    let t=trainings.find(x=>x.methodId===m.id&&x.status!=='archived');let createdTraining=false;
    if(!t){const ts=new Date().toISOString();t={id:uid(),title:m.id+' · '+m.title+' — Metot Eğitimi',category:'Metot',status:'published',audience:'assigned',
      methodId:m.id,description:m.standard,body:'Bu eğitim, '+m.id+' metodunun uygulama adımlarını, kritik noktalarını ve durdurma koşullarını kapsar. Metot kartını sonuna kadar okuyun ve "Metodu okudum, anladım" ile onaylayın.',
      files:[],createdAt:ts,updatedAt:ts};trainings.push(t);createdTraining=true;}
    const r=assignUsers(t.id,b.userIds,{dueDate:b.dueDate||null,reason:b.reason||'Metot zorunlu kılındı',restart:true},u);
    return {ok:true,trainingId:t.id,createdTraining,...r};}],
  ['GET','/field-sessions',()=>{const u=need();
    return {sessions:clone(fieldSessions.filter(s=>u.role==='admin'||s.user_id===u.id))};}],
  ['POST','/field-sessions',(b)=>{const u=need();const m=methods.find(x=>x.id===b.methodId);const id=uid();const ts=new Date().toISOString();
    fieldSessions.unshift({id,method_id:m.id,method_snapshot:clone(m),user_id:u.id,owner_name:u.fullName,facility:b.facility,sampling_point:b.samplingPoint,
      status:'in_progress',checks:{},notes:'',created_at:ts,updated_at:ts});return {id};}],
  ['PATCH','/field-sessions/:id',(b,p)=>{const s=fieldSessions.find(x=>x.id===p.id);
    Object.assign(s,{checks:b.checks,notes:b.notes,status:b.status,updated_at:new Date().toISOString()});return {ok:true};}],
  ['GET','/users',()=>{needManager();return {users:users.map(withUnits).sort((a,b)=>a.fullName.localeCompare(b.fullName,'tr'))};}],
  ['POST','/users',(b)=>{const u=need();if(u.role!=='admin')fail(403,'Yönetici yetkisi gerekiyor.');
    if(!/^[a-z0-9_.-]{3,32}$/.test(b.username||'')||!b.fullName||String(b.password||'').length<10)
      fail(400,'Kullanıcı adı (3–32), ad soyad ve en az 10 karakterli şifre gerekli.');
    if(users.some(x=>x.username===b.username))fail(409,'Bu kayıt zaten mevcut.');
    const n={id:uid(),username:b.username,fullName:b.fullName,role:b.role,active:true,employeeNo:b.employeeNo||'',department:''};
    (b.unitIds||[]).forEach(id=>userUnitPairs.push([n.id,id]));
    users.push(n);applyTargets({userId:n.id});return {user:withUnits(n)};}],
  ['PATCH','/users/:id',(b,p)=>{const u=need();if(u.role!=='admin')fail(403,'Yönetici yetkisi gerekiyor.');
    const x=users.find(y=>y.id===p.id);
    for(const k of ['fullName','employeeNo','role','active'])if(b[k]!==undefined)x[k]=b[k];
    if(b.unitIds){for(let i=userUnitPairs.length-1;i>=0;i--)if(userUnitPairs[i][0]===x.id)userUnitPairs.splice(i,1);
      b.unitIds.forEach(id=>userUnitPairs.push([x.id,id]));applyTargets({userId:x.id});}
    return {ok:true};}],
  ['GET','/units',()=>{const u=need();const list=units.map(n=>({id:n.id,name:n.name,description:n.description,
      memberCount:membersOf({unitId:n.id}).length,trainingCount:targets.filter(g=>g.unitId===n.id).length,
      members:userUnitPairs.filter(p=>p[1]===n.id).map(p=>users.find(x=>x.id===p[0])).filter(x=>x?.active).map(x=>({id:x.id,fullName:x.fullName}))}))
      .sort((a,b)=>a.name.localeCompare(b.name,'tr'));
    return {units:isManager(u)?list:list.map(({id,name})=>({id,name}))};}],
  ['GET','/units/:id',(b,p)=>{needManager();const n=units.find(x=>x.id===p.id);if(!n)fail(404,'Birim bulunamadı.');
    const ids=userUnitPairs.filter(x=>x[1]===n.id).map(x=>x[0]);
    const rows=reportRows(u=>ids.includes(u.id)).filter(r=>r.assigned);
    return {unit:{id:n.id,name:n.name,description:n.description},
      members:ids.map(id=>users.find(x=>x.id===id)).filter(Boolean).sort((a,b)=>a.fullName.localeCompare(b.fullName,'tr')).map(m=>{const mine=rows.filter(r=>r.userId===m.id);
        return {id:m.id,fullName:m.fullName,username:m.username,employeeNo:m.employeeNo,role:m.role,active:m.active,units:unitsOf(m.id),
          assigned:mine.length,completed:mine.filter(r=>r.status==='completed').length,overdue:mine.filter(r=>r.overdue).length};}),
      trainings:targets.filter(g=>g.unitId===n.id).map(g=>{const t=trainings.find(x=>x.id===g.trainingId);const r=rows.filter(x=>x.trainingId===g.trainingId);
        return {targetId:g.id,trainingId:t.id,title:t.title,category:t.category,dueDate:g.dueDate,assignedAt:g.assignedAt,total:r.length,
          completed:r.filter(x=>x.status==='completed').length,overdue:r.filter(x=>x.overdue).length};})};}],
  ['POST','/units',(b)=>{needManager();const name=String(b.name||'').trim();if(!name)fail(400,'Birim adı gerekli.');
    if(units.some(u=>u.name.toLocaleLowerCase('tr-TR')===name.toLocaleLowerCase('tr-TR')))fail(409,'Bu kayıt zaten mevcut.');
    const n={id:uid(),name,description:String(b.description||''),createdAt:new Date().toISOString()};units.push(n);return {id:n.id};}],
  ['PATCH','/units/:id',(b,p)=>{needManager();const n=units.find(x=>x.id===p.id);const name=String(b.name||'').trim();if(!name)fail(400,'Birim adı gerekli.');
    n.name=name;n.description=String(b.description||'');return {ok:true};}],
  ['DELETE','/units/:id',(b,p)=>{needManager();const i=units.findIndex(x=>x.id===p.id);units.splice(i,1);
    for(let k=userUnitPairs.length-1;k>=0;k--)if(userUnitPairs[k][1]===p.id)userUnitPairs.splice(k,1);
    for(let k=targets.length-1;k>=0;k--)if(targets[k].unitId===p.id)targets.splice(k,1);return {ok:true};}],
  ['PUT','/units/:id/members',(b,p)=>{needManager();const before=new Set(userUnitPairs.filter(x=>x[1]===p.id).map(x=>x[0]));
    for(let k=userUnitPairs.length-1;k>=0;k--)if(userUnitPairs[k][1]===p.id)userUnitPairs.splice(k,1);
    let added=0;for(const id of new Set(b.userIds)){userUnitPairs.push([id,p.id]);if(!before.has(id))added+=applyTargets({userId:id});}
    return {ok:true,assignmentsAdded:added};}],
  ['POST','/trainings/:id/targets',(b,p)=>{const u=needManager();const t=trainings.find(x=>x.id===p.id);
    const unitIds=b.unitIds||[];if(!b.all&&!unitIds.length)fail(400,'Birim seçin veya "Herkes"i işaretleyin.');
    let added=0;
    for(const w of [...(b.all?[{unitId:null,allUsers:true}]:[]),...unitIds.map(id=>({unitId:id,allUsers:false}))]){
      let g=targets.find(x=>x.trainingId===t.id&&(w.allUsers?x.allUsers:x.unitId===w.unitId));
      if(g)g.dueDate=b.dueDate||null;else{g={id:uid(),trainingId:t.id,...w,dueDate:b.dueDate||null,assignedAt:new Date().toISOString(),by:u.id};targets.push(g);}
      added+=applyTargets({targetId:g.id});}
    if(t.status==='draft')t.status='published';
    return {ok:true,added,targets:targetsOut(t.id)};}],
  ['DELETE','/trainings/:id/targets/:tid',(b,p)=>{needManager();const i=targets.findIndex(x=>x.id===p.tid&&x.trainingId===p.id);
    if(i<0)fail(404,'Kural bulunamadı.');targets.splice(i,1);return {ok:true,targets:targetsOut(p.id)};}],

  ['GET','/trainings',()=>{const u=need();const manager=isManager(u);
    return {trainings:trainings.filter(t=>canView(u,t)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).map(t=>{
      const s=statusOf(u.id,t);const kinds=[...new Set(t.files.map(f=>f.kind))];
      return {id:t.id,title:t.title,description:t.description,category:t.category,audience:t.audience,publishStatus:t.status,
        updatedAt:t.updatedAt,fileCount:t.files.length,kinds,hasText:!!t.body.trim(),hasExam:!!s.e,assigned:!!s.a,
        dueDate:s.a?.dueDate||null,methodId:t.methodId||null,cycle:s.a?.cycle||null,assignReason:s.a?.reason||'',bestScore:s.best,examPassed:s.passed,completedAt:s.p?.completedAt||null,status:s.status,overdue:s.overdue,
        ...(manager?{assignedCount:assignments.filter(a=>a.trainingId===t.id).length,
          completedCount:progress.filter(p=>p.trainingId===t.id&&p.completedAt).length}:{})};})};}],
  ['GET','/trainings/:id',(b,p)=>{const u=need();const t=trainings.find(x=>x.id===p.id);
    if(!canView(u,t))fail(404,'Eğitim bulunamadı.');
    const manager=isManager(u);const e=examOf(t.id,false);const a=assigned(t.id,u.id);const pr=prog(u.id,t.id);
    return {training:{id:t.id,title:t.title,description:t.description,category:t.category,body:t.body,audience:t.audience,
      status:t.status,createdAt:t.createdAt,updatedAt:t.updatedAt,files:t.files.map(fileOut),
      progress:pr?{...pr}:null,assigned:!!a,dueDate:a?.dueDate||null,
      methodId:t.methodId||null,method:t.methodId?clone(methods.find(m=>m.id===t.methodId)):null,
      cycle:a?.cycle||null,assignReason:a?.reason||'',reassignedAt:a?.cycle>1?a.cycleStartedAt:null,
      exam:manager?fullExam(e):(e?.active?publicExam(e):null),
      attempts:e?userAttempts(e.id,u.id).filter(x=>x.startedAt>=cycleStart(t.id,u.id)).map(closeExpired).map(summary):[],
      ...(manager?{assignments:assignments.filter(x=>x.trainingId===t.id).map(x=>({userId:x.userId,dueDate:x.dueDate,assignedAt:x.assignedAt,cycle:x.cycle,source:x.source||''})),
        targets:targetsOut(t.id)}:{})}};}],
  ['POST','/trainings/:id/assign',(b,p)=>{const u=needManager();const t=trainings.find(x=>x.id===p.id);
    if(!b.userIds?.length)fail(400,'Personel seçin.');if(b.restart&&!String(b.reason||'').trim())fail(400,'Tekrar atama için gerekçe yazın.');
    if(t.status==='draft')t.status='published';
    return {ok:true,...assignUsers(t.id,b.userIds,{dueDate:b.dueDate||null,reason:String(b.reason||'').trim(),restart:b.restart===true},u)};}],
  ['POST','/trainings',(b)=>{needManager();if(!String(b.title||'').trim())fail(400,'Eğitim başlığı gerekli.');
    const ts=new Date().toISOString();const t={id:uid(),title:b.title.trim(),description:b.description||'',category:b.category||'',
      body:b.body||'',audience:b.audience==='all'?'all':'assigned',status:b.status||'draft',methodId:b.methodId||null,files:[],createdAt:ts,updatedAt:ts};
    trainings.push(t);return {id:t.id};}],
  ['PUT','/trainings/:id',(b,p)=>{needManager();const t=trainings.find(x=>x.id===p.id);
    if(!String(b.title||'').trim())fail(400,'Eğitim başlığı gerekli.');
    Object.assign(t,{title:b.title.trim(),description:b.description||'',category:b.category||'',body:b.body||'',
      audience:b.audience==='all'?'all':'assigned',status:b.status,methodId:b.methodId||null,updatedAt:new Date().toISOString()});return {ok:true};}],
  ['PUT','/trainings/:id/assignments',(b,p)=>{const u=needManager();
    const keep=new Map(b.assignments.map(a=>[a.userId,a.dueDate||null]));
    for(let i=assignments.length-1;i>=0;i--){const a=assignments[i];
      if(a.trainingId!==p.id)continue;if(!keep.has(a.userId))assignments.splice(i,1);else{a.dueDate=keep.get(a.userId);keep.delete(a.userId);}}
    for(const [userId,dueDate] of keep)assignments.push({trainingId:p.id,userId,dueDate,assignedAt:new Date().toISOString(),by:u.id,cycle:1,cycleStartedAt:null,reason:''});
    return {ok:true};}],
  ['DELETE','/trainings/:id/files/:fid',(b,p)=>{needManager();const t=trainings.find(x=>x.id===p.id);
    t.files=t.files.filter(f=>f.id!==p.fid);return {ok:true};}],
  ['PATCH','/trainings/:id/files/order',(b,p)=>{needManager();const t=trainings.find(x=>x.id===p.id);
    t.files.sort((x,y)=>b.ids.indexOf(x.id)-b.ids.indexOf(y.id));return {ok:true};}],
  ['POST','/trainings/:id/files/:fid/preview',()=>fail(422,'Demo sürümünde belge dönüştürme yapılmaz.')],
  ['POST','/trainings/:id/progress',(b,p)=>{const u=need();const t=trainings.find(x=>x.id===p.id);
    if(!canView(u,t))fail(404,'Eğitim bulunamadı.');const ts=new Date().toISOString();
    let r=prog(u.id,t.id);if(!r){r={userId:u.id,trainingId:t.id,viewCount:0,secondsSpent:0,videoPosition:0,firstViewedAt:ts,lastViewedAt:ts,completedAt:null,percent:0};progress.push(r);}
    if(b.open){r.viewCount++;log('training.view',{detail:t.title});}
    if(b.complete===true&&!r.completedAt)log('training.complete',{detail:t.title});
    r.percent=Math.max(r.percent||0,Math.min(100,Math.round(Number(b.percent)||0)));if(b.complete===true)r.percent=100;r.secondsSpent+=Math.max(0,Math.min(120,Math.round(Number(b.seconds)||0)));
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
    const list=userAttempts(exam.id,u.id).filter(x=>x.startedAt>=cycleStart(t.id,u.id)).map(closeExpired);const open=list.find(a=>!a.submittedAt);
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
      return {id:u.id,username:u.username,fullName:u.fullName,employeeNo:u.employeeNo,department:'',units:unitsOf(u.id),role:u.role,active:u.active,
        assigned:r.filter(x=>x.assigned).length,completed:r.filter(x=>x.status==='completed').length,
        inProgress:r.filter(x=>x.status==='in_progress'||x.status==='exam_pending').length,notStarted:r.filter(x=>x.status==='not_started').length,
        overdue:r.filter(x=>x.overdue).length,examsPassed:r.filter(x=>x.hasExam&&x.attemptCount&&x.examPassed).length,
        examsFailed:r.filter(x=>x.hasExam&&x.attemptCount&&!x.examPassed).length,secondsSpent:r.reduce((n,x)=>n+x.secondsSpent,0),
        lastActivity:last,averageScore:scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):null};})};}],
  ['GET','/reports/employees/:id',(b,p)=>{needManager();const u=users.find(x=>x.id===p.id);
    return {employee:withUnits(u),trainings:reportRows(x=>x.id===u.id),
      history:history.filter(h=>h.userId===u.id).sort((a,b)=>b.closedAt.localeCompare(a.closedAt))
        .map(h=>({...h,title:trainings.find(t=>t.id===h.trainingId)?.title})),
      attempts:attempts.filter(a=>a.userId===u.id).sort((a,b)=>b.startedAt.localeCompare(a.startedAt)).map(a=>{
        const t=trainings.find(x=>x.id===exams.find(e=>e.id===a.examId).trainingId);
        return {...summary(a),trainingId:t.id,trainingTitle:t.title};})};}],
  ['GET','/reports/trainings/:id',(b,p)=>{needManager();const t=trainings.find(x=>x.id===p.id);
    return {training:{id:t.id,title:t.title},rows:reportRows((u,x)=>x.id===t.id)};}]
];
function membersOf(g){
  return g.allUsers?users.filter(u=>u.active&&u.role!=='admin').map(u=>u.id)
    :userUnitPairs.filter(p=>p[1]===g.unitId).map(p=>p[0]).filter(id=>users.find(u=>u.id===id)?.active);
}
function applyTargets({userId=null,targetId=null}={}){
  let added=0;
  for(const g of targets){
    if(targetId&&g.id!==targetId)continue;
    const t=trainings.find(x=>x.id===g.trainingId);if(!t||t.status==='archived')continue;
    for(const id of membersOf(g)){
      if(userId&&id!==userId)continue;
      if(assigned(t.id,id))continue;
      assignments.push({trainingId:t.id,userId:id,dueDate:g.dueDate,assignedAt:new Date().toISOString(),cycle:1,cycleStartedAt:null,reason:'',source:g.allUsers?'all':'unit:'+g.unitId});added++;
    }
  }
  return added;
}
const targetsOut=tid=>targets.filter(g=>g.trainingId===tid).map(g=>({id:g.id,unitId:g.unitId,allUsers:g.allUsers,dueDate:g.dueDate,assignedAt:g.assignedAt,
  unitName:units.find(u=>u.id===g.unitId)?.name||null,memberCount:membersOf(g).length})).sort((a,b)=>(b.allUsers-a.allUsers)||String(a.unitName).localeCompare(String(b.unitName),'tr'));
function assignUsers(trainingId,userIds,{dueDate,reason,restart},actor){
  const ts=new Date().toISOString();let created=0,restarted=0,updated=0;const t=trainings.find(x=>x.id===trainingId);const e=examOf(trainingId,true);
  for(const userId of userIds){
    const a=assigned(trainingId,userId);const pi=progress.findIndex(x=>x.userId===userId&&x.trainingId===trainingId);const pr=progress[pi];
    if(a&&!restart){a.dueDate=dueDate;if(reason)a.reason=reason;updated++;continue;}
    if(a||pr){const s=statusOf(userId,t);
      history.push({id:uid(),trainingId,userId,cycle:a?.cycle||0,assignedAt:a?.cycleStartedAt||a?.assignedAt||pr?.firstViewedAt||null,dueDate:a?.dueDate||null,
        reason:a?.reason||'',completedAt:pr?.completedAt||null,viewCount:pr?.viewCount||0,secondsSpent:pr?.secondsSpent||0,
        bestScore:s.best,passed:e&&s.sub.length?s.passed:null,closedAt:ts,closedBy:actor.fullName,nextReason:reason});
      if(pi>=0)progress.splice(pi,1);
      if(e)attempts.filter(x=>x.examId===e.id&&x.userId===userId&&!x.submittedAt).forEach(x=>grade(x,x.answers));}
    if(a){Object.assign(a,{cycle:a.cycle+1,cycleStartedAt:ts,assignedAt:ts,dueDate,reason});restarted++;}
    else{assignments.push({trainingId,userId,dueDate,assignedAt:ts,cycle:pr?2:1,cycleStartedAt:ts,reason,source:''});pr?restarted++:created++;}
  }
  return {created,restarted,updated};
}
function dashboard(){
  const u=need();const mine=reportRows(x=>x.id===u.id).filter(r=>r.assigned);
  const openAll=trainings.filter(t=>t.status==='published'&&t.audience==='all'&&!assigned(t.id,u.id)&&!prog(u.id,t.id)?.completedAt).length;
  const results=attempts.filter(a=>a.userId===u.id&&a.submittedAt).sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt)).slice(0,5).map(a=>{
    const t=trainings.find(x=>x.id===exams.find(e=>e.id===a.examId).trainingId);return {trainingId:t.id,title:t.title,score:a.score,passed:a.passed,submittedAt:a.submittedAt};});
  const out={me:{total:mine.length,completed:mine.filter(r=>r.status==='completed').length,overdue:mine.filter(r=>r.overdue).length,openAll,
    upcoming:mine.filter(r=>r.status!=='completed').sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999')).slice(0,6)
      .map(r=>({trainingId:r.trainingId,title:r.title,category:r.category,dueDate:r.dueDate,status:r.status,overdue:r.overdue,cycle:r.cycle,assignReason:r.assignReason,methodId:r.methodId})),
    results}};
  if(isManager(u)){
    const active=new Set(users.filter(x=>x.active&&x.role!=='admin').map(x=>x.id));
    const rows=reportRows(x=>active.has(x.id)).filter(r=>r.assigned);
    const tried=rows.filter(r=>r.hasExam&&r.attemptCount);const scored=rows.filter(r=>r.bestScore!==null);
    const depts=new Map();
    for(const r of rows)for(const d of (r.units.length?r.units:['Birimsiz'])){const x=depts.get(d)||{name:d,total:0,completed:0,overdue:0};x.total++;if(r.status==='completed')x.completed++;if(r.overdue)x.overdue++;depts.set(d,x);}
    const attention=[];
    for(const r of rows){const base={userId:r.userId,fullName:r.fullName,department:r.department,trainingId:r.trainingId,title:r.title,dueDate:r.dueDate};
      if(r.overdue)attention.push({...base,kind:'overdue',date:r.dueDate});
      else if(r.hasExam&&r.attemptCount&&!r.examPassed)attention.push({...base,kind:'failed',date:r.lastExamAt,score:r.bestScore});
      else if(r.status==='exam_pending')attention.push({...base,kind:'exam_pending',date:r.completedAt});}
    const order={overdue:0,failed:1,exam_pending:2};attention.sort((a,b)=>order[a.kind]-order[b.kind]||String(a.date).localeCompare(String(b.date)));
    const name=id=>users.find(x=>x.id===id)?.fullName;const title=id=>trainings.find(x=>x.id===id)?.title;
    const activity=[
      ...progress.filter(p=>p.completedAt).map(p=>({at:p.completedAt,kind:'complete',who:name(p.userId),title:title(p.trainingId),trainingId:p.trainingId})),
      ...attempts.filter(a=>a.submittedAt).map(a=>{const tid=exams.find(e=>e.id===a.examId).trainingId;return {at:a.submittedAt,kind:'exam',who:name(a.userId),title:title(tid),trainingId:tid,score:a.score,passed:a.passed};}),
      ...assignments.map(a=>({at:a.assignedAt,kind:a.cycle>1?'reassign':'assign',who:name(a.userId),title:title(a.trainingId),trainingId:a.trainingId,reason:a.reason}))
    ].filter(x=>x.at&&x.who&&x.title).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,12);
    out.quality={kpi:{people:active.size,assignments:rows.length,completed:rows.filter(r=>r.status==='completed').length,overdue:rows.filter(r=>r.overdue).length,
      passRate:tried.length?Math.round(tried.filter(r=>r.examPassed).length/tried.length*100):null,
      averageScore:scored.length?Math.round(scored.reduce((n,r)=>n+r.bestScore,0)/scored.length):null,
      retraining:rows.filter(r=>(r.cycle||1)>1&&r.status!=='completed').length,
      published:trainings.filter(t=>t.status==='published').length,drafts:trainings.filter(t=>t.status==='draft').length},
      units:[...depts.values()].sort((a,b)=>a.name.localeCompare(b.name,'tr')),attention:attention.slice(0,12),attentionTotal:attention.length,activity};
  }
  return out;
}
routes.push(['GET','/dashboard',()=>dashboard()]);
routes.push(['GET','/audit',(b,p)=>{needManager();return {events:audit.slice().sort((a,b)=>b.at.localeCompare(a.at)).map(e=>{const u=users.find(x=>x.id===e.userId);
  return {...e,fullName:u?.fullName||null,username:u?.username||null,role:u?.role||null};})};}]);
routes.push(['GET','/audit/online',()=>{needManager();const limit=Date.now()-15*60000;
  return {online:Object.entries(lastSeen).filter(([,at])=>Date.parse(at)>=limit).map(([id,at])=>{const u=users.find(x=>x.id===id);
    const lastLogin=audit.filter(e=>e.userId===id&&e.action==='login').sort((a,b)=>b.at.localeCompare(a.at))[0];
    return {userId:id,fullName:u.fullName,role:u.role,lastSeen:at,since:lastLogin?.at||at,ip:lastLogin?.ip||ipOf(id),device:lastLogin?.device||myDevice};})
    .sort((a,b)=>b.lastSeen.localeCompare(a.lastSeen))};}]);
// Örnek geçmiş kayıtlar: verilerden türetilir (girişler, okumalar, sınavlar, atamalar).
{
  const dev={'u-mehmet':'Telefon · Chrome','u-ali':'Telefon · Safari','u-burak':'Telefon · Chrome','u-zeynep':'Bilgisayar · Chrome','u-elif':'Bilgisayar · Edge',
    'u-kalite':'Bilgisayar · Chrome','u-admin':'Bilgisayar · Firefox','u-selin':'Bilgisayar · Chrome','u-can':'Telefon · Chrome'};
  const at=(d,m=0)=>new Date(Date.parse(d)+m*60000).toISOString();
  const seed=(action,userId,when,detail='')=>log(action,{userId,at:when,detail,device:dev[userId]});
  for(const p of progress){seed('login',p.userId,at(p.firstViewedAt,-3));seed('training.view',p.userId,p.firstViewedAt,titleOf(p.trainingId));
    if(p.completedAt)seed('training.complete',p.userId,p.completedAt,titleOf(p.trainingId));seed('logout',p.userId,at(p.lastViewedAt,9));}
  for(const a of attempts){const t=titleOf(exams.find(e=>e.id===a.examId).trainingId);seed('exam.start',a.userId,a.startedAt,t);
    seed('exam.submit',a.userId,a.submittedAt,t+' · '+a.score+' puan · '+(a.passed?'geçti':'kaldı'));}
  for(const a of assignments)if(Date.parse(a.assignedAt)<Date.now()-60000)seed(a.cycle>1?'training.reassign':'training.assign','u-kalite',a.assignedAt,titleOf(a.trainingId)+' → '+nameOf(a.userId)+(a.reason?' · '+a.reason:''));
  seed('login','u-kalite',at(new Date().toISOString(),-95));
  seed('login.failed','u-zeynep',at(new Date().toISOString(),-180),'Kullanıcı adı: zeynep.kaya');
  log('login.failed',{userId:null,at:at(new Date().toISOString(),-178),detail:'Kullanıcı adı: zkaya',device:'Bilgisayar · Chrome',ip:'85.105.44.12'});
  seed('login','u-zeynep',at(new Date().toISOString(),-176));
  seed('login','u-mehmet',at(new Date().toISOString(),-25));
  lastSeen['u-mehmet']=at(new Date().toISOString(),-4);lastSeen['u-zeynep']=at(new Date().toISOString(),-11);
  seed('report.export','u-kalite',at(new Date().toISOString(),-60),'Eğitim raporu (CSV)');
}
applyTargets(); // yeni personele (Selin, Can) kuralları uygula
function match(method,url){
  const path=url.split('?')[0];
  for(const [m,pattern,handler] of routes){
    if(m!==method)continue;
    const keys=[];const re=new RegExp('^'+pattern.replace(/:(\w+)/g,(_,k)=>{keys.push(k);return '([^/]+)';})+'$');
    const hit=path.match(re);if(hit)return {pattern,handler,params:Object.fromEntries(keys.map((k,i)=>[k,decodeURIComponent(hit[i+1])]))};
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
  try{
    if(caller)lastSeen[caller]=new Date().toISOString();
    const result=route.handler(body||{},route.params);
    const rule=AUDIT[method+' '+route.pattern];
    if(rule){const r=rule(body||{},route.params,result);if(r)log(r[0],{detail:r[1]});}
    return clone(result);
  }
  finally{if(currentId===caller)currentId=active;}
}

// ---------------- Tarayıcı yamaları ----------------
// Word önizlemesi DocHtml bileşeni tarafından fetch ile okunur.
const realFetch=window.fetch.bind(window);
window.fetch=(input,init)=>{
  const url=String(input?.url||input);
  if(/\/api\/files\/[^/]+\/preview$/.test(url))return Promise.resolve(new Response(docPreviews[url.split('/').slice(-2)[0]]||DOC_HTML,{headers:{'content-type':'text/plain'}}));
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
            t.files.push(f);t.updatedAt=new Date().toISOString();log('file.add',{detail:t.title+' · '+name});this.status=201;this.responseText=JSON.stringify({file:fileOut(f)});}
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
  if(a&&/\/api\/(reports\/export\.csv|audit\/export\.csv|files\/)/.test(a.getAttribute('href'))){
    e.preventDefault();
    if(/export\.csv/.test(a.getAttribute('href'))&&currentId)log('report.export',{detail:/audit/.test(a.getAttribute('href'))?'İşlem kayıtları (CSV)':'Eğitim raporu (CSV)'});
    const note=document.getElementById('demo-note');
    if(note){note.textContent='Demo: dosya indirme ve CSV dışa aktarma gerçek sürümde çalışır.';note.hidden=false;setTimeout(()=>{note.hidden=true;},3500);}
  }
},true);
