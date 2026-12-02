// dist-demo içindeki derlemeyi tek, bağımsız bir HTML dosyasına dönüştürür.
import fs from 'node:fs';
import path from 'node:path';
const dir=path.resolve('dist-demo');
const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
const css=[...html.matchAll(/href="\.\/(assets\/[^"]+\.css)"/g)].map(m=>fs.readFileSync(path.join(dir,m[1]),'utf8')).join('\n');
const js=[...html.matchAll(/src="\.\/(assets\/[^"]+\.js)"/g)].map(m=>fs.readFileSync(path.join(dir,m[1]),'utf8')).join('\n');
const out=`<title>EgeTest Portal Demosu</title>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>${css}</style>
<div id="root"></div>
<script type="module">${js.replace(/<\/script/gi,'<\\/script')}</script>
`;
fs.writeFileSync(path.join(dir,'labcore-demo.html'),out);
console.log('dist-demo/labcore-demo.html',Math.round(out.length/1024)+' KB');
