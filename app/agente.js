// Agente de Comunicação TEF 4.1.8 - PinPad pela REDE (sem ADB/USB) | painel em http://localhost:3002
const { execFile } = require('child_process'), http = require('http'), fs = require('fs'), path = require('path');
const SRV = process.env.SRV || 'http://localhost:3000', UI = +process.env.UIPORT || 3002;
const dir = process.env.RMC_DATA || path.join((process.pkg || typeof __dirname === 'undefined') ? path.dirname(process.execPath) : __dirname, 'data'); fs.mkdirSync(dir, { recursive: true });
const FLAG = path.join(dir, 'tef.flag'), LOG = path.join(dir, 'agente.log');
let hist = [], lastStatus = '', lastLog = 0;
const stamp = t => new Date(t || Date.now()).toLocaleTimeString('pt-BR');
const log = (m, t) => { hist.push(stamp(t) + ' - ' + m); if (hist.length > 300) hist.shift(); fs.appendFileSync(LOG, new Date().toISOString() + ' ' + m + '\n'); };
const ativo = () => { try { return fs.readFileSync(FLAG, 'utf8').trim() !== 'off'; } catch { return true; } };
const get = async p => (await fetch(SRV + p)).json();
async function ciclo() {
  let s; try { s = await get('/api/tef/status'); } catch { s = { status: 'ERRO', msg: 'Servidor do RMC indisponível' }; }
  if (s.status !== lastStatus) { lastStatus = s.status; log('Status: ' + s.status + (s.msg ? ' - ' + s.msg : '')); }
  try { const r = await get('/api/tef/log?since=' + lastLog); for (const x of r.log) { lastLog = x.id; log(x.m, x.t); } } catch {}
}
setInterval(ciclo, 1000); ciclo(); log('Agente TEF 4.1.8 iniciado (PinPad pela rede)');
const uac = () => new Promise(r => execFile('powershell', ['-NoProfile', '-Command', `Start-Process cmd -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '/c echo off> "${FLAG}"'`], { windowsHide: true }, e => r(!e && !ativo())));
const J = (res, o) => { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
const page = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>RMC Agente de Comunicação TEF 4.1.8</title><link rel="icon" href="http://localhost:3000/favicon.png"><style>
body{margin:0;font:14px "Segoe UI",Arial;background:linear-gradient(#dbe9fb,#b9d2f1);color:#0a2a5e;padding:14px}h2{margin:0 0 8px;font-size:18px}
#s{font-size:20px;font-weight:700;padding:8px;background:#fff;border:1px solid #1d4f9c;border-radius:4px}.g{color:#1a8a3a}.r{color:#c22}.y{color:#b37400}
button{font:inherit;padding:9px 12px;border:1px solid #1d4f9c;border-radius:4px;background:linear-gradient(#fff,#cfe0f6);cursor:pointer}.p{background:linear-gradient(#4f93e3,#1c58b0);color:#fff}
pre{background:#fff;border:1px solid #1d4f9c;height:190px;overflow:auto;padding:8px;margin:8px 0 0}.b{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}</style></head><body>
<h2>RMC Agente de Comunicação TEF 4.1.8</h2><div id="s">…</div><div id="i" style="margin:6px 0"></div>
<div class="b"><button class="p" onclick="a('ativar')">Ativar TEF</button><button onclick="a('desativar')">Desativar TEF</button><button onclick="a('testar')">Testar Conexão</button><button onclick="cfg()">Configurações</button><button onclick="hi()">Histórico</button></div>
<b>Histórico de Comunicação:</b><pre id="h"></pre><script>
async function r(){const d=await(await fetch('/api/s')).json();const c={'CONECTADO':'g','DESCONECTADO':'r','AUTORIZAÇÃO PENDENTE':'y','ERRO':'r'}[d.status]||'';
 document.getElementById('s').innerHTML='Status da rede: <span class="'+c+'">'+d.status+'</span>';document.getElementById('i').textContent='PinPad: '+(d.disp||'—')+' | TEF: '+(d.ativo?'ATIVO':'DESATIVADO')+(d.msg?' | '+d.msg:'');
 const h=document.getElementById('h');h.textContent=d.hist.join('\\n');h.scrollTop=1e6}
async function a(x){const d=await(await fetch('/api/'+x,{method:'POST'})).json();if(d.aviso)alert(d.aviso);r()}
async function cfg(){const d=await(await fetch('/api/cfg')).json();alert('Servidor RMC: '+d.srv+'\\nEndereço para o PinPad (HTTPS): '+d.enderecos+'\\nChave: '+d.chave+'\\nPorta do painel: '+d.ui+'\\nArquivo de estado: '+d.flag+'\\nLog: '+d.log)}
async function hi(){const d=await(await fetch('/api/log')).text();const w=window.open('','_blank');w.document.write('<pre>'+d.replace(/</g,'&lt;')+'</pre>')}
setInterval(r,1000);r()</script></body></html>`;
http.createServer(async (req, res) => {
  const u = req.url.split('?')[0];
  if (u === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(page); }
  if (u === '/api/s') { let s = { status: 'ERRO', msg: 'Servidor do RMC indisponível' }; try { s = await get('/api/tef/status'); } catch {} return J(res, { ...s, ativo: ativo(), hist }); }
  if (u === '/api/ativar') { fs.writeFileSync(FLAG, 'on'); log('TEF ativado'); return J(res, {}); }
  if (u === '/api/desativar') { log('Solicitando permissão de administrador (UAC)...'); const ok = await uac(); log(ok ? 'TEF desativado (administrador autorizou)' : 'TEF continua ativo (UAC negado ou indisponível)'); return J(res, ok ? {} : { aviso: 'Permissão de administrador negada. O TEF continua ativo.' }); }
  if (u === '/api/testar') {
    log('Testando conexão com o PinPad...'); let s = {};
    for (let i = 0; i < 8; i++) { try { s = await get('/api/tef/status'); } catch { s = { status: 'ERRO' }; } if (s.status === 'CONECTADO') break; await new Promise(r => setTimeout(r, 1000)); }
    log('Teste de conexão: ' + s.status + (s.msg ? ' - ' + s.msg : '')); return J(res, {});
  }
  if (u === '/api/cfg') { let r = { ips: [], chave: '', httpsPorta: 3443 }; try { r = await get('/api/rede'); } catch {} return J(res, { srv: SRV, ui: UI, flag: FLAG, log: LOG, enderecos: r.ips.map(i => i + ':' + r.httpsPorta).join(', ') || '—', chave: r.chave || '—' }); }
  if (u === '/api/log') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8') : ''); }
  res.writeHead(404); res.end();
}).on('error', e => { if (e.code === 'EADDRINUSE') process.exit(0); }).listen(UI, '127.0.0.1');
