// Açık / koyu mod: kullanıcının seçimi saklanır; seçim yoksa cihaz ayarı kullanılır.
const KEY='egetest-theme';
export function storedTheme(){try{return localStorage.getItem(KEY);}catch{return null;}}
export function systemTheme(){return window.matchMedia?.('(prefers-color-scheme: dark)').matches?'dark':'light';}
export function applyTheme(theme){document.documentElement.dataset.theme=theme;}
export function setTheme(theme){applyTheme(theme);try{localStorage.setItem(KEY,theme);}catch{}}
export function initTheme(){
  applyTheme(storedTheme()||systemTheme());
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change',e=>{if(!storedTheme())applyTheme(e.matches?'dark':'light');});
}
