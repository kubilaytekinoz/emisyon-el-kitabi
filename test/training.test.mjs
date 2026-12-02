import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';

async function startServer(directory){
  const port=45000+Math.floor(Math.random()*10000);
  const base='http://127.0.0.1:'+port;
  const server=spawn(process.execPath,['server/index.mjs'],{
    cwd:process.cwd(),
    env:{...process.env,NODE_ENV:'development',PORT:String(port),
      DATABASE_PATH:join(directory,'labcore.sqlite'),UPLOAD_DIR:join(directory,'uploads'),MAX_UPLOAD_MB:'1',SOFFICE_PATH:'none',
      ADMIN_USERNAME:'admin',ADMIN_PASSWORD:'test-strong-admin-password',APP_ORIGIN:'http://localhost:5173'},
    stdio:['ignore','pipe','pipe']
  });
  let logs='';
  server.stdout.on('data',d=>{logs+=d;});
  server.stderr.on('data',d=>{logs+=d;});
  for(let i=0;i<100;i++){
    if(server.exitCode!==null)break;
    try{if((await fetch(base+'/rehber/api/health')).ok)return {server,base,logs:()=>logs};}catch{}
    await new Promise(r=>setTimeout(r,100));
  }
  server.kill();
  throw new Error('API did not start: '+logs);
}

test('Eğitim ve sınav: eski şema taşıma, atama, dosya, ilerleme, sınav, rapor',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'labcore-training-'));
  // Eski sürüm şemasıyla (quality rolü yok) bir veritabanı hazırla; taşımanın veriyi koruduğunu doğrula.
  const old=new Database(join(directory,'labcore.sqlite'));
  old.exec(`CREATE TABLE users (id TEXT PRIMARY KEY,username TEXT NOT NULL UNIQUE,full_name TEXT NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('admin','personnel')),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at TEXT NOT NULL);
    CREATE TABLE auth_sessions (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL);
    INSERT INTO users VALUES('u-admin','admin','Eski Yönetici','$2a$12$wTZZz8Irp5WraU4yRhWWOuNyB/DX4pqrdgOJR2MXVIpq/B.fxnRl6','admin',1,'2025-01-01T00:00:00Z');`);
  old.close();
  const {server,base,logs}=await startServer(directory);
  const request=async(method,url,body,cookie,headers={})=>{
    const raw=body instanceof Uint8Array;
    const response=await fetch(base+'/rehber/api'+url,{method,
      headers:{...(body&&!raw?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{}),...headers},
      ...(body?{body:raw?body:JSON.stringify(body)}:{})});
    const type=response.headers.get('content-type')||'';
    const data=type.includes('json')?await response.json():await response.text();
    return {status:response.status,data,cookie:response.headers.get('set-cookie'),headers:response.headers};
  };
  const login=async(username,password)=>{
    const r=await request('POST','/login',{username,password});
    assert.equal(r.status,200,JSON.stringify(r.data));
    return r.cookie.split(';')[0];
  };
  try{
    const db=new Database(join(directory,'labcore.sqlite'),{readonly:true});
    assert.equal(db.prepare('SELECT full_name FROM users WHERE id=?').get('u-admin').full_name,'Eski Yönetici');
    assert.match(db.prepare("SELECT sql FROM sqlite_master WHERE name='users'").get().sql,/quality/);
    db.close();
    // Eski admin şifresini bilmiyoruz; testte doğrudan yeni şifre atamak için veritabanını güncelle.
    const w=new Database(join(directory,'labcore.sqlite'));
    w.prepare('UPDATE users SET password_hash=? WHERE id=?').run((await import('bcryptjs')).default.hashSync('test-strong-admin-password',4),'u-admin');
    w.close();
    const admin=await login('admin','test-strong-admin-password');

    const mk=(username,role,extra={})=>request('POST','/users',{username,fullName:username.toUpperCase(),
      password:'test-password-123',role,...extra},admin);
    assert.equal((await mk('kalite','quality')).status,201);
    const p1=(await mk('personel1','personnel',{employeeNo:'S-001',department:'Saha'})).data.user;
    assert.equal(p1.employeeNo,'S-001');
    const p2=(await mk('personel2','personnel')).data.user;
    const quality=await login('kalite','test-password-123');
    const staff=await login('personel1','test-password-123');
    const other=await login('personel2','test-password-123');

    // Kalite eğitim oluşturur; personel yönetemez.
    assert.equal((await request('POST','/trainings',{title:'X'},staff)).status,403);
    const created=await request('POST','/trainings',{title:'İSG Temel Eğitimi',category:'İSG',
      description:'Yıllık zorunlu eğitim',body:'Kişisel koruyucu donanım kuralları...',status:'published',audience:'assigned'},quality);
    assert.equal(created.status,201,JSON.stringify(created.data));
    const tid=created.data.id;

    // Dosya yükleme: tür ve boyut kontrolü
    const pdf=new TextEncoder().encode('%PDF-1.4 test');
    assert.equal((await request('POST','/trainings/'+tid+'/files?name=virus.exe',pdf,quality,{'content-type':'application/octet-stream'})).status,400);
    assert.equal((await request('POST','/trainings/'+tid+'/files?name=big.pdf',new Uint8Array(2*1024*1024),quality,{'content-type':'application/octet-stream'})).status,413);
    const up=await request('POST','/trainings/'+tid+'/files?name=sunum.pdf',pdf,quality,{'content-type':'application/octet-stream'});
    assert.equal(up.status,201,JSON.stringify(up.data));
    const fileId=up.data.file.id;
    // Word belgesi: LibreOffice olmadan da sayfa içi görünüm (HTML) üretilir, orijinali indirme olarak kalır.
    const docx=new Uint8Array(readFileSync('test/fixtures/ornek-talimat.docx'));
    const word=await request('POST','/trainings/'+tid+'/files?name=talimat.docx',docx,quality,{'content-type':'application/octet-stream'});
    assert.equal(word.status,201,JSON.stringify(word.data));
    assert.equal(word.data.file.kind,'office');
    assert.equal(word.data.file.preview,'html');

    // Atanmamış personel göremez
    assert.equal((await request('GET','/trainings/'+tid,null,staff)).status,404);
    assert.equal((await request('GET','/files/'+fileId,null,staff)).status,404);
    assert.equal((await request('GET','/users',null,quality)).status,200);
    const assign=await request('PUT','/trainings/'+tid+'/assignments',{assignments:[{userId:p1.id,dueDate:'2020-01-01'}]},quality);
    assert.equal(assign.status,200,JSON.stringify(assign.data));
    let list=(await request('GET','/trainings',null,staff)).data.trainings;
    assert.equal(list.length,1);
    assert.equal(list[0].overdue,true);
    assert.equal((await request('GET','/trainings',null,other)).data.trainings.length,0);
    assert.equal((await request('GET','/trainings?q=koruyucu',null,quality)).data.trainings.length,1);
    assert.equal((await request('GET','/trainings',null,quality)).data.trainings[0].publishStatus,'published');
    assert.equal((await request('GET','/trainings?q=yokboyle',null,quality)).data.trainings.length,0);
    const preview=await request('GET','/files/'+word.data.file.id+'/preview',null,staff);
    assert.equal(preview.status,200);
    assert.match(preview.headers.get('content-type'),/text\/plain/,'HTML önizleme doğrudan sayfa olarak sunulmamalı');
    assert.match(preview.data,/Baca Gazı Ölçüm Talimatı/);
    assert.match(preview.data,/<table/);
    assert.match((await request('GET','/files/'+word.data.file.id,null,staff)).headers.get('content-disposition'),/^attachment/);
    assert.equal((await request('GET','/files/'+word.data.file.id+'/preview',null,other)).status,404);
    const file=await request('GET','/files/'+fileId,null,staff);
    assert.equal(file.status,200);
    assert.equal(file.headers.get('content-type'),'application/pdf');

    // Sınav: doğru cevaplar personele gönderilmez
    const examSave=await request('PUT','/trainings/'+tid+'/exam',{passScore:50,maxAttempts:2,requireCompletion:true,
      questions:[{text:'Baret ne zaman takılır?',options:['Her zaman','Hiçbir zaman'],correct:0},
        {text:'Yangın tüpü rengi?',options:['Mavi','Kırmızı','Yeşil'],correct:1}]},quality);
    assert.equal(examSave.status,200,JSON.stringify(examSave.data));
    let detail=(await request('GET','/trainings/'+tid,null,staff)).data.training;
    assert.equal(detail.exam.questionCount,2);
    assert.equal(detail.exam.questions,undefined);
    assert.equal((await request('POST','/exams/'+detail.exam.id+'/attempts',{},staff)).status,409,'eğitim tamamlanmadan sınav açılmamalı');

    await request('POST','/trainings/'+tid+'/progress',{open:true},staff);
    await request('POST','/trainings/'+tid+'/progress',{seconds:45},staff);
    await request('POST','/trainings/'+tid+'/progress',{seconds:9999,complete:true},staff);
    detail=(await request('GET','/trainings/'+tid,null,staff)).data.training;
    assert.equal(detail.progress.viewCount,1);
    assert.equal(detail.progress.secondsSpent,165);
    assert.ok(detail.progress.completedAt);

    const start=await request('POST','/exams/'+detail.exam.id+'/attempts',{},staff);
    assert.equal(start.status,201,JSON.stringify(start.data));
    const attempt=start.data.attempt;
    assert.ok(attempt.questions.every(q=>q.correct===undefined),'doğru cevap sızmamalı');
    const again=await request('POST','/exams/'+detail.exam.id+'/attempts',{},staff);
    assert.equal(again.data.attempt.id,attempt.id,'açık deneme tekrar kullanılmalı');
    assert.equal((await request('POST','/attempts/'+attempt.id+'/submit',{answers:{}},other)).status,404);
    // Hepsini yanlış cevapla -> kalır
    const wrong={};
    for(const q of attempt.questions)wrong[q.id]=q.options.findIndex(o=>o==='Hiçbir zaman'||o==='Mavi');
    const sub=await request('POST','/attempts/'+attempt.id+'/submit',{answers:wrong},staff);
    assert.equal(sub.status,200);
    assert.equal(sub.data.attempt.score,0);
    assert.equal(sub.data.attempt.passed,false);
    // İkinci deneme -> geçer
    const second=(await request('POST','/exams/'+detail.exam.id+'/attempts',{},staff)).data.attempt;
    const right={};
    for(const q of second.questions)right[q.id]=q.options.findIndex(o=>o==='Her zaman'||o==='Kırmızı');
    const pass=await request('POST','/attempts/'+second.id+'/submit',{answers:right},staff);
    assert.equal(pass.data.attempt.score,100);
    assert.equal(pass.data.attempt.passed,true);
    assert.equal((await request('POST','/exams/'+detail.exam.id+'/attempts',{},staff)).status,409);

    // Kalite raporları
    assert.equal((await request('GET','/reports/employees',null,staff)).status,403);
    const rep=(await request('GET','/reports/employees',null,quality)).data.employees.find(e=>e.id===p1.id);
    assert.equal(rep.assigned,1);
    assert.equal(rep.completed,1);
    assert.equal(rep.overdue,0);
    assert.equal(rep.examsPassed,1);
    const detailRep=(await request('GET','/reports/employees/'+p1.id,null,quality)).data;
    assert.equal(detailRep.attempts.length,2);
    assert.equal(detailRep.trainings[0].bestScore,100);
    const full=(await request('GET','/attempts/'+attempt.id,null,quality)).data.attempt;
    assert.ok(full.questions.every(q=>Number.isInteger(q.correct)),'kalite doğru cevapları görmeli');
    const csv=await request('GET','/reports/export.csv',null,quality);
    assert.equal(csv.status,200);
    assert.match(csv.data,/İSG Temel Eğitimi/);
    assert.match(csv.data,/Geçti/);
    assert.equal((await request('GET','/reports/trainings/'+tid,null,quality)).data.rows.length,1);

    // Tekrar eğitim: kalite yanlışlık görünce eğitimi gerekçeyle yeniden atar; eski sonuç geçmişte kalır.
    assert.equal((await request('POST','/trainings/'+tid+'/assign',{userIds:[p1.id],restart:true,reason:'x'},staff)).status,403);
    assert.equal((await request('POST','/trainings/'+tid+'/assign',{userIds:[p1.id],restart:true},quality)).status,400,'gerekçe zorunlu');
    const re=await request('POST','/trainings/'+tid+'/assign',{userIds:[p1.id],restart:true,dueDate:'2099-01-01',reason:'Sahada baret kullanılmadığı gözlendi'},quality);
    assert.equal(re.status,200,JSON.stringify(re.data));
    assert.equal(re.data.restarted,1);
    const after=(await request('GET','/trainings',null,staff)).data.trainings.find(t=>t.id===tid);
    assert.equal(after.status,'not_started');
    assert.equal(after.cycle,2);
    assert.equal(after.assignReason,'Sahada baret kullanılmadığı gözlendi');
    assert.equal(after.examPassed,false,'önceki döngünün sınavı sayılmamalı');
    const card=(await request('GET','/reports/employees/'+p1.id,null,quality)).data;
    assert.equal(card.history.length,1);
    assert.equal(card.history[0].bestScore,100);
    assert.equal(card.history[0].passed,true);
    assert.equal(card.attempts.length,2,'eski denemeler silinmez');
    assert.equal((await request('POST','/exams/'+detail.exam.id+'/attempts',{},staff)).status,409,'yeniden tamamlamadan sınav açılmaz');
    await request('POST','/trainings/'+tid+'/progress',{open:true,complete:true},staff);
    assert.equal((await request('POST','/exams/'+detail.exam.id+'/attempts',{},staff)).status,201,'yeni döngüde sınava yeniden girer');

    // Kalite metot düzenleyebilir ve metodu personele zorunlu kılabilir.
    const methods=(await request('GET','/methods',null,quality)).data.methods;
    const k=methods[0];
    assert.equal((await request('PUT','/methods/'+k.id,{...k,summary:'Kalite revizyonu'},quality)).status,200);
    assert.equal((await request('PUT','/methods/'+k.id,{...k},staff)).status,403);
    const req1=await request('POST','/methods/'+k.id+'/require',{userIds:[p1.id,p2.id],dueDate:'2099-02-01',reason:'Metot revize edildi'},quality);
    assert.equal(req1.status,200,JSON.stringify(req1.data));
    assert.equal(req1.data.createdTraining,true);
    const req2=await request('POST','/methods/'+k.id+'/require',{userIds:[p1.id]},quality);
    assert.equal(req2.data.trainingId,req1.data.trainingId,'aynı metot eğitimi yeniden kullanılır');
    assert.equal(req2.data.restarted,1);
    const mt=(await request('GET','/trainings/'+req1.data.trainingId,null,staff)).data.training;
    assert.equal(mt.methodId,k.id);
    assert.ok(mt.method.phases.length>0);
    assert.equal(mt.cycle,2);

    const dashQ=(await request('GET','/dashboard',null,quality)).data;
    assert.ok(dashQ.quality.kpi.assignments>=3);
    assert.ok(Array.isArray(dashQ.quality.activity)&&dashQ.quality.activity.length>0);
    const dashS=(await request('GET','/dashboard',null,staff)).data;
    assert.equal(dashS.quality,undefined);
    assert.ok(dashS.me.upcoming.length>=1);

    // Birimler: varsayılan birimler, çoklu birim üyeliği, birime / herkese atama, sonradan katılana otomatik atama.
    const units=(await request('GET','/units',null,quality)).data.units;
    assert.ok(['Laboratuvar','Raporlama','Analiz','Numune Alımı – Emisyon','Numune Alımı – Su','İSG'].every(n=>units.some(u=>u.name===n)));
    assert.equal((await request('POST','/units',{name:'Kalibrasyon'},staff)).status,403);
    const newUnit=await request('POST','/units',{name:'Kalibrasyon'},quality);
    assert.equal(newUnit.status,201);
    assert.equal((await request('POST','/units',{name:'kalibrasyon'},quality)).status,409,'aynı ad tekrar eklenemez');
    const lab=units.find(u=>u.name==='Laboratuvar').id,isg=units.find(u=>u.name==='İSG').id;
    const multi=await request('POST','/users',{username:'cok.birimli',fullName:'Çok Birimli',password:'test-password-123',role:'personnel',unitIds:[lab,isg]},admin);
    assert.equal(multi.status,201,JSON.stringify(multi.data));
    assert.equal(multi.data.user.units.length,2);
    const ut=(await request('POST','/trainings',{title:'Laboratuvar Güvenliği',status:'published'},quality)).data.id;
    const tg=await request('POST','/trainings/'+ut+'/targets',{unitIds:[lab],dueDate:'2099-03-01'},quality);
    assert.equal(tg.status,200,JSON.stringify(tg.data));
    assert.equal(tg.data.added,1);
    const multiCookie=await login('cok.birimli','test-password-123');
    const mine=(await request('GET','/trainings',null,multiCookie)).data.trainings.find(t=>t.id===ut);
    assert.ok(mine&&mine.assigned,'birim üyesine atanmalı');
    // Birime sonradan eklenen kişiye kural otomatik uygulanır
    const put=await request('PUT','/units/'+lab+'/members',{userIds:[multi.data.user.id,p2.id]},quality);
    assert.equal(put.data.assignmentsAdded,1);
    assert.ok((await request('GET','/trainings',null,other)).data.trainings.some(t=>t.id===ut));
    // Herkese atama: aktif personelin hepsi
    const everyone=await request('POST','/trainings/'+ut+'/targets',{all:true},quality);
    assert.ok(everyone.data.added>=1);
    assert.ok((await request('GET','/trainings',null,staff)).data.trainings.some(t=>t.id===ut&&t.assigned));
    // Kural silinse de kişisel atamalar kalır
    const detailT=(await request('GET','/trainings/'+ut,null,quality)).data.training;
    assert.equal(detailT.targets.length,2);
    await request('DELETE','/trainings/'+ut+'/targets/'+detailT.targets[0].id,{},quality);
    assert.ok((await request('GET','/trainings',null,staff)).data.trainings.some(t=>t.id===ut&&t.assigned));
    // Herkes kuralı silindiyse yeni personele uygulanmaz; birim kuralı sürer
    const unitDetail=(await request('GET','/units/'+lab,null,quality)).data;
    assert.equal(unitDetail.members.length,2);
    assert.equal(unitDetail.trainings[0].trainingId,ut);
    const repUnits=(await request('GET','/reports/employees',null,quality)).data.employees.find(e=>e.id===multi.data.user.id);
    assert.equal(repUnits.units.length,2);
    assert.ok((await request('GET','/dashboard',null,quality)).data.quality.units.some(u=>u.name==='Laboratuvar'));
    const csv2=await request('GET','/reports/export.csv',null,quality);
    assert.match(csv2.data,/Birim: Laboratuvar|Herkes/);
    void p2;
  }finally{
    if(server.exitCode===null){server.kill('SIGTERM');await new Promise(r=>server.once('exit',r));}
    if(process.env.DEBUG_TEST)console.log(logs());
    rmSync(directory,{recursive:true,force:true});
  }
});
