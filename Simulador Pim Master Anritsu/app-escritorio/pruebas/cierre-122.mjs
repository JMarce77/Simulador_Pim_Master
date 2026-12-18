// Solo contra una extracción del instalador con Update.exe en el directorio padre.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {setTimeout as espera} from 'node:timers/promises';
const exe=path.resolve(process.argv[2]);
assert(fs.existsSync(path.resolve(path.dirname(exe),'../Update.exe')));
const perfil=fs.mkdtempSync(path.join(os.tmpdir(),'pim-cierre-'));
const proc=spawn(exe,['--depuracion','--remote-debugging-port=9361','--user-data-dir='+perfil]);
try {
  let tab;
  for(let i=0;i<100&&!tab;i++){
    await espera(150);
    try {tab=(await (await fetch('http://127.0.0.1:9361/json/list')).json()).find(x=>x.url==='app://simulador/index.html')}catch{}
  }
  assert(tab);
  const ws=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise(ok=>ws.onopen=ok);
  let id=0;
  function evaluar(expression){
    return new Promise((ok,mal)=>{
      const n=++id;
      ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id===n){if(m.result.exceptionDetails)mal(Error(m.result.exceptionDetails.text));else ok(m.result.result.value)}};
      ws.send(JSON.stringify({id:n,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));
    });
  }
  await espera(1000);
  assert.equal(await evaluar('(async()=>{if((await pimApp.alumnos.listar()).length)throw Error("Perfil ocupado");const a=await pimApp.alumnos.crear({nombre:"Prueba",apellidos:"Cierre"});await pimApp.alumnos.establecerActivo(a.id);return true})()'),true);
  await evaluar('setTimeout(()=>location.reload(),50);true');
  await espera(1400);
  assert(await evaluar('!!pimPlataforma.estado().alumnoActivo'));
  await evaluar('selectTrainingScenario(2);toggleMeasurement();setPortAttachment("OPEN");window.close();true');
  for(let i=0;i<80&&proc.exitCode===null;i++)await espera(100);
  assert.equal(proc.exitCode,0);
  const registros=Object.values(JSON.parse(fs.readFileSync(path.join(perfil,'practicas.json'))));
  assert.equal(registros.length,1);assert.equal(registros[0].violacionesSeguridad,1);
  console.log('OK cierre en el mismo turno de la acción. Incidencia recuperada del disco.');
}finally{if(proc.exitCode===null)proc.kill()}
