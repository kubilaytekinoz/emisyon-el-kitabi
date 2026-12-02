import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Sunucusuz, tek dosyalık arayüz demosu: npm run demo:build → dist-demo/labcore-demo.html
const here=path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root:here,
  base:'./',
  plugins:[react()],
  resolve:{alias:[
    {find:/^\.\/api\.js$/,replacement:path.join(here,'mockApi.js')},
    {find:/^\.\/PdfViewer\.jsx$/,replacement:path.join(here,'PdfStub.jsx')}
  ]},
  build:{outDir:path.join(here,'../dist-demo'),emptyOutDir:true,assetsInlineLimit:100000000,
    rollupOptions:{output:{inlineDynamicImports:true}}}
});
