/* Janela vermelha de autorização: lista todos os usuários; escolha um e digite a senha dele. */
const AUTORIZA=(()=>{
 const css=`.aut{position:fixed;inset:0;background:#2a0000c0;display:flex;align-items:center;justify-content:center;z-index:500;font:14px "Segoe UI",Arial,sans-serif;color:#fff}
 .aut .w{background:linear-gradient(#5c0a0a,#3a0505);border:2px solid #ff4a4a;border-radius:8px;box-shadow:0 12px 40px #000c;width:min(460px,95vw);max-height:92vh;display:flex;flex-direction:column}
 .aut .t{background:linear-gradient(#d32f2f,#8e0000);padding:10px 14px;font-weight:800;letter-spacing:.5px;border-radius:6px 6px 0 0}.aut .p{padding:16px;overflow:auto}.aut .s{color:#ffd0d0;font-size:13px;margin-bottom:8px}
 .aut .l{background:#2a0505;border:1px solid #a33;border-radius:5px;max-height:230px;overflow:auto}.aut .u{display:flex;justify-content:space-between;padding:9px 12px;cursor:pointer;border-bottom:1px solid #4a1010}.aut .u:hover{background:#6a1414}.aut .u.sel{background:#d32f2f;font-weight:700}.aut .u small{opacity:.85}
 .aut input{width:100%;padding:10px;margin-top:10px;border:1px solid #ff7a7a;border-radius:5px;background:#2a0505;color:#fff;font:inherit}.aut input::placeholder{color:#d79a9a}.aut .e{color:#ffb4b4;font-weight:700;min-height:22px;margin-top:6px}
 .aut .r{display:flex;gap:10px;justify-content:flex-end;margin-top:8px}.aut button{font:inherit;font-weight:700;padding:9px 16px;border-radius:5px;border:1px solid #ff7a7a;cursor:pointer;color:#fff;background:linear-gradient(#e53935,#b71c1c)}.aut button.s2{background:#3a0505}`;
 let ok=false;
 /* pedir({titulo, token, alvo}) -> Promise<{ticket,nome}|null> */
 function pedir(o){return new Promise(async res=>{
  if(!ok){ok=true;const st=document.createElement('style');st.textContent=css;document.head.appendChild(st)}
  const d=document.createElement('div');d.className='aut';d.innerHTML=`<div class="w"><div class="t">⚠ AUTORIZAÇÃO NECESSÁRIA</div><div class="p"><div class="s"></div><div class="l"></div><input type="password" placeholder="Senha do usuário selecionado" autocomplete="off"><div class="e"></div><div class="r"><button class="s2">Cancelar</button><button>Autorizar</button></div></div></div>`;
  d.querySelector('.s').textContent=(o.titulo||'Para continuar')+' — selecione um usuário e digite a senha dele.';
  document.body.appendChild(d);const lst=d.querySelector('.l'),pw=d.querySelector('input'),er=d.querySelector('.e');let us=[],i=0;
  const draw=()=>{lst.innerHTML=us.map((u,k)=>`<div class="u ${k===i?'sel':''}" data-k="${k}"><span>${String(u.nome).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</span><small>${u.nivel}</small></div>`).join('')};
  const fim=v=>{document.removeEventListener('keydown',kd,true);d.remove();res(v)};
  async function ok_(){if(!us[i]){er.textContent='Selecione um usuário.';return}if(!pw.value){er.textContent='Digite a senha.';pw.focus();return}
   try{const r=await fetch('/api/autorizar',{method:'POST',headers:{'Content-Type':'application/json','x-token':o.token},body:JSON.stringify({usuario_id:us[i].id,senha:pw.value,alvo:o.alvo})}),j=await r.json();
    if(r.ok)fim({ticket:j.ticket,nome:j.nome});else{er.textContent=j.erro||'Não autorizado.';pw.value='';pw.focus()}}catch{er.textContent='Sem conexão com o servidor.'}}
  const kd=e=>{if(e.key==='Escape'){e.stopPropagation();fim(null)}else if(e.key==='ArrowDown'&&document.activeElement!==pw){e.preventDefault();i=Math.min(i+1,us.length-1);draw()}else if(e.key==='ArrowUp'&&document.activeElement!==pw){e.preventDefault();i=Math.max(i-1,0);draw()}
   else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();if(document.activeElement===pw)ok_();else pw.focus()}};
  document.addEventListener('keydown',kd,true);lst.onclick=e=>{const u=e.target.closest('.u');if(u){i=+u.dataset.k;draw();pw.focus()}};
  const[bc,bo]=d.querySelectorAll('button');bc.onclick=()=>fim(null);bo.onclick=ok_;
  try{const r=await fetch('/api/usuarios/lista',{headers:{'x-token':o.token}});us=await r.json();if(!Array.isArray(us))us=[]}catch{us=[]}
  draw();if(!us.length)er.textContent='Não foi possível carregar os usuários.';pw.focus()})}
 return{pedir}})();
