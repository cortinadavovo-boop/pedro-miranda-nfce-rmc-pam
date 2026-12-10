/* Decodificador de códigos de barras EAN-13 / EAN-8 / UPC-A (varredura de linhas, sem bibliotecas) */
const EAN=(()=>{
 const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
 const Rr=L.map(s=>s.replace(/[01]/g,c=>c==='0'?'1':'0')),G=Rr.map(s=>[...s].reverse().join(''));
 const PAR=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
 const runsOf=s=>{const o=[];let c=s[0],n=0;for(const ch of s){if(ch===c)n++;else{o.push(n);c=ch;n=1}}o.push(n);return o};
 const TPL={L:L.map(runsOf),G:G.map(runsOf),R:Rr.map(runsOf)};
 function digit(w,tabs){const t=w[0]+w[1]+w[2]+w[3];if(t<=0)return null;let best=null;
  for(const k of tabs)for(let d=0;d<10;d++){let e=0;for(let i=0;i<4;i++){const x=w[i]*7/t-TPL[k][d][i];e+=x*x}if(!best||e<best.e)best={e,d,k}}
  return best&&best.e<2.2?best:null}
 const near=(w,m,lo=.5,hi=1.9)=>w>=m*lo&&w<=m*hi;
 function chk13(a){let s=0;for(let i=0;i<12;i++)s+=a[i]*(i%2?3:1);return (10-s%10)%10===a[12]}
 function chk8(a){let s=0;for(let i=0;i<7;i++)s+=a[i]*(i%2?1:3);return (10-s%10)%10===a[7]}
 function fromRuns(r){ // r: [{c,n}], c=1 barra
  for(let i=0;i+3<r.length;i++){
   if(r[i].c!==1)continue;const a=r[i].n,b=r[i+1].n,c=r[i+2].n,m=(a+b+c)/3;if(m<1||!near(a,m)||!near(b,m)||!near(c,m))continue;
   if(i>0&&r[i-1].n<m*2.5)continue;
   for(const nd of [6,4]){let p=i+3;const w=n=>r.slice(p,p+n).map(x=>x.n);const digs=[],types=[];let ok=true;
    for(let k=0;k<nd&&ok;k++){if(p+4>r.length){ok=false;break}const d=digit(w(4),['L','G']);if(!d){ok=false;break}digs.push(d.d);types.push(d.k);p+=4}
    if(!ok)continue;if(nd===4&&types.some(t=>t!=='L'))continue;
    if(p+5>r.length)continue;const cg=w(5),cs=cg.reduce((x,y)=>x+y,0);if(!cg.every(x=>near(x,cs/5,.45,2)))continue;p+=5;
    for(let k=0;k<nd&&ok;k++){if(p+4>r.length){ok=false;break}const d=digit(w(4),['R']);if(!d){ok=false;break}digs.push(d.d);p+=4}
    if(!ok||p+3>r.length)continue;const eg=w(3),es=eg.reduce((x,y)=>x+y,0);if(!eg.every(x=>near(x,es/3,.45,2)))continue;
    if(nd===6){const f=PAR.indexOf(types.join(''));if(f<0)continue;const full=[f,...digs];if(chk13(full))return full.join('')}
    else if(chk8(digs))return digs.join('')}
  }return null}
 function binar(lum){const n=lum.length,s=new Float32Array(n);for(let i=0;i<n;i++)s[i]=((lum[i-1]??lum[i])+lum[i]+(lum[i+1]??lum[i]))/3;
  const so=Array.from(s).sort((a,b)=>a-b),lo=so[Math.floor(n*.05)],hi=so[Math.floor(n*.95)];if(hi-lo<35)return null;const t=(lo+hi)/2,r=[];
  for(let i=0;i<n;i++){const c=s[i]<t?1:0;if(r.length&&r[r.length-1].c===c)r[r.length-1].n++;else r.push({c,n:1})}return r}
 function decodeLine(lum){const r=binar(lum);if(!r||r.length<30)return null;return fromRuns(r)||fromRuns(r.slice().reverse())}
 /* imagem: ImageData (RGBA). Varre linhas horizontais e verticais; aceita o código que aparecer em 2+ linhas. */
 function decodeImage(img,lines=21){const{data,width:W,height:H}=img,votes={};
  const lum=(x,y)=>{const i=(y*W+x)*4;return data[i]*.299+data[i+1]*.587+data[i+2]*.114};
  const vote=c=>{if(c)votes[c]=(votes[c]||0)+1};
  for(let k=0;k<lines;k++){const y=Math.floor(H*(.12+.76*k/(lines-1))),row=new Float32Array(W);for(let x=0;x<W;x++)row[x]=lum(x,y);vote(decodeLine(row))}
  for(let k=0;k<lines;k++){const x=Math.floor(W*(.12+.76*k/(lines-1))),col=new Float32Array(H);for(let y=0;y<H;y++)col[y]=lum(x,y);vote(decodeLine(col))}
  const best=Object.entries(votes).sort((a,b)=>b[1]-a[1])[0];return best&&best[1]>=2?best[0]:null}
 /* --- geração --- */
 const dig=a=>{let s=0;for(let i=0;i<12;i++)s+=a[i]*(i%2?3:1);return (10-s%10)%10};
 function encode(c){c=String(c);if(!/^\d+$/.test(c))return null;
  if(c.length===12)c+=dig([...c].map(Number));
  if(c.length===13){const d=[...c].map(Number);if(!chk13(d))return null;let s='101';PAR[d[0]].split('').forEach((t,i)=>s+=(t==='L'?L:G)[d[i+1]]);s+='01010';for(let i=7;i<13;i++)s+=Rr[d[i]];return{code:c,bits:s+'101',tipo:13}}
  if(c.length===8){const d=[...c].map(Number);if(!chk8(d))return null;let s='101';for(let i=0;i<4;i++)s+=L[d[i]];s+='01010';for(let i=4;i<8;i++)s+=Rr[d[i]];return{code:c,bits:s+'101',tipo:8}}
  return null}
 /* código interno EAN-13 a partir de um código numérico de produto: "2" + 11 dígitos + dígito verificador */
 function interno(codigo){if(!/^\d{1,11}$/.test(String(codigo)))return null;const b='2'+String(codigo).padStart(11,'0');return b+dig([...b].map(Number))}
 function deInterno(c){c=String(c);if(c.length!==13||c[0]!=='2'||!/^\d+$/.test(c)||!chk13([...c].map(Number)))return null;return c.slice(1,12)}
 function svg(c,{w=200,h=60,texto=true}={}){const e=encode(c);if(!e)return '';const n=e.bits.length,mw=w/(n+14),x0=mw*7;let r='';let i=0;
  while(i<n){if(e.bits[i]==='1'){let j=i;while(j<n&&e.bits[j]==='1')j++;r+=`<rect x="${(x0+i*mw).toFixed(2)}" y="0" width="${((j-i)*mw).toFixed(2)}" height="${h}"/>`;i=j}else i++}
  let t='';if(texto){const s=e.code,fs=Math.max(7,h*.2).toFixed(1),y=(h+parseFloat(fs)).toFixed(1);
   if(e.tipo===13){t=`<text x="${(x0-mw*2).toFixed(1)}" y="${y}" font-size="${fs}" text-anchor="end">${s[0]}</text><text x="${(x0+mw*3+mw*21).toFixed(1)}" y="${y}" font-size="${fs}" text-anchor="middle">${s.slice(1,7)}</text><text x="${(x0+mw*50+mw*21).toFixed(1)}" y="${y}" font-size="${fs}" text-anchor="middle">${s.slice(7)}</text>`}
   else t=`<text x="${(w/2).toFixed(1)}" y="${y}" font-size="${fs}" text-anchor="middle">${s}</text>`}
  const H=texto?h*1.25:h;return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${H.toFixed(1)}" width="100%" font-family="Arial,sans-serif" fill="#000">${r}${t}</svg>`}
 /* leitura rápida: só linhas perto do centro (onde fica a barra amarela). Aceita com 2 linhas iguais. */
 function decodeBand(img,{cy=.5,spread=.16,lines=9}={}){const{data,width:W,height:H}=img,votes={};
  for(let k=0;k<lines;k++){const y=Math.min(H-1,Math.max(0,Math.floor(H*(cy-spread+2*spread*k/(lines-1))))),row=new Float32Array(W),o=y*W*4;
   for(let x=0;x<W;x++){const i=o+x*4;row[x]=data[i]*.299+data[i+1]*.587+data[i+2]*.114}
   const c=decodeLine(row);if(c){votes[c]=(votes[c]||0)+1;if(votes[c]>=2)return c}}
  return null}
 return{decodeLine,decodeImage,decodeBand,encode,interno,deInterno,svg}})();
if(typeof module!=='undefined')module.exports=EAN;
