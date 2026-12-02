import React,{useEffect,useRef,useState} from 'react';
// pdf.js sayfaları <canvas> üzerine çizer; tarayıcının PDF eklentisine ihtiyaç duymaz.
// Böylece Android/iPhone dahil her cihazda Word, PowerPoint ve PDF içerikleri sayfada görünür.
// Eski telefonlarla uyum için "legacy" derleme kullanılır ve yalnızca gerektiğinde yüklenir.
let loader=null;
function loadPdfJs(){
  if(!loader)loader=Promise.all([
    import('pdfjs-dist/legacy/build/pdf.min.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
  ]).then(([lib,worker])=>{lib.GlobalWorkerOptions.workerSrc=worker.default;return lib;});
  return loader;
}
function PdfPage({doc,number,width}){
  const canvas=useRef(null);const box=useRef(null);
  const [visible,setVisible]=useState(number<=2);
  const [ratio,setRatio]=useState(1.414);
  useEffect(()=>{
    if(visible)return;
    const io=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){setVisible(true);io.disconnect();}},{rootMargin:'600px'});
    io.observe(box.current);return ()=>io.disconnect();
  },[visible]);
  useEffect(()=>{
    if(!visible||!width)return;
    let task=null,cancelled=false;
    doc.getPage(number).then(page=>{
      if(cancelled)return;
      const base=page.getViewport({scale:1});
      setRatio(base.height/base.width);
      const dpr=Math.min(window.devicePixelRatio||1,2);
      const viewport=page.getViewport({scale:width/base.width*dpr});
      const c=canvas.current;c.width=viewport.width;c.height=viewport.height;
      task=page.render({canvasContext:c.getContext('2d'),viewport});
      task.promise.catch(()=>{});
    });
    return ()=>{cancelled=true;task?.cancel();};
  },[visible,width,doc,number]);
  return <div ref={box} className="pdf-page" style={{width,height:width*ratio}}>
    {visible&&<canvas ref={canvas} style={{width:'100%',height:'100%'}}/>}<span className="pdf-page-no">{number}</span></div>;
}
export default function PdfViewer({url,title}){
  const wrap=useRef(null);
  const [doc,setDoc]=useState(null);
  const [error,setError]=useState(false);
  const [width,setWidth]=useState(0);
  useEffect(()=>{
    let task=null,alive=true;setDoc(null);setError(false);
    loadPdfJs().then(lib=>{
      if(!alive)return;
      task=lib.getDocument({url,withCredentials:true,isEvalSupported:false,useSystemFonts:true});
      return task.promise.then(d=>alive&&setDoc(d));
    }).catch(()=>alive&&setError(true));
    return ()=>{alive=false;task?.destroy();};
  },[url]);
  useEffect(()=>{
    const el=wrap.current;if(!el)return;
    const measure=()=>setWidth(Math.max(200,el.clientWidth-24));
    measure();const ro=new ResizeObserver(measure);ro.observe(el);return ()=>ro.disconnect();
  },[]);
  return <div ref={wrap} className="pdf-viewer" aria-label={title}>
    {error?<p className="muted table-empty">Belge görüntülenemedi. "İndir" ile açabilirsiniz.</p>:
     !doc?<div className="spinner center-spinner"/>:
     Array.from({length:doc.numPages},(_,i)=><PdfPage key={i} doc={doc} number={i+1} width={width}/>)}
  </div>;
}
