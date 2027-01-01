const fs=require('fs'),path=require('path');const d=process.argv[2];
const r=require('esbuild').buildSync({entryPoints:[path.join(d,'src/main.js')],bundle:true,minify:true,write:false,format:'iife',loader:{'.glb':'binary'},nodePaths:[path.join(__dirname,'node_modules')],legalComments:'inline',charset:'utf8'});
const js=r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
fs.writeFileSync(path.join(d,'index.html'),fs.readFileSync(path.join(d,'src/page.html'),'utf8').replace('/*BUNDLE*/',()=>js));
