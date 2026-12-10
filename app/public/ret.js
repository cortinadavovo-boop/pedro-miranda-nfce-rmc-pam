if(window.__BOOTWAIT)throw new Error('boot');
/* utilitários compartilhados: Ordens de Serviço e Contas à Receber */
const $=i=>document.getElementById(i),N2=n=>Number(n).toFixed(2).replace('.',','),R=n=>'R$ '+N2(n),P6=n=>String(n).padStart(6,'0');
const fdate=s=>s?new Date(String(s).length<=10?s+'T00:00:00':s).toLocaleDateString('pt-BR'):'';
let S=null;try{S=JSON.parse(sessionStorage.rmc_user||'null')}catch{}
const NEXT=location.pathname,LOGIN='/login.html?reauth=1&next='+NEXT;if(!S||!S.token)location.replace(LOGIN);
async function api(u,m='GET',b,extra){const r=await fetch(u,{method:m,headers:{'Content-Type':'application/json','x-token':S.token,...(extra||{})},body:b?JSON.stringify(b):undefined});
 if(r.status===401){sessionStorage.removeItem('rmc_user');location.replace(LOGIN);throw new Error('401')}return r}
function som(){try{if(window.rmc)window.rmc.beep()}catch{}}
const abre=i=>$(i).classList.add('on'),fecha=i=>$(i).classList.remove('on'),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function header(titulo){document.title=titulo+' - MERCADO MIRANDA';$('ttl').textContent=titulo;$('usr').textContent='Usuário: '+S.nome;
 const t=()=>{const d=new Date();$('clk').textContent=d.toLocaleDateString('pt-BR')+'  '+d.toLocaleTimeString('pt-BR')};t();setInterval(t,1000)}
/* caixas de diálogo (Informação / Confirmar) */
function dlg(titulo,html,botoes){return new Promise(res=>{const o=document.createElement('div');o.className='ov on';o.style.zIndex=80;
 o.innerHTML=`<div class="dlg" style="width:min(420px,94vw)"><div class="dt"><span>${titulo}</span></div><div class="dp"><div style="text-align:center;font-weight:600;margin:6px 0 10px">${html}</div><div class="row"></div></div></div>`;
 const row=o.querySelector('.row'),done=v=>{document.removeEventListener('keydown',kd,true);o.remove();res(v)};
 botoes.forEach((b,i)=>{const e=document.createElement('button');e.className='b'+(i===0?' p':'');e.textContent=b[0];e.onclick=()=>done(b[1]);row.appendChild(e);if(i===0)setTimeout(()=>e.focus(),30)});
 const kd=e=>{if(e.key==='Escape'){e.stopPropagation();done(false)}};document.addEventListener('keydown',kd,true);document.body.appendChild(o)})}
const info=t=>dlg('ℹ Informação',esc(t),[['OK',true]]),confirma=t=>dlg('Confirmar',esc(t),[['✔ Confirmar',true],['✖ Cancelar',false]]);
/* clientes cadastrados */
let CL=[];async function loadCli(){try{CL=await(await api('/api/clientes')).json();const d=$('dl-cli');if(d)d.innerHTML=CL.map(c=>`<option value="${esc(c.nome)}">`).join('')}catch{}}
const findCli=v=>{v=String(v||'').trim().toUpperCase();return CL.find(c=>c.nome.toUpperCase()===v||(c.doc&&c.doc===v.replace(/\D/g,'')))};
function pickCli(cb){const o=document.createElement('div');o.className='ov on';o.style.zIndex=70;
 o.innerHTML=`<div class="dlg"><div class="dt"><span>Selecionar cliente</span><a>✖</a></div><div class="dp"><input placeholder="Pesquisar por nome ou CPF/CNPJ"><div class="lst"><table></table></div></div></div>`;
 const inp=o.querySelector('input'),tb=o.querySelector('table');let l=[],i=0;
 const draw=()=>{const q=inp.value.toLowerCase();l=CL.filter(c=>!q||c.nome.toLowerCase().includes(q)||(c.doc||'').includes(q.replace(/\D/g,'')||'\u0000'));i=Math.min(i,Math.max(0,l.length-1));
  tb.innerHTML=l.map((c,k)=>`<tr class="${k==i?'sel':''}" data-k="${k}"><td>${esc(c.nome)}</td><td>${esc(c.doc||'')}</td></tr>`).join('')||'<tr><td>Nenhum cliente cadastrado.</td></tr>'};
 const done=c=>{o.remove();if(c)cb(c)};
 tb.onclick=e=>{const tr=e.target.closest('tr');if(tr&&tr.dataset.k!=null)done(l[+tr.dataset.k])};o.querySelector('a').onclick=()=>done(null);
 inp.oninput=draw;inp.onkeydown=e=>{if(e.key==='ArrowDown'){i=Math.min(i+1,l.length-1);draw()}else if(e.key==='ArrowUp'){i=Math.max(i-1,0);draw()}else if(e.key==='Enter'){e.stopPropagation();done(l[i])}else if(e.key==='Escape')done(null)};
 document.body.appendChild(o);draw();inp.focus()}
/* impressão: escolha da impressora + visualização */
function askPrinter(){return new Promise(res=>{const o=document.createElement('div');o.className='ov on';o.style.zIndex=80;
 o.innerHTML=`<div class="dlg" style="width:min(420px,94vw)"><div class="dt"><span>🖨 Impressora</span></div><div class="dp">Em qual impressora deseja imprimir?<br><br><select><option>EPSON L3250 SERIES</option><option>PANTUM P2509W</option></select><div class="row"><button class="b p">✔ Confirmar</button><button class="b">✖ Cancelar</button></div></div></div>`;
 const sel=o.querySelector('select'),[ok,no]=o.querySelectorAll('button'),done=v=>{o.remove();res(v)};ok.onclick=()=>done(sel.value);no.onclick=()=>done(null);
 o.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();done(sel.value)}else if(e.key==='Escape')done(null)};document.body.appendChild(o);sel.focus()})}
function preview(txt,printer){const o=document.createElement('div');o.className='ov on';o.id='o-prev';
 o.innerHTML=`<div class="tbp"><b>Visualização de Impressão</b><span>Impressora: ${esc(printer)}</span><span>Papel: Bobina 80 mm</span><span style="flex:1"></span><button class="b p">🖨 Imprimir</button><button class="b">Fechar</button></div><div class="sheet"><div class="paper"><pre class="t"></pre></div></div>`;
 o.querySelector('pre').textContent=txt;const[bi,bf]=o.querySelectorAll('button');
 bi.onclick=()=>{$('print').textContent=txt+'\nImpressora: '+printer;window.print();o.remove()};bf.onclick=()=>o.remove();o.onkeydown=e=>{if(e.key==='Escape')o.remove()};document.body.appendChild(o);bi.focus()}
async function imprimir(txt){const p=await askPrinter();if(p)preview(txt,p)}
const W=42,LN='-'.repeat(W),ctr=s=>' '.repeat(Math.max(0,Math.floor((W-s.length)/2)))+s,pd=(a,b)=>a+' '.repeat(Math.max(1,W-a.length-b.length))+b;
function wrap(t,w=W){const out=[];String(t).split('\n').forEach(p=>{let l='';p.split(/\s+/).forEach(x=>{if((l+' '+x).trim().length>w){out.push(l);l=x}else l=(l+' '+x).trim()});out.push(l)});return out}
function trSel(tbody,i){tbody.querySelectorAll('tr').forEach((t,k)=>t.classList.toggle('sel',k===i))}
