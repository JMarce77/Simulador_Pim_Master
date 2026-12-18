// Ejecutar con Electron y una PWA generada en la carpeta hermana.
const {app,BrowserWindow,session}=require('electron'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../app-pwa');
app.setPath('userData',fs.mkdtempSync(path.join(app.getPath('temp'),'pim-prueba-')));
const server=http.createServer((req,res)=>{
 const f=path.resolve(root,'.'+(req.url==='/'?'/index.html':req.url));
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.webmanifest':'application/manifest+json','.png':'image/png','.woff2':'font/woff2'})[path.extname(f)]||'application/octet-stream');
 fs.createReadStream(f).pipe(res);
});
const win=()=>new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,session:session.defaultSession}});
app.whenReady().then(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const url='http://127.0.0.1:'+server.address().port+'/';
 const w=win(),ev=s=>w.webContents.executeJavaScript(s);
 await w.loadURL(url);
 assert.equal(await ev('pimApp.info().then(x=>x.version)'),'1.2.2');
 await ev('navigator.serviceWorker.ready.then(()=>true)');
 const b=win();await b.loadURL(url);assert.equal(await b.webContents.executeJavaScript('pimApp.alumnos.listar().then(()=>false,e=>e.message.includes("pestaña"))'),true);b.destroy();
 console.log('OK exclusión entre pestañas');
 const data=await ev(`(async()=>{
 const txt=JSON.stringify({formato:'simulador-pim-master-copia',version:1,alumnos:[1,2].map(n=>({id:'alumno00'+n,nombre:'Test'+n,apellidos:'Prueba'})),practicas:[]});
 const put=IDBObjectStore.prototype.put;let n=0, fallo=false;
 IDBObjectStore.prototype.put=function(...args){if(++n===2)throw Error('Fallo simulado');return put.apply(this,args)};
 try{await pimApp.copia.importar(txt)}catch{fallo=true}finally{IDBObjectStore.prototype.put=put}
 const antes=(await pimApp.alumnos.listar()).length;
 const db=await new Promise(ok=>{const r=indexedDB.open('simulador-pim-master');r.onsuccess=()=>ok(r.result)});
 const disco=await new Promise(ok=>{const r=db.transaction('datos').objectStore('datos').count();r.onsuccess=()=>ok(r.result)});db.close();
 const a=await pimApp.copia.importar(txt),b=await pimApp.copia.importar(txt);
 const p=await pimApp.practicas.iniciar({alumnoId:'alumno001',escenarioId:1,escenarioTitulo:'E1',pasosTotales:2});
 await pimApp.practicas.actualizar(p.id,{mediciones:Array(41).fill({mode:'TIME'}),pasosCompletados:0,puntos:0,violacionesSeguridad:0});
 return [fallo,antes,disco,a.alumnos.nuevos,b.alumnos.existentes,(await pimApp.practicas.obtener(p.id)).mediciones.length]
 })()`);
 assert.deepEqual(data,[true,0,0,2,2,41]);console.log('OK reversión memoria y disco, importación, duplicados, 41 medidas');
 const descarga=()=>new Promise(ok=>session.defaultSession.once('will-download',(_,item)=>{item.setSavePath(path.join(app.getPath('userData'),item.getFilename()));item.once('done',(_,s)=>ok(s==='completed'?item.getSavePath():''))}));
 let espera=descarga();const r=await ev('pimApp.copia.exportar()');const copia=JSON.parse(fs.readFileSync(await espera,'utf8'));assert.equal(copia.alumnos.length,2);
 assert.equal(await ev('pimApp.copia.ultima()'),null);await ev('pimApp.copia.confirmar('+JSON.stringify(r.creadoEn)+')');
 espera=descarga();await ev('captureScreenSnapshot()');assert.equal(fs.readFileSync(await espera).subarray(1,4).toString(),'PNG');
 console.log('OK descarga JSON, confirmación y PNG');
 server.close();server.closeAllConnections();
 await w.loadURL(url);assert.equal(await ev('pimApp.copia.ultima()'),r.creadoEn);assert.equal(await ev('pimApp.alumnos.listar().then(a=>a.length)'),2);
 console.log('OK reinicio sin servidor, persistencia, caché',await ev('caches.keys()'));
 const log=await ev(fs.readFileSync(path.join(__dirname,'driver_pagina.js'),'utf8'));
 const notas=log.filter(l=>/^E\d+ /.test(l));console.log(notas);assert.equal(notas.filter(l=>/^E\d+ (\d+)\/\1\b/.test(l)).length,10);
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
setTimeout(()=>app.exit(2),150000);
