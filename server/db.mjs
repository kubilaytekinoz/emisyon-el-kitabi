import 'dotenv/config';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defaultMethods } from './seed.mjs';

const defaultPath=process.env.NODE_ENV==='production'
  ? '/var/lib/labcore/labcore.sqlite'
  : path.resolve('data/labcore.sqlite');
export const databasePath=path.resolve(process.env.DATABASE_PATH||defaultPath);
fs.mkdirSync(path.dirname(databasePath),{recursive:true,mode:0o700});
// Public repo içinde hiçbir gerçek kullanıcı verisi veya parola saklanmaz.
process.umask(0o077);
export const db=new Database(databasePath,{timeout:5000});
fs.chmodSync(databasePath,0o600);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');
db.pragma('synchronous = NORMAL');

export const uuid=()=>crypto.randomUUID();
export const validUsername=value=>typeof value==='string' && /^[a-z0-9_.-]{3,32}$/.test(value);
export const now=()=>new Date().toISOString();
export const parseJson=(value,fallback)=>{
  try {return JSON.parse(value);} catch {return fallback;}
};

export function audit(actor,action,entity,details={}){
  db.prepare('INSERT INTO audit_events(id,actor_id,action,entity,details,created_at) VALUES(?,?,?,?,?,?)')
    .run(uuid(),actor,action,entity,JSON.stringify(details),now());
}
export function methodFromDb(row){
  return row&&{...row,critical:parseJson(row.critical,[]),
    stop:parseJson(row.stop,[]),phases:parseJson(row.phases,[])};
}
export function sessionFromDb(row){
  return row&&{...row,checks:parseJson(row.checks,{}),
    method_snapshot:parseJson(row.method_snapshot,{phases:[]})};
}
// Roller: admin (her şey), quality (eğitim/sınav yönetimi ve raporlar), personnel (çalışan).
export const ROLES=['admin','quality','personnel'];
const USERS_TABLE="CREATE TABLE IF NOT EXISTS users_new (id TEXT PRIMARY KEY,username TEXT NOT NULL UNIQUE,full_name TEXT NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('admin','quality','personnel')),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at TEXT NOT NULL,employee_no TEXT NOT NULL DEFAULT '',department TEXT NOT NULL DEFAULT '')";
// Eski kurulumlarda users tablosu 'quality' rolünü ve sicil/departman alanlarını içermez.
// SQLite CHECK kısıtı değiştirilemediği için tablo güvenli şekilde yeniden oluşturulur.
function migrateUsers(){
  const sql=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get()?.sql||'';
  if(sql.includes("'quality'"))return;
  db.pragma('foreign_keys = OFF');
  try{
    db.transaction(()=>{
      db.exec('DROP TABLE IF EXISTS users_new');
      db.exec(USERS_TABLE);
      db.exec('INSERT INTO users_new(id,username,full_name,password_hash,role,active,created_at) SELECT id,username,full_name,password_hash,role,active,created_at FROM users');
      db.exec('DROP TABLE users');
      db.exec('ALTER TABLE users_new RENAME TO users');
      const broken=db.prepare('PRAGMA foreign_key_check').all();
      if(broken.length)throw new Error('Kullanıcı tablosu taşıması yabancı anahtar hatası verdi.');
    })();
    console.log('Kullanıcı tablosu kalite rolü ve sicil alanları için güncellendi.');
  }finally{db.pragma('foreign_keys = ON');}
}
function initializeTrainingTables(){
  db.exec([
    "CREATE TABLE IF NOT EXISTS trainings (id TEXT PRIMARY KEY,title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',category TEXT NOT NULL DEFAULT '',body TEXT NOT NULL DEFAULT '',audience TEXT NOT NULL DEFAULT 'assigned' CHECK(audience IN ('all','assigned')),status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),created_by TEXT REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS training_files (id TEXT PRIMARY KEY,training_id TEXT NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,original_name TEXT NOT NULL,mime TEXT NOT NULL,kind TEXT NOT NULL,size INTEGER NOT NULL,sort INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL)",
    "CREATE INDEX IF NOT EXISTS training_files_idx ON training_files(training_id,sort)",
    "CREATE TABLE IF NOT EXISTS training_assignments (training_id TEXT NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,due_date TEXT,assigned_by TEXT REFERENCES users(id),assigned_at TEXT NOT NULL,PRIMARY KEY(training_id,user_id))",
    "CREATE INDEX IF NOT EXISTS assignments_user_idx ON training_assignments(user_id)",
    "CREATE TABLE IF NOT EXISTS training_progress (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,training_id TEXT NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,view_count INTEGER NOT NULL DEFAULT 0,seconds_spent INTEGER NOT NULL DEFAULT 0,video_position REAL NOT NULL DEFAULT 0,first_viewed_at TEXT,last_viewed_at TEXT,completed_at TEXT,PRIMARY KEY(user_id,training_id))",
    "CREATE TABLE IF NOT EXISTS exams (id TEXT PRIMARY KEY,training_id TEXT NOT NULL UNIQUE REFERENCES trainings(id) ON DELETE CASCADE,title TEXT NOT NULL,pass_score INTEGER NOT NULL DEFAULT 70,time_limit_min INTEGER NOT NULL DEFAULT 0,max_attempts INTEGER NOT NULL DEFAULT 0,require_completion INTEGER NOT NULL DEFAULT 1,shuffle INTEGER NOT NULL DEFAULT 1,show_answers INTEGER NOT NULL DEFAULT 0,questions TEXT NOT NULL DEFAULT '[]',active INTEGER NOT NULL DEFAULT 1,version INTEGER NOT NULL DEFAULT 1,updated_by TEXT REFERENCES users(id),updated_at TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS exam_attempts (id TEXT PRIMARY KEY,exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,exam_version INTEGER NOT NULL,questions TEXT NOT NULL,answers TEXT NOT NULL DEFAULT '{}',started_at TEXT NOT NULL,deadline_at INTEGER,submitted_at TEXT,score INTEGER,correct_count INTEGER,total INTEGER,passed INTEGER)",
    "CREATE INDEX IF NOT EXISTS attempts_user_idx ON exam_attempts(user_id,exam_id)"
  ].join(';')+';');
  // Tekrar eğitim (döngü) ve metoda bağlı eğitim alanları; eski kurulumlara eklenir.
  const columns=table=>db.prepare('PRAGMA table_info('+table+')').all().map(c=>c.name);
  const addColumn=(table,name,sql)=>{if(!columns(table).includes(name))db.exec('ALTER TABLE '+table+' ADD COLUMN '+sql);};
  addColumn('training_assignments','cycle','cycle INTEGER NOT NULL DEFAULT 1');
  addColumn('training_assignments','cycle_started_at','cycle_started_at TEXT');
  addColumn('training_assignments','reason',"reason TEXT NOT NULL DEFAULT ''");
  addColumn('trainings','method_id','method_id TEXT REFERENCES methods(id)');
  db.exec("CREATE TABLE IF NOT EXISTS assignment_history (id TEXT PRIMARY KEY,training_id TEXT NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,cycle INTEGER NOT NULL,assigned_at TEXT,due_date TEXT,reason TEXT NOT NULL DEFAULT '',completed_at TEXT,view_count INTEGER NOT NULL DEFAULT 0,seconds_spent INTEGER NOT NULL DEFAULT 0,best_score INTEGER,passed INTEGER,closed_at TEXT NOT NULL,closed_by TEXT REFERENCES users(id),next_reason TEXT NOT NULL DEFAULT '')");
  db.exec('CREATE INDEX IF NOT EXISTS history_user_idx ON assignment_history(user_id,closed_at)');
  // Birimler: bir çalışan birden fazla birimde olabilir; eğitim birime veya herkese atanabilir.
  db.exec("CREATE TABLE IF NOT EXISTS units (id TEXT PRIMARY KEY,name TEXT NOT NULL UNIQUE COLLATE NOCASE,description TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL)");
  db.exec('CREATE TABLE IF NOT EXISTS user_units (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,PRIMARY KEY(user_id,unit_id))');
  db.exec('CREATE INDEX IF NOT EXISTS user_units_unit_idx ON user_units(unit_id)');
  // Kalıcı atama kuralı: unit_id dolu → o birimin üyeleri; all_users=1 → tüm personel. Sonradan katılanlara da uygulanır.
  db.exec("CREATE TABLE IF NOT EXISTS training_targets (id TEXT PRIMARY KEY,training_id TEXT NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,unit_id TEXT REFERENCES units(id) ON DELETE CASCADE,all_users INTEGER NOT NULL DEFAULT 0,due_date TEXT,assigned_by TEXT REFERENCES users(id),assigned_at TEXT NOT NULL)");
  db.exec('CREATE INDEX IF NOT EXISTS targets_training_idx ON training_targets(training_id)');
  addColumn('training_assignments','source',"source TEXT NOT NULL DEFAULT ''");
  if(db.prepare('SELECT COUNT(*) AS n FROM units').get().n===0){
    const insert=db.prepare('INSERT OR IGNORE INTO units(id,name,created_at) VALUES(?,?,?)');
    for(const name of ['Laboratuvar','Raporlama','Analiz','Numune Alımı – Emisyon','Numune Alımı – Su','İSG'])insert.run(uuid(),name,now());
    // Eski "departman" değerleri birime dönüştürülür.
    for(const row of db.prepare("SELECT id,department FROM users WHERE department<>''").all()){
      insert.run(uuid(),row.department,now());
      const unit=db.prepare('SELECT id FROM units WHERE name=?').get(row.department);
      db.prepare('INSERT OR IGNORE INTO user_units(user_id,unit_id) VALUES(?,?)').run(row.id,unit.id);
    }
  }
  if(!db.prepare('PRAGMA table_info(training_files)').all().some(c=>c.name==='preview')){
    db.exec('ALTER TABLE training_files ADD COLUMN preview TEXT');
    // Önceki sürümde Office dosyaları yalnızca indirilebilir olarak kaydediliyordu.
    db.exec("UPDATE training_files SET kind='office' WHERE kind='download' AND lower(original_name) GLOB '*.[dpx][ol][cst]*'");
  }
}
export function userUnits(userId){
  return db.prepare('SELECT u.id,u.name FROM user_units x JOIN units u ON u.id=x.unit_id WHERE x.user_id=? ORDER BY u.name').all(userId);
}
export function initializeDatabase(){
  db.exec([
    USERS_TABLE.replace('users_new','users'),
    "CREATE TABLE IF NOT EXISTS auth_sessions (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON auth_sessions(expires_at)",
    "CREATE TABLE IF NOT EXISTS methods (id TEXT PRIMARY KEY,title TEXT NOT NULL,standard TEXT NOT NULL,category TEXT,risk TEXT,summary TEXT,critical TEXT NOT NULL DEFAULT '[]',stop TEXT NOT NULL DEFAULT '[]',phases TEXT NOT NULL DEFAULT '[]',version INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL,updated_by TEXT REFERENCES users(id))",
    "CREATE TABLE IF NOT EXISTS field_sessions (id TEXT PRIMARY KEY,method_id TEXT NOT NULL REFERENCES methods(id),method_snapshot TEXT NOT NULL,user_id TEXT NOT NULL REFERENCES users(id),facility TEXT NOT NULL,sampling_point TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress','completed')),checks TEXT NOT NULL DEFAULT '{}',notes TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,completed_at TEXT)",
    "CREATE INDEX IF NOT EXISTS fields_user_updated_idx ON field_sessions(user_id,updated_at)",
    "CREATE TABLE IF NOT EXISTS audit_events (id TEXT PRIMARY KEY,actor_id TEXT REFERENCES users(id),action TEXT NOT NULL,entity TEXT NOT NULL,details TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL)"
  ].join(';')+';');
  migrateUsers();
  initializeTrainingTables();

  if(db.prepare('SELECT COUNT(*) AS n FROM users').get().n===0){
    const username=process.env.ADMIN_USERNAME?.trim().toLowerCase();
    const password=process.env.ADMIN_PASSWORD;
    if(!validUsername(username)||typeof password!=='string'||password.length<10)
      throw new Error('İlk kurulum için ADMIN_USERNAME ve en az 10 karakterli ADMIN_PASSWORD gereklidir. Şifreyi GitHub’a yazmayın.');
    db.prepare('INSERT INTO users(id,username,full_name,password_hash,role,active,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(uuid(),username,'Sistem Yöneticisi',bcrypt.hashSync(password,12),'admin',1,now());
    console.log('İlk yönetici hesabı oluşturuldu:',username);
  }
  if(db.prepare('SELECT COUNT(*) AS n FROM methods').get().n===0){
    const insert=db.prepare(
      'INSERT INTO methods(id,title,standard,category,risk,summary,critical,stop,phases,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)'
    );
    db.transaction(()=>{
      for(const m of defaultMethods){
        insert.run(m.id,m.title,m.standard,m.category,m.risk,m.summary,
          JSON.stringify(m.critical),JSON.stringify(m.stop),JSON.stringify(m.phases),now());
      }
    })();
    console.log(defaultMethods.length+' taslak metot kartı yüklendi.');
  }
  db.prepare('DELETE FROM auth_sessions WHERE expires_at <= ?').run(Date.now());
}

// Eğitim dosyaları (video, PDF, görsel) veritabanının yanında, web kökünün dışında saklanır.
export const uploadDir=path.resolve(process.env.UPLOAD_DIR||path.join(path.dirname(databasePath),'uploads'));
fs.mkdirSync(uploadDir,{recursive:true,mode:0o700});
