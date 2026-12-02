// Şirket içi eğitim ve sınav modülü.
// Roller: admin ve quality eğitim/sınav yönetir ve rapor görür; personnel atanan eğitimleri izler ve sınava girer.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import mammoth from 'mammoth';
import { db, uuid, now, audit, parseJson, uploadDir, methodFromDb, userUnits } from './db.mjs';

const BASE='/rehber/api';
const MAX_UPLOAD_MB=Number(process.env.MAX_UPLOAD_MB||1024);
const FILE_TYPES={
  pdf:{mime:'application/pdf',kind:'pdf'},
  mp4:{mime:'video/mp4',kind:'video'},
  m4v:{mime:'video/mp4',kind:'video'},
  webm:{mime:'video/webm',kind:'video'},
  mp3:{mime:'audio/mpeg',kind:'audio'},
  png:{mime:'image/png',kind:'image'},
  jpg:{mime:'image/jpeg',kind:'image'},
  jpeg:{mime:'image/jpeg',kind:'image'},
  webp:{mime:'image/webp',kind:'image'},
  // Office belgeleri yüklenince sayfada gösterilmek üzere önizlemeye çevrilir; orijinali indirilebilir kalır.
  docx:{mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',kind:'office'},
  doc:{mime:'application/msword',kind:'office'},
  odt:{mime:'application/vnd.oasis.opendocument.text',kind:'office'},
  rtf:{mime:'application/rtf',kind:'office'},
  pptx:{mime:'application/vnd.openxmlformats-officedocument.presentationml.presentation',kind:'office'},
  ppt:{mime:'application/vnd.ms-powerpoint',kind:'office'},
  odp:{mime:'application/vnd.oasis.opendocument.presentation',kind:'office'},
  xlsx:{mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',kind:'office'},
  xls:{mime:'application/vnd.ms-excel',kind:'office'},
  ods:{mime:'application/vnd.oasis.opendocument.spreadsheet',kind:'office'}
};
export const allowedExtensions=Object.keys(FILE_TYPES);

// ---------- Office önizleme ----------
// 1) LibreOffice kuruluysa belge birebir görünümle PDF'e çevrilir (Word, PowerPoint, Excel).
// 2) LibreOffice yoksa Word (.docx) dosyaları metin, tablo ve resimleriyle HTML'e çevrilir.
// SOFFICE_PATH=none ile LibreOffice kullanımı kapatılabilir.
const execFileP=promisify(execFile);
function findSoffice(){
  const configured=process.env.SOFFICE_PATH;
  if(configured)return configured==='none'?null:configured;
  return ['/usr/bin/soffice','/usr/local/bin/soffice','/usr/lib/libreoffice/program/soffice','/opt/libreoffice/program/soffice',
    '/snap/bin/libreoffice','/Applications/LibreOffice.app/Contents/MacOS/soffice'].find(p=>fs.existsSync(p))||null;
}
const soffice=findSoffice();
const previewPath=(id,type)=>path.join(uploadDir,id+'.'+type);
let queue=Promise.resolve();
// Dönüştürmeler sırayla yapılır; aynı anda çok sayıda LibreOffice süreci sunucuyu yormasın.
export function makePreview(id,name){
  const run=queue.then(()=>convert(id,name));
  queue=run.catch(()=>{});
  return run;
}
async function convert(id,name){
  const ext=path.extname(name).slice(1).toLowerCase();
  for(const type of ['pdf','html'])fs.rmSync(previewPath(id,type),{force:true});
  const source=path.join(uploadDir,id);
  if(soffice){
    const work=fs.mkdtempSync(path.join(os.tmpdir(),'labcore-office-'));
    try{
      const input=path.join(work,'belge.'+ext);
      fs.copyFileSync(source,input);
      await execFileP(soffice,['--headless','--norestore','--nolockcheck','--nodefault',
        '-env:UserInstallation='+pathToFileURL(path.join(work,'profile')).href,
        '--convert-to','pdf','--outdir',work,input],{timeout:Number(process.env.OFFICE_TIMEOUT_SEC||180)*1000,env:{...process.env,HOME:work}});
      const output=path.join(work,'belge.pdf');
      if(fs.existsSync(output)&&fs.statSync(output).size>0){
        fs.copyFileSync(output,previewPath(id,'pdf'));
        fs.chmodSync(previewPath(id,'pdf'),0o600);
        return 'pdf';
      }
    }catch(error){console.error('Office önizleme (LibreOffice) başarısız:',name,error.message);}
    finally{fs.rmSync(work,{recursive:true,force:true});}
  }
  if(ext==='docx'){
    try{
      const result=await mammoth.convertToHtml({path:source});
      fs.writeFileSync(previewPath(id,'html'),result.value,{mode:0o600});
      return 'html';
    }catch(error){console.error('Word önizleme başarısız:',name,error.message);}
  }
  return null;
}

export const canManage=user=>user?.role==='admin'||user?.role==='quality';

// ---------- Birim / herkes kuralları ----------
// Kural kapsamındaki ve henüz ataması olmayan personele eğitimi atar. Kişi birime sonradan
// eklendiğinde de çağrılır; mevcut atamalara (ve tamamlanmış kayıtlara) dokunmaz.
export function applyTargets({userId=null,targetId=null}={}){
  const targets=db.prepare(`SELECT g.*,u.name AS unit_name FROM training_targets g JOIN trainings t ON t.id=g.training_id
    LEFT JOIN units u ON u.id=g.unit_id WHERE t.status!='archived' ${targetId?'AND g.id=@targetId':''}`).all({targetId});
  const insert=db.prepare(`INSERT OR IGNORE INTO training_assignments(training_id,user_id,due_date,assigned_by,assigned_at,cycle,cycle_started_at,reason,source)
    VALUES(?,?,?,?,?,1,NULL,'',?)`);
  let added=0;
  for(const g of targets){
    const members=g.all_users
      ?db.prepare(`SELECT id FROM users WHERE active=1 AND role!='admin' ${userId?'AND id=@userId':''}`).all({userId})
      :db.prepare(`SELECT u.id FROM user_units x JOIN users u ON u.id=x.user_id WHERE x.unit_id=@unit AND u.active=1 ${userId?'AND u.id=@userId':''}`).all({unit:g.unit_id,userId});
    for(const m of members)added+=insert.run(g.training_id,m.id,g.due_date,g.assigned_by,now(),g.all_users?'all':'unit:'+g.unit_id).changes;
  }
  return added;
}
const unitNames=()=>new Map(db.prepare('SELECT id,name FROM units').all().map(u=>[u.id,u.name]));
const sourceLabel=(source,names)=>source==='all'?'Herkes':source?.startsWith('unit:')?'Birim: '+(names.get(source.slice(5))||'silinmiş birim'):'';
const today=()=>new Date().toISOString().slice(0,10);
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value));

function trainingStatus(row){
  const done=!!row.completed_at;
  const examOk=!row.exam_id||!!row.exam_passed;
  const overdue=!!row.due_date&&row.due_date<today()&&!(done&&examOk);
  let status='not_started';
  if(row.first_viewed_at)status='in_progress';
  if(done)status=examOk?'completed':'exam_pending';
  return {status,overdue};
}

export function registerTraining(app,{auth,fail,clean,wrap}){
  const manage=(req,res,next)=>canManage(req.user)?next():fail(res,403,'Kalite veya yönetici yetkisi gerekiyor.');
  const httpError=(status,message)=>Object.assign(new Error(message),{status});

  function loadTraining(id){return db.prepare('SELECT * FROM trainings WHERE id=?').get(id);}
  function canView(user,training){
    if(!training)return false;
    if(canManage(user))return true;
    if(training.status!=='published')return false;
    if(training.audience==='all')return true;
    return !!db.prepare('SELECT 1 FROM training_assignments WHERE training_id=? AND user_id=?').get(training.id,user.id);
  }
  function examFor(trainingId){
    const exam=db.prepare('SELECT * FROM exams WHERE training_id=?').get(trainingId);
    return exam&&{...exam,questions:parseJson(exam.questions,[])};
  }
  const publicExam=exam=>exam&&{id:exam.id,title:exam.title,passScore:exam.pass_score,
    timeLimitMin:exam.time_limit_min,maxAttempts:exam.max_attempts,
    requireCompletion:!!exam.require_completion,questionCount:exam.questions.length,active:!!exam.active};
  const fullExam=exam=>exam&&{...publicExam(exam),shuffle:!!exam.shuffle,showAnswers:!!exam.show_answers,
    version:exam.version,questions:exam.questions};
  const fileOut=f=>({id:f.id,name:f.original_name,mime:f.mime,kind:f.kind,size:f.size,preview:f.preview||null,
    url:'/files/'+f.id});
  const progressOut=p=>p?{viewCount:p.view_count,secondsSpent:p.seconds_spent,videoPosition:p.video_position,
    firstViewedAt:p.first_viewed_at,lastViewedAt:p.last_viewed_at,completedAt:p.completed_at}:null;
  const attemptSummary=a=>({id:a.id,startedAt:a.started_at,submittedAt:a.submitted_at,score:a.score,
    correctCount:a.correct_count,total:a.total,passed:a.passed===null?null:!!a.passed,
    deadlineAt:a.deadline_at,examVersion:a.exam_version});

  // Süresi dolmuş, gönderilmemiş denemeleri mevcut cevaplarla kapatır.
  function closeExpired(attempt){
    if(attempt.submitted_at||!attempt.deadline_at||Date.now()<=attempt.deadline_at+60000)return attempt;
    gradeAttempt(attempt,parseJson(attempt.answers,{}));
    return db.prepare('SELECT * FROM exam_attempts WHERE id=?').get(attempt.id);
  }
  function gradeAttempt(attempt,answers){
    const exam=db.prepare('SELECT pass_score FROM exams WHERE id=?').get(attempt.exam_id);
    const questions=parseJson(attempt.questions,[]);
    const clean={};
    let correct=0;
    for(const q of questions){
      const value=answers?.[q.id];
      if(Number.isInteger(value)&&value>=0&&value<q.options.length){
        clean[q.id]=value;
        if(value===q.correct)correct++;
      }
    }
    const total=questions.length;
    const score=total?Math.round(correct/total*100):0;
    const passed=score>=(exam?.pass_score??70)?1:0;
    db.prepare('UPDATE exam_attempts SET answers=?,submitted_at=?,score=?,correct_count=?,total=?,passed=? WHERE id=? AND submitted_at IS NULL')
      .run(JSON.stringify(clean),now(),score,correct,total,passed,attempt.id);
    audit(attempt.user_id,'exam.submit',attempt.id,{examId:attempt.exam_id,score,passed:!!passed});
    return {score,correct,total,passed:!!passed};
  }
  function attemptForUser(attempt,user,exam){
    const questions=parseJson(attempt.questions,[]);
    const answers=parseJson(attempt.answers,{});
    const reveal=canManage(user)||(attempt.submitted_at&&exam?.show_answers);
    return {...attemptSummary(attempt),
      questions:questions.map(q=>({id:q.id,text:q.text,options:q.options,
        ...(reveal?{correct:q.correct}:{}),
        ...(attempt.submitted_at?{answer:answers[q.id]??null}:{})})),
      ...(attempt.submitted_at?{}:{savedAnswers:answers})};
  }

  // ---------- Eğitim listesi ve detay ----------
  app.get(BASE+'/trainings',auth,wrap((req,res)=>{
    const q=clean(req.query.q,100).toLocaleLowerCase('tr-TR');
    const rows=db.prepare(`SELECT t.*,a.due_date,a.cycle,a.reason AS assign_reason,p.first_viewed_at,p.completed_at,p.seconds_spent,
        e.id AS exam_id,e.active AS exam_active,
        (SELECT MAX(passed) FROM exam_attempts x WHERE x.exam_id=e.id AND x.user_id=@user AND x.submitted_at IS NOT NULL AND x.started_at>=COALESCE(a.cycle_started_at,'')) AS exam_passed,
        (SELECT MAX(score) FROM exam_attempts x WHERE x.exam_id=e.id AND x.user_id=@user AND x.submitted_at IS NOT NULL AND x.started_at>=COALESCE(a.cycle_started_at,'')) AS best_score,
        (SELECT COUNT(*) FROM training_files f WHERE f.training_id=t.id) AS file_count,
        (SELECT group_concat(DISTINCT f.kind) FROM training_files f WHERE f.training_id=t.id) AS kinds,
        (SELECT COUNT(*) FROM training_assignments z WHERE z.training_id=t.id) AS assigned_count,
        (SELECT COUNT(*) FROM training_progress z WHERE z.training_id=t.id AND z.completed_at IS NOT NULL) AS completed_count
      FROM trainings t
      LEFT JOIN training_assignments a ON a.training_id=t.id AND a.user_id=@user
      LEFT JOIN training_progress p ON p.training_id=t.id AND p.user_id=@user
      LEFT JOIN exams e ON e.training_id=t.id AND e.active=1
      ORDER BY t.updated_at DESC`).all({user:req.user.id});
    const manager=canManage(req.user);
    const visible=rows.filter(t=>manager||(t.status==='published'&&(t.audience==='all'||isAssigned(t.id,req.user.id))));
    const filtered=q?visible.filter(t=>(t.title+' '+t.description+' '+t.category+' '+t.body)
      .toLocaleLowerCase('tr-TR').includes(q)):visible;
    res.json({trainings:filtered.map(t=>({id:t.id,title:t.title,description:t.description,category:t.category,
      audience:t.audience,publishStatus:t.status,updatedAt:t.updated_at,fileCount:t.file_count,
      kinds:(t.kinds||'').split(',').filter(Boolean),hasText:!!t.body.trim(),
      hasExam:!!t.exam_id,assigned:isAssigned(t.id,req.user.id),dueDate:t.due_date||null,methodId:t.method_id||null,
      cycle:t.cycle||null,assignReason:t.assign_reason||'',
      bestScore:t.best_score??null,examPassed:!!t.exam_passed,completedAt:t.completed_at||null,
      ...trainingStatus(t),
      ...(manager?{assignedCount:t.assigned_count,completedCount:t.completed_count}:{})}))});
  }));
  // Tekrar atamada yeni döngü başlar; önceki döngünün sınav denemeleri durum hesabına katılmaz.
  function cycleStart(trainingId,userId){
    return db.prepare('SELECT cycle_started_at FROM training_assignments WHERE training_id=? AND user_id=?').get(trainingId,userId)?.cycle_started_at||'';
  }
  function isAssigned(trainingId,userId){
    return !!db.prepare('SELECT 1 FROM training_assignments WHERE training_id=? AND user_id=?').get(trainingId,userId);
  }

  app.get(BASE+'/trainings/:id',auth,wrap((req,res)=>{
    const t=loadTraining(req.params.id);
    if(!canView(req.user,t))return fail(res,404,'Eğitim bulunamadı.');
    const files=db.prepare('SELECT * FROM training_files WHERE training_id=? ORDER BY sort,created_at').all(t.id);
    const progress=db.prepare('SELECT * FROM training_progress WHERE training_id=? AND user_id=?').get(t.id,req.user.id);
    const assignment=db.prepare('SELECT due_date,cycle,reason,cycle_started_at,assigned_at FROM training_assignments WHERE training_id=? AND user_id=?').get(t.id,req.user.id);
    const exam=examFor(t.id);
    const manager=canManage(req.user);
    const attempts=exam?db.prepare('SELECT * FROM exam_attempts WHERE exam_id=? AND user_id=? AND started_at>=? ORDER BY started_at DESC')
      .all(exam.id,req.user.id,cycleStart(t.id,req.user.id)).map(closeExpired).map(attemptSummary):[];
    const method=t.method_id?methodFromDb(db.prepare('SELECT * FROM methods WHERE id=?').get(t.method_id)):null;
    const out={id:t.id,title:t.title,description:t.description,category:t.category,body:t.body,
      audience:t.audience,status:t.status,createdAt:t.created_at,updatedAt:t.updated_at,
      files:files.map(fileOut),progress:progressOut(progress),assigned:!!assignment,dueDate:assignment?.due_date||null,
      methodId:t.method_id||null,method,
      cycle:assignment?.cycle||null,assignReason:assignment?.reason||'',reassignedAt:assignment?.cycle>1?assignment.cycle_started_at:null,
      exam:manager?fullExam(exam):(exam?.active?publicExam(exam):null),attempts};
    if(manager){
      out.assignments=db.prepare(`SELECT a.user_id AS userId,a.due_date AS dueDate,a.assigned_at AS assignedAt,a.cycle,a.source
        FROM training_assignments a WHERE a.training_id=?`).all(t.id);
      out.targets=targetsOf(t.id);
    }
    res.json({training:out});
  }));

  // ---------- Eğitim yönetimi ----------
  function readTraining(body){
    const title=clean(body?.title,200);
    if(!title)throw httpError(400,'Eğitim başlığı gerekli.');
    const audience=body?.audience==='all'?'all':'assigned';
    const status=['draft','published','archived'].includes(body?.status)?body.status:'draft';
    const methodId=clean(body?.methodId,40)||null;
    if(methodId&&!db.prepare('SELECT 1 FROM methods WHERE id=?').get(methodId))throw httpError(400,'Bağlı metot bulunamadı.');
    return {methodId,title,description:clean(body?.description,2000),category:clean(body?.category,80),
      body:typeof body?.body==='string'?body.body.slice(0,100000):'',audience,status};
  }
  app.post(BASE+'/trainings',auth,manage,wrap((req,res)=>{
    const t=readTraining(req.body);
    const id=uuid(),ts=now();
    db.transaction(()=>{
      db.prepare('INSERT INTO trainings(id,title,description,category,body,audience,status,created_by,created_at,updated_at,method_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
        .run(id,t.title,t.description,t.category,t.body,t.audience,t.status,req.user.id,ts,ts,t.methodId);
      audit(req.user.id,'training.create',id,{title:t.title});
    })();
    res.status(201).json({id});
  }));
  app.put(BASE+'/trainings/:id',auth,manage,wrap((req,res)=>{
    const old=loadTraining(req.params.id);
    if(!old)return fail(res,404,'Eğitim bulunamadı.');
    const t=readTraining(req.body);
    db.transaction(()=>{
      db.prepare('UPDATE trainings SET title=?,description=?,category=?,body=?,audience=?,status=?,method_id=?,updated_at=? WHERE id=?')
        .run(t.title,t.description,t.category,t.body,t.audience,t.status,t.methodId,now(),old.id);
      audit(req.user.id,'training.update',old.id,{status:t.status});
    })();
    res.json({ok:true});
  }));

  app.put(BASE+'/trainings/:id/assignments',auth,manage,wrap((req,res)=>{
    const t=loadTraining(req.params.id);
    if(!t)return fail(res,404,'Eğitim bulunamadı.');
    const list=req.body?.assignments;
    if(!Array.isArray(list)||list.length>5000)return fail(res,400,'Atama listesi geçersiz.');
    const wanted=new Map();
    for(const item of list){
      if(typeof item?.userId!=='string')return fail(res,400,'Atama listesi geçersiz.');
      if(item.dueDate&&!validDate(item.dueDate))return fail(res,400,'Son tarih geçersiz.');
      wanted.set(item.userId,item.dueDate||null);
    }
    const known=new Set(db.prepare('SELECT id FROM users').all().map(u=>u.id));
    for(const id of wanted.keys())if(!known.has(id))return fail(res,400,'Bilinmeyen kullanıcı.');
    const ts=now();
    db.transaction(()=>{
      const existing=db.prepare('SELECT user_id FROM training_assignments WHERE training_id=?').all(t.id).map(r=>r.user_id);
      for(const id of existing)if(!wanted.has(id))
        db.prepare('DELETE FROM training_assignments WHERE training_id=? AND user_id=?').run(t.id,id);
      const upsert=db.prepare(`INSERT INTO training_assignments(training_id,user_id,due_date,assigned_by,assigned_at) VALUES(?,?,?,?,?)
        ON CONFLICT(training_id,user_id) DO UPDATE SET due_date=excluded.due_date`);
      for(const [id,due] of wanted)upsert.run(t.id,id,due,req.user.id,ts);
      audit(req.user.id,'training.assign',t.id,{count:wanted.size});
    })();
    res.json({ok:true,count:wanted.size});
  }));

  // ---------- Dosyalar ----------
  app.post(BASE+'/trainings/:id/files',auth,manage,wrap(async(req,res)=>{
    const t=loadTraining(req.params.id);
    if(!t)return fail(res,404,'Eğitim bulunamadı.');
    const name=clean(String(req.query.name||''),200).replace(/[\\/\0]/g,'_');
    const ext=path.extname(name).slice(1).toLowerCase();
    const type=FILE_TYPES[ext];
    if(!name||!type)return fail(res,400,'Desteklenen dosya türleri: '+allowedExtensions.join(', '));
    const declared=Number(req.get('content-length')||0);
    const limit=MAX_UPLOAD_MB*1024*1024;
    if(declared>limit)return fail(res,413,'Dosya en fazla '+MAX_UPLOAD_MB+' MB olabilir.');
    const id=uuid();
    const target=path.join(uploadDir,id);
    let size=0;
    const counter=new Transform({transform(chunk,_enc,cb){
      size+=chunk.length;
      if(size>limit)return cb(httpError(413,'Dosya en fazla '+MAX_UPLOAD_MB+' MB olabilir.'));
      cb(null,chunk);
    }});
    try{
      await pipeline(req,counter,fs.createWriteStream(target,{mode:0o600,flags:'wx'}));
    }catch(error){
      fs.rmSync(target,{force:true});
      if(error.status===413)return fail(res,413,error.message);
      throw error;
    }
    if(!size){fs.rmSync(target,{force:true});return fail(res,400,'Dosya boş.');}
    const sort=(db.prepare('SELECT MAX(sort) AS m FROM training_files WHERE training_id=?').get(t.id).m??-1)+1;
    db.transaction(()=>{
      db.prepare('INSERT INTO training_files(id,training_id,original_name,mime,kind,size,sort,created_at) VALUES(?,?,?,?,?,?,?,?)')
        .run(id,t.id,name,type.mime,type.kind,size,sort,now());
      db.prepare('UPDATE trainings SET updated_at=? WHERE id=?').run(now(),t.id);
      audit(req.user.id,'training.file.add',t.id,{file:name,size});
    })();
    let preview=null;
    if(type.kind==='office'){
      preview=await makePreview(id,name);
      db.prepare('UPDATE training_files SET preview=? WHERE id=?').run(preview,id);
    }
    res.status(201).json({file:fileOut({id,original_name:name,mime:type.mime,kind:type.kind,size,preview})});
  }));
  app.delete(BASE+'/trainings/:id/files/:fileId',auth,manage,wrap((req,res)=>{
    const f=db.prepare('SELECT * FROM training_files WHERE id=? AND training_id=?').get(req.params.fileId,req.params.id);
    if(!f)return fail(res,404,'Dosya bulunamadı.');
    db.transaction(()=>{
      db.prepare('DELETE FROM training_files WHERE id=?').run(f.id);
      audit(req.user.id,'training.file.delete',f.training_id,{file:f.original_name});
    })();
    for(const p of [path.join(uploadDir,f.id),previewPath(f.id,'pdf'),previewPath(f.id,'html')])fs.rmSync(p,{force:true});
    res.json({ok:true});
  }));
  // Önizlemesi oluşmamış (ör. LibreOffice sonradan kuruldu) belgeyi yeniden dönüştürür.
  app.post(BASE+'/trainings/:id/files/:fileId/preview',auth,manage,wrap(async(req,res)=>{
    const f=db.prepare('SELECT * FROM training_files WHERE id=? AND training_id=?').get(req.params.fileId,req.params.id);
    if(!f||f.kind!=='office')return fail(res,404,'Belge bulunamadı.');
    const preview=await makePreview(f.id,f.original_name);
    db.prepare('UPDATE training_files SET preview=? WHERE id=?').run(preview,f.id);
    if(!preview)return fail(res,422,'Belge önizlemeye çevrilemedi. Sunucuya LibreOffice kurulumu gerekebilir; dosya yine de indirilebilir.');
    res.json({file:fileOut({...f,preview})});
  }));
  app.patch(BASE+'/trainings/:id/files/order',auth,manage,wrap((req,res)=>{
    const ids=req.body?.ids;
    if(!Array.isArray(ids)||ids.some(x=>typeof x!=='string'))return fail(res,400,'Sıralama geçersiz.');
    const update=db.prepare('UPDATE training_files SET sort=? WHERE id=? AND training_id=?');
    db.transaction(()=>ids.forEach((id,i)=>update.run(i,id,req.params.id)))();
    res.json({ok:true});
  }));
  app.get(BASE+'/files/:id',auth,wrap((req,res)=>{
    const f=db.prepare('SELECT * FROM training_files WHERE id=?').get(req.params.id);
    if(!f||!canView(req.user,loadTraining(f.training_id)))return fail(res,404,'Dosya bulunamadı.');
    const inline=f.kind!=='download'&&f.kind!=='office';
    res.setHeader('Content-Disposition',(inline?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(f.original_name));
    res.setHeader('Cache-Control','private, max-age=3600');
    res.sendFile(path.join(uploadDir,f.id),{headers:{'Content-Type':f.mime},acceptRanges:true,dotfiles:'deny'},
      error=>{if(error&&!res.headersSent)fail(res,404,'Dosya bulunamadı.');});
  }));

  app.get(BASE+'/files/:id/preview',auth,wrap((req,res)=>{
    const f=db.prepare('SELECT * FROM training_files WHERE id=?').get(req.params.id);
    if(!f||!f.preview||!canView(req.user,loadTraining(f.training_id)))return fail(res,404,'Önizleme bulunamadı.');
    res.setHeader('Cache-Control','private, max-age=3600');
    if(f.preview==='pdf'){
      res.setHeader('Content-Disposition',"inline; filename*=UTF-8''"+encodeURIComponent(f.original_name.replace(/\.[^.]+$/,'')+'.pdf'));
      return res.sendFile(previewPath(f.id,'pdf'),{headers:{'Content-Type':'application/pdf'}},
        error=>{if(error&&!res.headersSent)fail(res,404,'Önizleme bulunamadı.');});
    }
    // HTML doğrudan sayfa olarak sunulmaz; istemci yalnızca izinli etiketleri çizer.
    res.type('text/plain; charset=utf-8').send(fs.readFileSync(previewPath(f.id,'html'),'utf8'));
  }));

  // ---------- İlerleme takibi ----------
  app.post(BASE+'/trainings/:id/progress',auth,wrap((req,res)=>{
    const t=loadTraining(req.params.id);
    if(!canView(req.user,t))return fail(res,404,'Eğitim bulunamadı.');
    const body=req.body||{};
    const seconds=Math.max(0,Math.min(120,Math.round(Number(body.seconds)||0)));
    const position=Math.max(0,Number(body.position)||0);
    const ts=now();
    db.transaction(()=>{
      db.prepare(`INSERT INTO training_progress(user_id,training_id,first_viewed_at,last_viewed_at) VALUES(?,?,?,?)
        ON CONFLICT(user_id,training_id) DO NOTHING`).run(req.user.id,t.id,ts,ts);
      db.prepare(`UPDATE training_progress SET view_count=view_count+?,seconds_spent=seconds_spent+?,
        video_position=MAX(video_position,?),last_viewed_at=?,completed_at=COALESCE(completed_at,?)
        WHERE user_id=? AND training_id=?`)
        .run(body.open?1:0,seconds,position,ts,body.complete===true?ts:null,req.user.id,t.id);
      if(body.open)audit(req.user.id,'training.view',t.id);
      if(body.complete===true)audit(req.user.id,'training.complete',t.id);
    })();
    res.json({progress:progressOut(db.prepare('SELECT * FROM training_progress WHERE user_id=? AND training_id=?').get(req.user.id,t.id))});
  }));

  // ---------- Sınav yönetimi ----------
  app.put(BASE+'/trainings/:id/exam',auth,manage,wrap((req,res)=>{
    const t=loadTraining(req.params.id);
    if(!t)return fail(res,404,'Eğitim bulunamadı.');
    const b=req.body||{};
    const qs=b.questions;
    if(!Array.isArray(qs)||qs.length<1||qs.length>200)return fail(res,400,'Sınavda 1-200 arası soru olmalı.');
    const questions=[];
    for(const [i,q] of qs.entries()){
      const text=clean(q?.text,2000);
      const options=Array.isArray(q?.options)?q.options.map(o=>clean(o,500)):[];
      if(!text||options.length<2||options.length>8||options.some(o=>!o))
        return fail(res,400,(i+1)+'. soru: soru metni ve 2-8 dolu seçenek gerekli.');
      if(!Number.isInteger(q.correct)||q.correct<0||q.correct>=options.length)
        return fail(res,400,(i+1)+'. soru: doğru cevabı işaretleyin.');
      questions.push({id:typeof q.id==='string'&&/^[a-zA-Z0-9-]{1,40}$/.test(q.id)?q.id:crypto.randomUUID().slice(0,8),
        text,options,correct:q.correct});
    }
    if(new Set(questions.map(q=>q.id)).size!==questions.length)questions.forEach(q=>{q.id=crypto.randomUUID().slice(0,8);});
    const int=(v,min,max,def)=>Number.isInteger(v)&&v>=min&&v<=max?v:def;
    const values={title:clean(b.title,200)||t.title+' sınavı',pass:int(b.passScore,1,100,70),
      time:int(b.timeLimitMin,0,600,0),max:int(b.maxAttempts,0,50,0),
      req:b.requireCompletion===false?0:1,shuffle:b.shuffle===false?0:1,show:b.showAnswers===true?1:0,
      active:b.active===false?0:1};
    const old=db.prepare('SELECT id,version FROM exams WHERE training_id=?').get(t.id);
    db.transaction(()=>{
      if(old){
        db.prepare('UPDATE exams SET title=?,pass_score=?,time_limit_min=?,max_attempts=?,require_completion=?,shuffle=?,show_answers=?,questions=?,active=?,version=version+1,updated_by=?,updated_at=? WHERE id=?')
          .run(values.title,values.pass,values.time,values.max,values.req,values.shuffle,values.show,JSON.stringify(questions),values.active,req.user.id,now(),old.id);
      }else{
        db.prepare('INSERT INTO exams(id,training_id,title,pass_score,time_limit_min,max_attempts,require_completion,shuffle,show_answers,questions,active,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(uuid(),t.id,values.title,values.pass,values.time,values.max,values.req,values.shuffle,values.show,JSON.stringify(questions),values.active,req.user.id,now());
      }
      audit(req.user.id,'exam.save',t.id,{questions:questions.length});
    })();
    res.json({ok:true});
  }));

  // ---------- Sınava girme ----------
  const shuffle=list=>{
    const a=[...list];
    for(let i=a.length-1;i>0;i--){const j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}
    return a;
  };
  app.post(BASE+'/exams/:id/attempts',auth,wrap((req,res)=>{
    const raw=db.prepare('SELECT * FROM exams WHERE id=?').get(req.params.id);
    const t=raw&&loadTraining(raw.training_id);
    if(!raw||!canView(req.user,t))return fail(res,404,'Sınav bulunamadı.');
    if(!raw.active)return fail(res,409,'Bu sınav şu anda kapalı.');
    const exam={...raw,questions:parseJson(raw.questions,[])};
    const attempts=db.prepare('SELECT * FROM exam_attempts WHERE exam_id=? AND user_id=? AND started_at>=? ORDER BY started_at DESC')
      .all(exam.id,req.user.id,cycleStart(t.id,req.user.id)).map(closeExpired);
    const open=attempts.find(a=>!a.submitted_at);
    if(open)return res.json({attempt:attemptForUser(open,req.user,exam)});
    if(exam.max_attempts&&attempts.length>=exam.max_attempts)
      return fail(res,409,'Deneme hakkınız doldu. Kalite birimiyle görüşün.');
    if(attempts.some(a=>a.passed))return fail(res,409,'Bu sınavı zaten geçtiniz.');
    if(exam.require_completion&&!canManage(req.user)){
      const p=db.prepare('SELECT completed_at FROM training_progress WHERE user_id=? AND training_id=?').get(req.user.id,t.id);
      if(!p?.completed_at)return fail(res,409,'Sınava girmeden önce eğitimi tamamlayın.');
    }
    // Soru ve seçenek sırası karıştırılır; doğru cevap indeksi yeni sıraya göre saklanır.
    const questions=(exam.shuffle?shuffle(exam.questions):exam.questions).map(q=>{
      const order=exam.shuffle?shuffle(q.options.map((_,i)=>i)):q.options.map((_,i)=>i);
      return {id:q.id,text:q.text,options:order.map(i=>q.options[i]),correct:order.indexOf(q.correct)};
    });
    const id=uuid();
    const deadline=exam.time_limit_min?Date.now()+exam.time_limit_min*60000:null;
    db.transaction(()=>{
      db.prepare('INSERT INTO exam_attempts(id,exam_id,user_id,exam_version,questions,started_at,deadline_at) VALUES(?,?,?,?,?,?,?)')
        .run(id,exam.id,req.user.id,exam.version,JSON.stringify(questions),now(),deadline);
      audit(req.user.id,'exam.start',id,{examId:exam.id});
    })();
    res.status(201).json({attempt:attemptForUser(db.prepare('SELECT * FROM exam_attempts WHERE id=?').get(id),req.user,exam)});
  }));
  function loadAttempt(req,res){
    let a=db.prepare('SELECT * FROM exam_attempts WHERE id=?').get(req.params.id);
    if(!a||(a.user_id!==req.user.id&&!canManage(req.user))){fail(res,404,'Sınav denemesi bulunamadı.');return null;}
    return closeExpired(a);
  }
  app.get(BASE+'/attempts/:id',auth,wrap((req,res)=>{
    const a=loadAttempt(req,res);if(!a)return;
    const exam=db.prepare('SELECT * FROM exams WHERE id=?').get(a.exam_id);
    res.json({attempt:attemptForUser(a,req.user,exam)});
  }));
  const validAnswers=answers=>answers&&typeof answers==='object'&&!Array.isArray(answers)&&
    Object.keys(answers).length<=200&&Object.values(answers).every(v=>Number.isInteger(v));
  // Ara kayıt: bağlantı koparsa cevaplar kaybolmaz.
  app.patch(BASE+'/attempts/:id',auth,wrap((req,res)=>{
    const a=loadAttempt(req,res);if(!a)return;
    if(a.user_id!==req.user.id)return fail(res,403,'Yalnızca kendi sınavınızı yanıtlayabilirsiniz.');
    if(a.submitted_at)return fail(res,409,'Sınav zaten gönderildi.');
    if(!validAnswers(req.body?.answers))return fail(res,400,'Cevaplar geçersiz.');
    db.prepare('UPDATE exam_attempts SET answers=? WHERE id=? AND submitted_at IS NULL').run(JSON.stringify(req.body.answers),a.id);
    res.json({ok:true});
  }));
  app.post(BASE+'/attempts/:id/submit',auth,wrap((req,res)=>{
    const a=loadAttempt(req,res);if(!a)return;
    if(a.user_id!==req.user.id)return fail(res,403,'Yalnızca kendi sınavınızı gönderebilirsiniz.');
    if(a.submitted_at)return fail(res,409,'Sınav zaten gönderildi veya süresi doldu.');
    if(!validAnswers(req.body?.answers))return fail(res,400,'Cevaplar geçersiz.');
    db.transaction(()=>gradeAttempt(a,req.body.answers))();
    const exam=db.prepare('SELECT * FROM exams WHERE id=?').get(a.exam_id);
    res.json({attempt:attemptForUser(db.prepare('SELECT * FROM exam_attempts WHERE id=?').get(a.id),req.user,exam)});
  }));

  function targetsOf(trainingId){
    return db.prepare(`SELECT g.id,g.unit_id AS unitId,g.all_users AS allUsers,g.due_date AS dueDate,g.assigned_at AS assignedAt,u.name AS unitName,
      CASE WHEN g.all_users=1 THEN (SELECT COUNT(*) FROM users WHERE active=1 AND role!='admin') ELSE (SELECT COUNT(*) FROM user_units x JOIN users z ON z.id=x.user_id WHERE x.unit_id=g.unit_id AND z.active=1) END AS memberCount
      FROM training_targets g LEFT JOIN units u ON u.id=g.unit_id WHERE g.training_id=? ORDER BY g.all_users DESC,u.name`).all(trainingId)
      .map(g=>({...g,allUsers:!!g.allUsers}));
  }
  // Birime veya herkese ata: kalıcı kural oluşturur ve mevcut üyelere hemen uygular.
  app.post(BASE+'/trainings/:id/targets',auth,manage,wrap((req,res)=>{
    const t=loadTraining(req.params.id);
    if(!t||t.status==='archived')return fail(res,404,'Eğitim bulunamadı veya arşivde.');
    const unitIds=Array.isArray(req.body?.unitIds)?[...new Set(req.body.unitIds.filter(x=>typeof x==='string'))]:[];
    const all=req.body?.all===true;
    const dueDate=req.body?.dueDate||null;
    if(dueDate&&!validDate(dueDate))return fail(res,400,'Son tarih geçersiz.');
    if(!all&&!unitIds.length)return fail(res,400,'Birim seçin veya "Herkes"i işaretleyin.');
    const known=unitNames();
    if(unitIds.some(id=>!known.has(id)))return fail(res,400,'Bilinmeyen birim.');
    const result=db.transaction(()=>{
      let added=0;
      const wanted=[...(all?[{unit:null,all:1}]:[]),...unitIds.map(u=>({unit:u,all:0}))];
      for(const w of wanted){
        let g=w.all?db.prepare('SELECT id FROM training_targets WHERE training_id=? AND all_users=1').get(t.id)
          :db.prepare('SELECT id FROM training_targets WHERE training_id=? AND unit_id=?').get(t.id,w.unit);
        if(g)db.prepare('UPDATE training_targets SET due_date=? WHERE id=?').run(dueDate,g.id);
        else{g={id:uuid()};db.prepare('INSERT INTO training_targets(id,training_id,unit_id,all_users,due_date,assigned_by,assigned_at) VALUES(?,?,?,?,?,?,?)')
          .run(g.id,t.id,w.unit,w.all,dueDate,req.user.id,now());}
        added+=applyTargets({targetId:g.id});
      }
      if(t.status==='draft')db.prepare("UPDATE trainings SET status='published',updated_at=? WHERE id=?").run(now(),t.id);
      audit(req.user.id,'training.target',t.id,{units:unitIds.map(id=>known.get(id)),all,added});
      return {added};
    })();
    res.json({ok:true,...result,targets:targetsOf(t.id)});
  }));
  // Kuralı kaldırır; o ana kadar yapılmış kişisel atamalar ve kayıtlar korunur.
  app.delete(BASE+'/trainings/:id/targets/:targetId',auth,manage,wrap((req,res)=>{
    const r=db.prepare('DELETE FROM training_targets WHERE id=? AND training_id=?').run(req.params.targetId,req.params.id);
    if(!r.changes)return fail(res,404,'Kural bulunamadı.');
    audit(req.user.id,'training.target.delete',req.params.id,{targetId:req.params.targetId});
    res.json({ok:true,targets:targetsOf(req.params.id)});
  }));

  // ---------- Birimler ----------
  const unitRow=u=>({id:u.id,name:u.name,description:u.description,memberCount:u.member_count,trainingCount:u.training_count});
  app.get(BASE+'/units',auth,wrap((req,res)=>{
    const units=db.prepare(`SELECT u.*,(SELECT COUNT(*) FROM user_units x JOIN users z ON z.id=x.user_id WHERE x.unit_id=u.id AND z.active=1) AS member_count,
      (SELECT COUNT(*) FROM training_targets g WHERE g.unit_id=u.id) AS training_count FROM units u ORDER BY u.name`).all().map(unitRow);
    if(!canManage(req.user))return res.json({units:units.map(({id,name})=>({id,name}))});
    const members=db.prepare(`SELECT x.unit_id,z.id,z.full_name FROM user_units x JOIN users z ON z.id=x.user_id WHERE z.active=1 ORDER BY z.full_name`).all();
    res.json({units:units.map(u=>({...u,members:members.filter(m=>m.unit_id===u.id).map(m=>({id:m.id,fullName:m.full_name}))}))});
  }));
  app.get(BASE+'/units/:id',auth,manage,wrap((req,res)=>{
    const u=db.prepare('SELECT * FROM units WHERE id=?').get(req.params.id);
    if(!u)return fail(res,404,'Birim bulunamadı.');
    const members=db.prepare(`SELECT z.id,z.full_name,z.username,z.employee_no,z.role,z.active FROM user_units x JOIN users z ON z.id=x.user_id
      WHERE x.unit_id=? ORDER BY z.full_name`).all(u.id);
    const rows=reportRows("t.status!='archived' AND u.id IN (SELECT user_id FROM user_units WHERE unit_id=@unit)",{unit:u.id}).map(rowOut).filter(r=>r.assigned);
    const targets=db.prepare(`SELECT g.id,g.training_id,g.due_date,g.assigned_at,t.title,t.category FROM training_targets g JOIN trainings t ON t.id=g.training_id
      WHERE g.unit_id=? AND t.status!='archived' ORDER BY g.assigned_at DESC`).all(u.id);
    res.json({unit:{id:u.id,name:u.name,description:u.description},
      members:members.map(m=>{const mine=rows.filter(r=>r.userId===m.id);return {id:m.id,fullName:m.full_name,username:m.username,employeeNo:m.employee_no,
        role:m.role,active:!!m.active,units:userUnits(m.id),assigned:mine.length,completed:mine.filter(r=>r.status==='completed').length,overdue:mine.filter(r=>r.overdue).length};}),
      trainings:targets.map(g=>{const r=rows.filter(x=>x.trainingId===g.training_id);return {targetId:g.id,trainingId:g.training_id,title:g.title,category:g.category,
        dueDate:g.due_date,assignedAt:g.assigned_at,total:r.length,completed:r.filter(x=>x.status==='completed').length,overdue:r.filter(x=>x.overdue).length};})});
  }));
  const readUnit=body=>{
    const name=clean(body?.name,80);
    if(!name)throw httpError(400,'Birim adı gerekli.');
    return {name,description:clean(body?.description,300)};
  };
  app.post(BASE+'/units',auth,manage,wrap((req,res)=>{
    const u=readUnit(req.body);const id=uuid();
    db.prepare('INSERT INTO units(id,name,description,created_at) VALUES(?,?,?,?)').run(id,u.name,u.description,now());
    audit(req.user.id,'unit.create',id,{name:u.name});
    res.status(201).json({id});
  }));
  app.patch(BASE+'/units/:id',auth,manage,wrap((req,res)=>{
    const u=readUnit(req.body);
    const r=db.prepare('UPDATE units SET name=?,description=? WHERE id=?').run(u.name,u.description,req.params.id);
    if(!r.changes)return fail(res,404,'Birim bulunamadı.');
    audit(req.user.id,'unit.update',req.params.id,{name:u.name});
    res.json({ok:true});
  }));
  app.delete(BASE+'/units/:id',auth,manage,wrap((req,res)=>{
    const u=db.prepare('SELECT * FROM units WHERE id=?').get(req.params.id);
    if(!u)return fail(res,404,'Birim bulunamadı.');
    db.transaction(()=>{
      db.prepare('DELETE FROM units WHERE id=?').run(u.id);
      audit(req.user.id,'unit.delete',u.id,{name:u.name});
    })();
    res.json({ok:true});
  }));
  // Üye listesini değiştirir; yeni üyelere birimin eğitimleri otomatik atanır.
  app.put(BASE+'/units/:id/members',auth,manage,wrap((req,res)=>{
    const u=db.prepare('SELECT * FROM units WHERE id=?').get(req.params.id);
    if(!u)return fail(res,404,'Birim bulunamadı.');
    const ids=req.body?.userIds;
    if(!Array.isArray(ids)||ids.some(x=>typeof x!=='string'))return fail(res,400,'Üye listesi geçersiz.');
    const known=new Set(db.prepare('SELECT id FROM users').all().map(x=>x.id));
    if(ids.some(id=>!known.has(id)))return fail(res,400,'Bilinmeyen kullanıcı.');
    const result=db.transaction(()=>{
      const before=new Set(db.prepare('SELECT user_id FROM user_units WHERE unit_id=?').all(u.id).map(r=>r.user_id));
      db.prepare('DELETE FROM user_units WHERE unit_id=?').run(u.id);
      const ins=db.prepare('INSERT OR IGNORE INTO user_units(user_id,unit_id) VALUES(?,?)');
      let added=0;
      for(const id of new Set(ids)){ins.run(id,u.id);if(!before.has(id))added+=applyTargets({userId:id});}
      audit(req.user.id,'unit.members',u.id,{count:ids.length});
      return {assignmentsAdded:added};
    })();
    res.json({ok:true,...result});
  }));

  // ---------- Atama / tekrar atama ----------
  // restart=true: kişi eğitimi daha önce almış olsa bile yeni döngü başlar. Önceki tamamlama ve
  // sınav sonucu assignment_history tablosuna yazılır (silinmez), personel eğitimi ve sınavı yeniden yapar.
  function assignUsers(trainingId,userIds,{dueDate,reason,restart},actor){
    const ts=now();let created=0,restarted=0,updated=0;
    const exam=db.prepare('SELECT id FROM exams WHERE training_id=? AND active=1').get(trainingId);
    for(const userId of userIds){
      const a=db.prepare('SELECT * FROM training_assignments WHERE training_id=? AND user_id=?').get(trainingId,userId);
      const p=db.prepare('SELECT * FROM training_progress WHERE training_id=? AND user_id=?').get(trainingId,userId);
      if(a&&!restart){
        db.prepare('UPDATE training_assignments SET due_date=?,reason=CASE WHEN ?<>\'\' THEN ? ELSE reason END WHERE training_id=? AND user_id=?')
          .run(dueDate,reason,reason,trainingId,userId);updated++;continue;
      }
      if(a||p){
        const start=a?.cycle_started_at||'';
        const best=exam?db.prepare('SELECT MAX(score) AS s,MAX(passed) AS p FROM exam_attempts WHERE exam_id=? AND user_id=? AND submitted_at IS NOT NULL AND started_at>=?')
          .get(exam.id,userId,start):null;
        db.prepare('INSERT INTO assignment_history(id,training_id,user_id,cycle,assigned_at,due_date,reason,completed_at,view_count,seconds_spent,best_score,passed,closed_at,closed_by,next_reason) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(uuid(),trainingId,userId,a?.cycle||0,a?.cycle_started_at||a?.assigned_at||p?.first_viewed_at||null,a?.due_date||null,a?.reason||'',
            p?.completed_at||null,p?.view_count||0,p?.seconds_spent||0,best?.s??null,best?.p??null,ts,actor,reason);
        db.prepare('DELETE FROM training_progress WHERE training_id=? AND user_id=?').run(trainingId,userId);
        if(exam)db.prepare("UPDATE exam_attempts SET submitted_at=?,answers=answers,score=COALESCE(score,0),correct_count=COALESCE(correct_count,0),total=COALESCE(total,0),passed=COALESCE(passed,0) WHERE exam_id=? AND user_id=? AND submitted_at IS NULL")
          .run(ts,exam.id,userId);
      }
      if(a){
        db.prepare('UPDATE training_assignments SET cycle=cycle+1,cycle_started_at=?,due_date=?,reason=?,assigned_by=?,assigned_at=? WHERE training_id=? AND user_id=?')
          .run(ts,dueDate,reason,actor,ts,trainingId,userId);restarted++;
      }else{
        db.prepare('INSERT INTO training_assignments(training_id,user_id,due_date,assigned_by,assigned_at,cycle,cycle_started_at,reason) VALUES(?,?,?,?,?,?,?,?)')
          .run(trainingId,userId,dueDate,actor,ts,p?2:1,ts,reason);p?restarted++:created++;
      }
    }
    return {created,restarted,updated};
  }
  function readAssignBody(body){
    const userIds=body?.userIds;
    if(!Array.isArray(userIds)||!userIds.length||userIds.length>5000||userIds.some(x=>typeof x!=='string'))throw httpError(400,'Personel seçin.');
    const known=new Set(db.prepare('SELECT id FROM users WHERE active=1').all().map(u=>u.id));
    if(userIds.some(id=>!known.has(id)))throw httpError(400,'Bilinmeyen veya pasif kullanıcı.');
    const dueDate=body.dueDate||null;
    if(dueDate&&!validDate(dueDate))throw httpError(400,'Son tarih geçersiz.');
    return {userIds:[...new Set(userIds)],dueDate,reason:clean(body.reason,500),restart:body.restart===true};
  }
  app.post(BASE+'/trainings/:id/assign',auth,manage,wrap((req,res)=>{
    const t=loadTraining(req.params.id);
    if(!t||t.status==='archived')return fail(res,404,'Eğitim bulunamadı veya arşivde.');
    const input=readAssignBody(req.body);
    if(input.restart&&!input.reason)return fail(res,400,'Tekrar atama için gerekçe yazın.');
    const result=db.transaction(()=>{
      const r=assignUsers(t.id,input.userIds,input,req.user.id);
      if(t.status==='draft')db.prepare("UPDATE trainings SET status='published',updated_at=? WHERE id=?").run(now(),t.id);
      audit(req.user.id,input.restart?'training.reassign':'training.assign',t.id,{...r,reason:input.reason});
      return r;
    })();
    res.json({ok:true,...result});
  }));
  // Metodu seçili personele zorunlu kılar: metoda bağlı eğitim yoksa oluşturulur, varsa yeni döngü başlatılır.
  app.post(BASE+'/methods/:id/require',auth,manage,wrap((req,res)=>{
    const m=db.prepare('SELECT * FROM methods WHERE id=?').get(req.params.id);
    if(!m)return fail(res,404,'Metot bulunamadı.');
    const input=readAssignBody(req.body);
    const result=db.transaction(()=>{
      let t=db.prepare("SELECT * FROM trainings WHERE method_id=? AND status!='archived' ORDER BY created_at LIMIT 1").get(m.id);
      let createdTraining=false;
      if(!t){
        const id=uuid(),ts=now();
        db.prepare("INSERT INTO trainings(id,title,description,category,body,audience,status,created_by,created_at,updated_at,method_id) VALUES(?,?,?,?,?,'assigned','published',?,?,?,?)")
          .run(id,m.id+' · '+m.title+' — Metot Eğitimi',m.standard||'','Metot',
            'Bu eğitim, '+m.id+' metodunun uygulama adımlarını, kritik noktalarını ve durdurma koşullarını kapsar. Metot kartını sonuna kadar okuyun ve "Metodu okudum, anladım" ile onaylayın.',
            req.user.id,ts,ts,m.id);
        t=loadTraining(id);createdTraining=true;
      }else if(t.status==='draft')db.prepare("UPDATE trainings SET status='published' WHERE id=?").run(t.id);
      const r=assignUsers(t.id,input.userIds,{...input,restart:true,reason:input.reason||'Metot zorunlu kılındı'},req.user.id);
      audit(req.user.id,'method.require',m.id,{trainingId:t.id,...r});
      return {trainingId:t.id,createdTraining,...r};
    })();
    res.json({ok:true,...result});
  }));

  // ---------- Kalite raporları ----------
  const reportRows=(where,params)=>db.prepare(`
    SELECT u.id AS user_id,u.full_name,u.username,u.employee_no,u.department,u.role,u.active,
      t.id AS training_id,t.title,t.category,t.status AS training_status,
      a.due_date,a.assigned_at,p.view_count,p.seconds_spent,p.first_viewed_at,p.last_viewed_at,p.completed_at,
      e.id AS exam_id,
      (SELECT COUNT(*) FROM exam_attempts x WHERE x.exam_id=e.id AND x.user_id=u.id AND x.submitted_at IS NOT NULL AND x.started_at>=COALESCE(a.cycle_started_at,'')) AS attempt_count,
      (SELECT MAX(score) FROM exam_attempts x WHERE x.exam_id=e.id AND x.user_id=u.id AND x.submitted_at IS NOT NULL AND x.started_at>=COALESCE(a.cycle_started_at,'')) AS best_score,
      (SELECT MAX(passed) FROM exam_attempts x WHERE x.exam_id=e.id AND x.user_id=u.id AND x.submitted_at IS NOT NULL AND x.started_at>=COALESCE(a.cycle_started_at,'')) AS exam_passed,
      (SELECT MAX(submitted_at) FROM exam_attempts x WHERE x.exam_id=e.id AND x.user_id=u.id) AS last_exam_at,
      a.cycle,a.reason AS assign_reason,t.method_id,a.source,
      (SELECT group_concat(n.name,'|') FROM user_units x JOIN units n ON n.id=x.unit_id WHERE x.user_id=u.id) AS unit_names
    FROM users u CROSS JOIN trainings t
    LEFT JOIN training_assignments a ON a.training_id=t.id AND a.user_id=u.id
    LEFT JOIN training_progress p ON p.training_id=t.id AND p.user_id=u.id
    LEFT JOIN exams e ON e.training_id=t.id AND e.active=1
    WHERE (a.user_id IS NOT NULL OR p.user_id IS NOT NULL) AND ${where}
    ORDER BY u.full_name,t.title`).all(params).map(r=>({...r,...trainingStatus(r)}));
  const rowOut=r=>({userId:r.user_id,fullName:r.full_name,username:r.username,employeeNo:r.employee_no,
    department:r.department,units:r.unit_names?r.unit_names.split('|'):[],source:r.source||'',trainingId:r.training_id,title:r.title,category:r.category,
    assigned:!!r.assigned_at,dueDate:r.due_date,viewCount:r.view_count||0,secondsSpent:r.seconds_spent||0,
    firstViewedAt:r.first_viewed_at,lastViewedAt:r.last_viewed_at,completedAt:r.completed_at,
    hasExam:!!r.exam_id,attemptCount:r.attempt_count||0,bestScore:r.best_score??null,
    examPassed:r.exam_id?!!r.exam_passed:null,lastExamAt:r.last_exam_at,status:r.status,overdue:r.overdue,
    cycle:r.cycle||null,assignReason:r.assign_reason||'',methodId:r.method_id||null});

  // ---------- Ana sayfa paneli ----------
  app.get(BASE+'/dashboard',auth,wrap((req,res)=>{
    const myRows=reportRows('u.id=@id',{id:req.user.id}).map(rowOut);
    const open=db.prepare(`SELECT t.id FROM trainings t WHERE t.status='published' AND t.audience='all'
      AND NOT EXISTS(SELECT 1 FROM training_progress p WHERE p.training_id=t.id AND p.user_id=@u AND p.completed_at IS NOT NULL)
      AND NOT EXISTS(SELECT 1 FROM training_assignments a WHERE a.training_id=t.id AND a.user_id=@u)`).all({u:req.user.id}).length;
    const mine=myRows.filter(r=>r.assigned);
    const results=db.prepare(`SELECT x.score,x.passed,x.submitted_at,t.title,t.id AS training_id FROM exam_attempts x JOIN exams e ON e.id=x.exam_id
      JOIN trainings t ON t.id=e.training_id WHERE x.user_id=? AND x.submitted_at IS NOT NULL ORDER BY x.submitted_at DESC LIMIT 5`).all(req.user.id);
    const out={me:{
      total:mine.length,completed:mine.filter(r=>r.status==='completed').length,overdue:mine.filter(r=>r.overdue).length,
      openAll:open,
      upcoming:mine.filter(r=>r.status!=='completed').sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999')).slice(0,6)
        .map(r=>({trainingId:r.trainingId,title:r.title,category:r.category,dueDate:r.dueDate,status:r.status,overdue:r.overdue,
          cycle:r.cycle,assignReason:r.assignReason,methodId:r.methodId})),
      results:results.map(r=>({trainingId:r.training_id,title:r.title,score:r.score,passed:!!r.passed,submittedAt:r.submitted_at}))}};
    if(canManage(req.user)){
      const rows=reportRows("t.status!='archived' AND u.active=1 AND u.role!='admin'",{}).map(rowOut).filter(r=>r.assigned);
      const people=db.prepare("SELECT COUNT(*) AS n FROM users WHERE active=1 AND role!='admin'").get().n;
      const tried=rows.filter(r=>r.hasExam&&r.attemptCount);
      const scored=rows.filter(r=>r.bestScore!==null);
      const depts=new Map();
      // Birden fazla birimdeki personel her biriminin oranına katılır.
      for(const r of rows)for(const d of (r.units.length?r.units:['Birimsiz'])){const x=depts.get(d)||{name:d,total:0,completed:0,overdue:0};
        x.total++;if(r.status==='completed')x.completed++;if(r.overdue)x.overdue++;depts.set(d,x);}
      const attention=[];
      for(const r of rows){
        const base={userId:r.userId,fullName:r.fullName,department:r.units.join(', '),trainingId:r.trainingId,title:r.title,dueDate:r.dueDate};
        if(r.overdue)attention.push({...base,kind:'overdue',date:r.dueDate});
        else if(r.hasExam&&r.attemptCount&&!r.examPassed)attention.push({...base,kind:'failed',date:r.lastExamAt,score:r.bestScore});
        else if(r.status==='exam_pending')attention.push({...base,kind:'exam_pending',date:r.completedAt});
      }
      const order={overdue:0,failed:1,exam_pending:2};
      attention.sort((a,b)=>order[a.kind]-order[b.kind]||String(a.date).localeCompare(String(b.date)));
      const activity=db.prepare(`
        SELECT * FROM (
          SELECT p.completed_at AS at,'complete' AS kind,u.full_name AS who,t.title,t.id AS training_id,NULL AS score,NULL AS passed,'' AS reason
            FROM training_progress p JOIN users u ON u.id=p.user_id JOIN trainings t ON t.id=p.training_id WHERE p.completed_at IS NOT NULL
          UNION ALL
          SELECT x.submitted_at,'exam',u.full_name,t.title,t.id,x.score,x.passed,'' FROM exam_attempts x JOIN users u ON u.id=x.user_id
            JOIN exams e ON e.id=x.exam_id JOIN trainings t ON t.id=e.training_id WHERE x.submitted_at IS NOT NULL
          UNION ALL
          SELECT a.assigned_at,CASE WHEN a.cycle>1 THEN 'reassign' ELSE 'assign' END,u.full_name,t.title,t.id,NULL,NULL,a.reason
            FROM training_assignments a JOIN users u ON u.id=a.user_id JOIN trainings t ON t.id=a.training_id
        ) ORDER BY at DESC LIMIT 12`).all();
      out.quality={kpi:{people,assignments:rows.length,completed:rows.filter(r=>r.status==='completed').length,
        overdue:rows.filter(r=>r.overdue).length,passRate:tried.length?Math.round(tried.filter(r=>r.examPassed).length/tried.length*100):null,
        averageScore:scored.length?Math.round(scored.reduce((n,r)=>n+r.bestScore,0)/scored.length):null,
        retraining:rows.filter(r=>(r.cycle||1)>1&&r.status!=='completed').length,
        published:db.prepare("SELECT COUNT(*) AS n FROM trainings WHERE status='published'").get().n,
        drafts:db.prepare("SELECT COUNT(*) AS n FROM trainings WHERE status='draft'").get().n},
        units:[...depts.values()].sort((a,b)=>a.name.localeCompare(b.name,'tr')),
        attention:attention.slice(0,12),attentionTotal:attention.length,
        activity:activity.map(a=>({at:a.at,kind:a.kind,who:a.who,title:a.title,trainingId:a.training_id,score:a.score,
          passed:a.passed===null?null:!!a.passed,reason:a.reason}))};
    }
    res.json(out);
  }));

  app.get(BASE+'/reports/employees',auth,manage,wrap((req,res)=>{
    const users=db.prepare('SELECT id,username,full_name,employee_no,department,role,active FROM users ORDER BY full_name').all();
    const rows=reportRows("t.status!='archived'",{});
    const byUser=new Map(users.map(u=>[u.id,{id:u.id,username:u.username,fullName:u.full_name,
      employeeNo:u.employee_no,department:u.department,units:userUnits(u.id),role:u.role,active:!!u.active,
      assigned:0,completed:0,inProgress:0,notStarted:0,overdue:0,examsPassed:0,examsFailed:0,
      scores:[],secondsSpent:0,lastActivity:null}]));
    for(const r of rows){
      const u=byUser.get(r.user_id);if(!u)continue;
      if(r.assigned_at)u.assigned++;
      if(r.status==='completed')u.completed++;
      else if(r.status==='not_started')u.notStarted++;
      else u.inProgress++;
      if(r.overdue)u.overdue++;
      if(r.exam_id&&r.attempt_count){r.exam_passed?u.examsPassed++:u.examsFailed++;}
      if(r.best_score!==null)u.scores.push(r.best_score);
      u.secondsSpent+=r.seconds_spent||0;
      for(const d of [r.last_viewed_at,r.last_exam_at])if(d&&(!u.lastActivity||d>u.lastActivity))u.lastActivity=d;
    }
    res.json({employees:[...byUser.values()].map(({scores,...u})=>({...u,
      averageScore:scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):null}))});
  }));
  app.get(BASE+'/reports/employees/:id',auth,manage,wrap((req,res)=>{
    const u=db.prepare('SELECT id,username,full_name,employee_no,department,role,active FROM users WHERE id=?').get(req.params.id);
    if(!u)return fail(res,404,'Personel bulunamadı.');
    const attempts=db.prepare(`SELECT x.*,t.title AS training_title,t.id AS training_id FROM exam_attempts x
      JOIN exams e ON e.id=x.exam_id JOIN trainings t ON t.id=e.training_id
      WHERE x.user_id=? ORDER BY x.started_at DESC`).all(u.id).map(closeExpired);
    res.json({employee:{id:u.id,username:u.username,fullName:u.full_name,employeeNo:u.employee_no,
      department:u.department,units:userUnits(u.id),role:u.role,active:!!u.active},
      trainings:reportRows('u.id=@id',{id:u.id}).map(rowOut),
      history:db.prepare(`SELECT h.*,t.title,c.full_name AS closed_by_name FROM assignment_history h JOIN trainings t ON t.id=h.training_id
        LEFT JOIN users c ON c.id=h.closed_by WHERE h.user_id=? ORDER BY h.closed_at DESC`).all(u.id).map(h=>({id:h.id,trainingId:h.training_id,
        title:h.title,cycle:h.cycle,assignedAt:h.assigned_at,dueDate:h.due_date,completedAt:h.completed_at,viewCount:h.view_count,
        secondsSpent:h.seconds_spent,bestScore:h.best_score,passed:h.passed===null?null:!!h.passed,closedAt:h.closed_at,
        closedBy:h.closed_by_name,nextReason:h.next_reason})),
      attempts:attempts.map(a=>({...attemptSummary(a),trainingId:a.training_id,trainingTitle:a.training_title}))});
  }));
  app.get(BASE+'/reports/trainings/:id',auth,manage,wrap((req,res)=>{
    const t=loadTraining(req.params.id);
    if(!t)return fail(res,404,'Eğitim bulunamadı.');
    res.json({training:{id:t.id,title:t.title},rows:reportRows('t.id=@id',{id:t.id}).map(rowOut)});
  }));
  app.get(BASE+'/reports/export.csv',auth,manage,wrap((req,res)=>{
    const statusText={completed:'Tamamlandı',exam_pending:'Sınav bekliyor',in_progress:'Devam ediyor',not_started:'Başlamadı'};
    const cell=v=>{
      let s=v===null||v===undefined?'':String(v);
      if(/^[=+\-@\t\r]/.test(s))s="'"+s; // Excel formül enjeksiyonuna karşı
      return '"'+s.replace(/"/g,'""')+'"';
    };
    const date=v=>v?new Date(v).toLocaleString('tr-TR',{timeZone:process.env.TZ||'Europe/Istanbul'}):'';
    const names=unitNames();
    const header=['Sicil No','Ad Soyad','Kullanıcı','Birimler','Eğitim','Kategori','Atandı','Son Tarih','Durum','Gecikmede',
      'Görüntüleme','Süre (dk)','İlk Görüntüleme','Son Görüntüleme','Tamamlanma','Sınav Deneme','En İyi Puan','Sınav Sonucu','Atama Kaynağı','Atama No','Tekrar Gerekçesi'];
    const lines=[header.map(cell).join(';')];
    for(const r of reportRows("t.status!='archived'",{}).map(rowOut)){
      lines.push([r.employeeNo,r.fullName,r.username,r.units.join(', '),r.title,r.category,r.assigned?'Evet':'Hayır',r.dueDate||'',
        statusText[r.status],r.overdue?'Evet':'',r.viewCount,Math.round(r.secondsSpent/60),date(r.firstViewedAt),
        date(r.lastViewedAt),date(r.completedAt),r.hasExam?r.attemptCount:'',r.bestScore??'',
        r.hasExam?(r.examPassed?'Geçti':(r.attemptCount?'Kaldı':'Girmedi')):'Sınav yok',
        r.assigned?(sourceLabel(r.source,names)||'Kişisel'):'',r.cycle||'',r.cycle>1?r.assignReason:''].map(cell).join(';'));
    }
    audit(req.user.id,'report.export','training');
    res.setHeader('Content-Type','text/csv; charset=utf-8');
    res.setHeader('Content-Disposition','attachment; filename="egitim-raporu-'+today()+'.csv"');
    res.send('﻿'+lines.join('\r\n'));
  }));
}
