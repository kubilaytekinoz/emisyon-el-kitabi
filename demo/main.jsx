// DEMO giriş noktası: gerçek App + rol değiştirme çubuğu.
import React,{useEffect,useState} from 'react';
import { createRoot } from 'react-dom/client';
import App from '../src/App.jsx';
import '../src/styles.css';
import '../src/theme.css';
import { initTheme } from '../src/theme.js';
initTheme();
import './demo.css';
import { setDemoUser } from './mockApi.js';

const ROLES=[
  {id:'u-burak',label:'Çalışan',who:'Burak Arslan'},
  {id:'u-kalite',label:'Kalite',who:'Ayşe Yılmaz'},
  {id:'u-admin',label:'Yönetici',who:'Sistem Yöneticisi'}
];
function Demo(){
  const [key,setKey]=useState(0);
  const [active,setActive]=useState(null);
  const [target,setTarget]=useState(null);
  // Önce eski ekran kapanır (son süre bildirimi eski kullanıcıya yazılır), sonra yeni rol açılır.
  useEffect(()=>{if(!target)return;setDemoUser(target);setActive(target);setKey(k=>k+1);setTarget(null);window.scrollTo(0,0);},[target]);
  return <>
    {!target&&<App key={key}/>}
    <div className="demo-bar" role="group" aria-label="Demo rolü">
      <span className="demo-tag">Demo</span>
      <span className="demo-hint">Kimin gözünden bakalım?</span>
      {ROLES.map(r=><button key={r.id} className={active===r.id?'on':''} onClick={()=>setTarget(r.id)} title={r.who}>{r.label}</button>)}
    </div>
    <div id="demo-note" className="demo-note" hidden/>
  </>;
}
createRoot(document.getElementById('root')).render(<Demo/>);
