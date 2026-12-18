#!/usr/bin/env node
// Servicio local de notificaciones automáticas por WhatsApp — Tienda de vestidos
// Uso: node servidor_notificaciones.js   (sin dependencias, requiere Node 18+)
const http=require('http'),fs=require('fs'),path=require('path');
const DIR=__dirname,PORT=+process.env.PORT||3000;
const F_DATA=path.join(DIR,'datos.json'),F_CFG=path.join(DIR,'config.json'),F_HTML=path.join(DIR,'control_de_reservas.html');
const DEF={proveedor:'simulacion',intervaloSegundos:60,repetir:'una_vez',indicativoPais:'57',accesoRed:true,clave:'',
  meta:{token:'',phoneNumberId:'',plantilla:'aviso_vencimiento_alquiler',idioma:'es'},
  twilio:{accountSid:'',authToken:'',desde:'whatsapp:+14155238886',contentSid:''}};
const readJSON=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){return d}};
const writeJSON=(f,o)=>{fs.writeFileSync(f+'.tmp',JSON.stringify(o,null,1));fs.renameSync(f+'.tmp',f)};
const CFG=()=>{const c=readJSON(F_CFG,{});return{...DEF,...c,meta:{...DEF.meta,...c.meta},twilio:{...DEF.twilio,...c.twilio}}};
if(!fs.existsSync(F_CFG))writeJSON(F_CFG,DEF);
function seed(){try{const t=fs.readFileSync(F_HTML,'utf8');return JSON.parse(t.match(/const SEED = (.*);\r?\nconst COLS/)[1])}catch(e){return{rows:[],log:[],cfg:{multa:10000,plazo:3,clases:[],tipos:[],negocio:'',plantilla:''}}}}
let ST=readJSON(F_DATA,null)||seed();writeJSON(F_DATA,ST);
const pad=n=>String(n).padStart(2,'0');
const fmt=d=>d?`${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`:'';
const cop=n=>'$ '+Math.round(n).toLocaleString('es-CO');
function calc(r){const now=new Date(),alq=r.alq?new Date(r.alq):null,ret=r.ret?new Date(r.ret):null,compra=r.tipo==='Compra',c={...r,alqD:alq};
  c.limD=(alq&&r.tipo&&!compra)?new Date(alq.getTime()+ST.cfg.plazo*864e5):null;
  c.dias=(c.limD&&!compra)?Math.max(0,Math.ceil(((ret||now)-c.limD)/864e5)):'';
  c.estado=!r.nombre?'':compra?'Compra':!c.limD?'Sin fecha límite':ret?(c.dias>0?'Devuelto con retraso':'Devuelto a tiempo'):(now>c.limD?'Vencido':'En plazo');
  c.multa=c.dias===''?'':c.dias*ST.cfg.multa;return c}
const waNum=(t,cc)=>{let d=String(t||'').replace(/\D/g,'');if(d.length===10)d=cc+d;return d};
function params(c){return{nombre:c.nombre,fecha_alquiler:fmt(c.alqD),fecha_limite:fmt(c.limD),dias:String(c.dias),multa:cop(c.multa)+' COP'}}
function texto(c){const p={...params(c),negocio:ST.cfg.negocio,tipo:c.tipo.toLowerCase(),clase:c.clase.toLowerCase(),tarifa:cop(ST.cfg.multa)};
  return ST.cfg.plantilla.replace(/\{(\w+)\}/g,(m,k)=>k in p?p[k]:m)}
async function enviar(c,to,cfg){
  const txt=texto(c),p=params(c);
  if(cfg.proveedor==='simulacion')return{ok:true,detalle:'SIMULACIÓN (no se envió nada real)',mensaje:txt};
  if(cfg.proveedor==='meta'){const m=cfg.meta;if(!m.token||!m.phoneNumberId)throw new Error('Falta token o phoneNumberId de Meta en config.json');
    const r=await fetch(`https://graph.facebook.com/v21.0/${m.phoneNumberId}/messages`,{method:'POST',headers:{Authorization:'Bearer '+m.token,'Content-Type':'application/json'},
      body:JSON.stringify({messaging_product:'whatsapp',to,type:'template',template:{name:m.plantilla,language:{code:m.idioma},components:[{type:'body',parameters:[p.nombre,p.fecha_alquiler,p.fecha_limite,p.dias,p.multa].map(text=>({type:'text',text}))}]}})});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error('Meta: '+(j.error&&j.error.message||r.status));return{ok:true,detalle:'Meta id '+(j.messages&&j.messages[0]&&j.messages[0].id),mensaje:txt}}
  if(cfg.proveedor==='twilio'){const t=cfg.twilio;if(!t.accountSid||!t.authToken)throw new Error('Falta accountSid o authToken de Twilio en config.json');
    const b=new URLSearchParams({From:t.desde,To:'whatsapp:+'+to});
    if(t.contentSid){b.set('ContentSid',t.contentSid);b.set('ContentVariables',JSON.stringify({1:p.nombre,2:p.fecha_alquiler,3:p.fecha_limite,4:p.dias,5:p.multa}))}else b.set('Body',txt);
    const r=await fetch(`https://api.twilio.com/2010-04-01/Accounts/${t.accountSid}/Messages.json`,{method:'POST',headers:{Authorization:'Basic '+Buffer.from(t.accountSid+':'+t.authToken).toString('base64')},body:b});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error('Twilio: '+(j.message||r.status));return{ok:true,detalle:'Twilio sid '+j.sid,mensaje:txt}}
  throw new Error('Proveedor desconocido: '+cfg.proveedor)}
let last={cuando:null,enviados:0,errores:0,pendientes:0},running=false;
async function tick(){
  if(running)return last;running=true;const cfg=CFG();let ok=0,err=0,pend=0;
  try{for(const r of ST.rows){const c=calc(r);if(c.estado!=='Vencido')continue;
    const mine=ST.log.filter(l=>l.rowId===c.id&&l.modo==='automatico'&&l.alq===r.alq);
    const hoy=new Date().toDateString();
    const yaOk=mine.some(l=>l.estado==='ok'&&(cfg.repetir==='diario'?new Date(l.fecha).toDateString()===hoy:true));
    if(yaOk)continue;
    const ult=mine.filter(l=>l.estado==='error').pop();if(ult&&Date.now()-new Date(ult.fecha)<15*60000)continue; // reintento cada 15 min
    pend++;const to=waNum(c.tel,cfg.indicativoPais);const e={rowId:c.id,alq:r.alq,fecha:new Date().toISOString(),tel:to,dias:c.dias,multa:c.multa,modo:'automatico',proveedor:cfg.proveedor};
    try{if(to.length<11)throw new Error('Teléfono inválido: '+c.tel);const x=await enviar(c,to,cfg);Object.assign(e,{estado:'ok',detalle:x.detalle,mensaje:x.mensaje});ok++}
    catch(ex){Object.assign(e,{estado:'error',detalle:String(ex.message||ex)});err++}
    ST.log.push(e);writeJSON(F_DATA,ST);console.log(`[${new Date().toLocaleString('es-CO')}] ${e.estado.toUpperCase()} ${c.nombre} → +${to} · ${e.detalle}`)}
  }finally{running=false}
  last={cuando:new Date().toISOString(),enviados:ok,errores:err,pendientes:pend};return last}
const body=req=>new Promise(res=>{let b='';req.on('data',d=>b+=d);req.on('end',()=>{try{res(JSON.parse(b||'{}'))}catch(e){res({})}})});
http.createServer(async(req,res)=>{
  const cl=CFG().clave;
  if(cl){const a=(req.headers.authorization||'').split(' ')[1]||'';const pw=Buffer.from(a,'base64').toString().split(':').slice(1).join(':');
    if(pw!==cl){res.writeHead(401,{'WWW-Authenticate':'Basic realm="Control de Reservas"'});return res.end('Clave requerida')}}
  const j=(o,s=200)=>{res.writeHead(s,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(o))};
  const u=req.url.split('?')[0];
  if(req.method==='GET'&&(u==='/'||u==='/index.html')){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(fs.readFileSync(F_HTML))}
  if(u==='/api/state'&&req.method==='GET')return j(ST);
  if(u==='/api/state'&&req.method==='POST'){const b=await body(req);if(b.rows&&b.cfg){ST.rows=b.rows;ST.cfg=b.cfg;writeJSON(F_DATA,ST)}return j({ok:true})}
  if(u==='/api/log'&&req.method==='POST'){const b=await body(req);ST.log.push(b);writeJSON(F_DATA,ST);return j({ok:true})}
  if(u==='/api/status'){const c=CFG();return j({proveedor:c.proveedor,repetir:c.repetir,intervalo:c.intervaloSegundos,ultimo:last})}
  if(u==='/api/run'&&req.method==='POST')return j(await tick());
  j({error:'no encontrado'},404)}).listen(PORT,CFG().accesoRed?'0.0.0.0':'127.0.0.1',()=>{
  const c=CFG();const ips=[];for(const l of Object.values(require('os').networkInterfaces()))for(const i of l||[])if(i.family==='IPv4'&&!i.internal)ips.push(i.address);
  console.log(`\nControl de Reservas · notificaciones automáticas\nAbre la app en este equipo: http://localhost:${PORT}\n`+(c.accesoRed?`Desde un celular conectado al mismo Wi-Fi: ${ips.map(x=>'http://'+x+':'+PORT).join('  ')||'(sin red detectada)'}\n`+(c.clave?'Acceso protegido con clave (usuario: cualquiera).\n':'AVISO: acceso por red SIN clave. Defina "clave" en config.json.\n'):'')+`Proveedor: ${c.proveedor} · revisión cada ${c.intervaloSegundos}s · repetir: ${c.repetir}\n`);
  tick();(function loop(){setTimeout(async()=>{await tick();loop()},Math.max(15,CFG().intervaloSegundos)*1000)})()});
