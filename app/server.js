// NFC-e RMC - servidor local (Node 22+, sem dependências externas)
const http = require('http'), fs = require('fs'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const PORT = process.env.PORT || 3000;
// Pasta do programa: no .exe (Node SEA) é a pasta onde o .exe está; no Node é a pasta do server.js.
// O conteúdo de public/ fica em disco ao lado do .exe (lido do disco, não de dentro do executável).
const RAIZ = (process.pkg || typeof __dirname === 'undefined') ? path.dirname(process.execPath) : __dirname; // SEA: pasta do .exe
const PUB = path.join(RAIZ, 'public');
const dir = process.env.RMC_DATA || path.join(RAIZ, 'data'); fs.mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(path.join(dir, 'nfce.db'));
db.exec(`CREATE TABLE IF NOT EXISTS produtos(codigo TEXT PRIMARY KEY, descricao TEXT, preco REAL);
CREATE TABLE IF NOT EXISTS vendas(id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT, cliente TEXT, subtotal REAL, desconto REAL, total REAL, pagamento TEXT, situacao TEXT);
CREATE TABLE IF NOT EXISTS itens(venda_id INTEGER, codigo TEXT, descricao TEXT, qtd INTEGER, preco REAL);`);
db.exec(`CREATE TABLE IF NOT EXISTS clientes(id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, doc TEXT, telefone TEXT, email TEXT, endereco TEXT);
CREATE TABLE IF NOT EXISTS usuarios(id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, senha TEXT NOT NULL, nivel TEXT NOT NULL, fixo INTEGER DEFAULT 0);`);
for (const a of ["ALTER TABLE produtos ADD COLUMN unidade TEXT DEFAULT 'UN'", "ALTER TABLE itens ADD COLUMN unidade TEXT DEFAULT 'UN'", "ALTER TABLE vendas ADD COLUMN operador TEXT", "ALTER TABLE vendas ADD COLUMN cpf TEXT"]) { try { db.exec(a); } catch {} }
db.exec(`CREATE TABLE IF NOT EXISTS pagamentos(venda_id INTEGER, forma TEXT, valor REAL);`);
try { db.exec('ALTER TABLE vendas ADD COLUMN troco REAL DEFAULT 0'); } catch {}
for (const c of ['tipo_pedido TEXT','atendimento TEXT','vendedor TEXT','observacao TEXT','status_pedido TEXT']) { try { db.exec('ALTER TABLE vendas ADD COLUMN ' + c); } catch {} }
try { db.exec('ALTER TABLE produtos ADD COLUMN barras TEXT'); } catch {}
try { db.exec('ALTER TABLE produtos ADD COLUMN custo REAL'); } catch {}

db.exec(`CREATE TABLE IF NOT EXISTS os(id INTEGER PRIMARY KEY AUTOINCREMENT, cliente_id INTEGER, cliente TEXT, tipo TEXT, modelo TEXT, descricao TEXT, status TEXT, data TEXT, baixa_em TEXT, operador TEXT);
CREATE TABLE IF NOT EXISTS contas(id INTEGER PRIMARY KEY AUTOINCREMENT, venda_id INTEGER, cliente_id INTEGER, cliente TEXT, forma TEXT, valor REAL, vencimento TEXT, status TEXT, criado_em TEXT, baixa_em TEXT);`);
const os_ = require('os');
const scans = [], leitores = new Map(); let scanSeq = 0, lastPdv = 0, httpsOn = false;
const HTTPS_PORT = +process.env.HTTPS_PORT || 3443;
const leitoresAtivos = () => [...leitores.values()].filter(t => Date.now() - t < 6000).length;
function achaCodigo(c) {
  const q = x => db.prepare('SELECT codigo,descricao,preco,unidade FROM produtos WHERE barras=? OR codigo=?').get(x, x);
  const r = q(c) || (c.length === 13 && c[0] === '0' ? q(c.slice(1)) : null) || (c.length === 12 ? q('0' + c) : null);
  if (r) return r;
  if (c.length === 13 && c[0] === '2' && /^\d+$/.test(c)) { const n = c.slice(1, 12); return db.prepare('SELECT codigo,descricao,preco,unidade,barras FROM produtos').all().find(p => /^\d{1,11}$/.test(p.codigo) && p.codigo.padStart(11, '0') === n) || null; }
  return null;
}
const redeIps = () => Object.values(os_.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const OS_TIPOS = ['CONSERTO','MANUTENÇÃO','TROCA DE PEÇA','FORMATAÇÃO','INSTALAÇÃO','GARANTIA'];
const OS_MODELOS = ['COMPUTADOR','NOTEBOOK','MONITOR','IMPRESSORA','CELULAR','TABLET','NOBREAK','OUTROS'];
const OS_BAIXAS = ['9- RECEBIDO/ENTREGUE','6- ENTREGA','5-SUCATA','3- REVENDA','3- EXPIRADO'];
const CT_FORMAS = ['PROMISSÓRIA','DINHEIRO','CARTÃO','CHEQUE','BOLETO'];
const crypto = require('crypto'), sessions = new Map();
for (const t of ['os', 'contas', 'vendas']) { try { db.exec('ALTER TABLE ' + t + ' ADD COLUMN baixa_por TEXT'); } catch {} }
try { db.exec('ALTER TABLE pagamentos ADD COLUMN parcelas INTEGER DEFAULT 1'); } catch {}
/* autorização para baixas: usuário + senha -> ticket ligado a um item (ex.: "os:12"), válido por 15 min */
const tickets = new Map(), falhasAut = new Map();
const ticketDe = (req, b) => String(req.headers['x-autorizacao'] || (b && b.autorizacao) || '');
function autOk(req, b, alvo) { const t = tickets.get(ticketDe(req, b)); if (!t || t.exp < Date.now() || t.alvo !== alvo) return null; return t.nome; }
const NEGA_AUT = { erro: 'Autorização necessária: selecione um usuário e digite a senha dele.' };
let leitorKey = ''; try { leitorKey = fs.readFileSync(path.join(dir, 'leitor.key'), 'utf8').trim(); } catch {}
if (!/^\d{6}$/.test(leitorKey)) { leitorKey = String(crypto.randomInt(100000, 1000000)); fs.writeFileSync(path.join(dir, 'leitor.key'), leitorKey); }
const hash = (pw, salt = crypto.randomBytes(8).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const check = (pw, h) => { const a = Buffer.from(hash(pw, h.split(':')[0])), b = Buffer.from(h); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const auth = (req, admin) => { const x = sessions.get(req.headers['x-token']); return x && (!admin || x.nivel === 'ADMIN') ? x : null; };
if (!db.prepare('SELECT COUNT(*) n FROM usuarios').get().n) db.prepare('INSERT INTO usuarios(nome,senha,nivel,fixo) VALUES(?,?,?,1)').run('USUÁRIO MESTRE', hash('123'), 'ADMIN');
/* Produtos de supermercado (substituem a antiga lista de informática, só se ela ainda estiver intacta) */
const SUPER = [["001", "Banana Prata (dúzia)", 7.9, "DZ"], ["002", "Maçã Fuji (un)", 1.99, "UN"], ["003", "Laranja Pera (un)", 1.2, "UN"], ["004", "Limão Tahiti (un)", 0.8, "UN"], ["005", "Mamão Papaia (un)", 6.5, "UN"], ["006", "Melancia (fatia)", 5.9, "UN"], ["007", "Uva Verde (cacho 500g)", 9.9, "UN"], ["008", "Abacaxi Pérola (un)", 8.9, "UN"], ["009", "Morango (bandeja 250g)", 8.5, "UN"], ["010", "Abacate (un)", 7.5, "UN"], ["011", "Tomate (bandeja 500g)", 6.9, "UN"], ["012", "Cebola (pacote 1kg)", 5.9, "PCT"], ["013", "Batata Inglesa (pacote 1kg)", 6.5, "PCT"], ["014", "Cenoura (pacote 500g)", 3.9, "PCT"], ["015", "Alface Crespa (un)", 3.5, "UN"], ["016", "Couve Manteiga (maço)", 3.2, "MC"], ["017", "Pepino (un)", 2.5, "UN"], ["018", "Pimentão Verde (un)", 2.9, "UN"], ["019", "Brócolis (maço)", 5.9, "MC"], ["020", "Alho (cabeça)", 1.5, "UN"], ["021", "Arroz Branco 5kg", 24.9, "PCT"], ["022", "Feijão Carioca 1kg", 8.9, "PCT"], ["023", "Açúcar Refinado 1kg", 4.9, "PCT"], ["024", "Sal Refinado 1kg", 2.9, "PCT"], ["025", "Óleo de Soja 900ml", 7.9, "UN"], ["026", "Macarrão Espaguete 500g", 4.5, "PCT"], ["027", "Molho de Tomate 340g", 3.2, "UN"], ["028", "Farinha de Trigo 1kg", 5.5, "PCT"], ["029", "Café Torrado 500g", 17.9, "PCT"], ["030", "Leite Integral 1L", 5.2, "LT"], ["031", "Ovos (dúzia)", 11.9, "DZ"], ["032", "Pão de Forma 500g", 8.9, "UN"], ["033", "Biscoito Cream Cracker 400g", 4.9, "PCT"], ["034", "Achocolatado em Pó 400g", 9.5, "UN"], ["035", "Salgadinho de Milho 90g", 6.5, "UN"], ["036", "Batata Chips 90g", 8.9, "UN"], ["037", "Pipoca Doce 100g", 4.5, "UN"], ["038", "Amendoim Japonês 150g", 7.9, "UN"], ["039", "Barra de Chocolate ao Leite 90g", 6.9, "UN"], ["040", "Barra de Chocolate Meio Amargo 90g", 7.5, "UN"], ["041", "Bombom Caixa 250g", 14.9, "CX"], ["042", "Chiclete (un)", 1.0, "UN"], ["043", "Bala Mastigável 100g", 3.9, "UN"], ["044", "Wafer Chocolate 140g", 3.5, "UN"], ["045", "Refrigerante Cola 2L", 9.9, "UN"], ["046", "Refrigerante Guaraná 2L", 8.9, "UN"], ["047", "Suco de Laranja 1L", 7.5, "LT"], ["048", "Água Mineral 500ml", 2.5, "UN"], ["049", "Água Mineral 1,5L", 4.0, "UN"], ["050", "Cerveja Lata 350ml", 4.5, "UN"], ["051", "Energético 269ml", 8.9, "UN"], ["052", "Água de Coco 1L", 12.9, "LT"], ["053", "Pão Francês (un)", 0.9, "UN"], ["054", "Bolo de Cenoura (fatia)", 6.0, "UN"], ["055", "Presunto Fatiado 200g", 12.9, "PCT"], ["056", "Queijo Mussarela 200g", 15.9, "PCT"], ["057", "Frango Inteiro Congelado 2kg", 24.9, "UN"], ["058", "Linguiça Toscana 500g", 14.9, "PCT"], ["059", "Carne Moída 500g", 19.9, "PCT"], ["060", "Manteiga 200g", 9.9, "UN"], ["061", "Iogurte Natural 170g", 3.5, "UN"], ["062", "Detergente 500ml", 2.9, "UN"], ["063", "Sabão em Pó 1kg", 12.9, "UN"], ["064", "Papel Higiênico 12 rolos", 19.9, "PCT"], ["065", "Sabonete (un)", 2.5, "UN"], ["066", "Creme Dental 90g", 4.9, "UN"], ["067", "Água Sanitária 1L", 4.5, "LT"], ["068", "Amaciante 2L", 12.9, "UN"], ["069", "Esponja de Cozinha (un)", 1.9, "UN"], ["070", "Desodorante Aerossol 150ml", 13.9, "UN"]];
const OLD_SEED = [["001", "Mouse Logitech G102"], ["002", "Teclado Semi-Mecânico"], ["003", "Headset Warrior"], ["004", "Notebook Core i5 8GB"], ["005", "SSD 480GB"], ["006", "Cabo HDMI 2m"], ["007", "Monitor 24\" Full HD"], ["008", "Memória RAM 8GB DDR4"], ["009", "Webcam Full HD"], ["010", "Pen Drive 64GB"], ["011", "Roteador Wi-Fi 5"], ["012", "Fonte 500W"]];
{
  const del = db.prepare('DELETE FROM produtos WHERE codigo=? AND descricao=?'); let apagou = 0;
  for (const p of OLD_SEED) apagou += Number(del.run(p[0], p[1]).changes);
  if (apagou > 0 || !db.prepare('SELECT COUNT(*) n FROM produtos').get().n) {
    const ins = db.prepare('INSERT OR IGNORE INTO produtos(codigo,descricao,preco,unidade) VALUES(?,?,?,?)');
    SUPER.forEach(p => ins.run(p[0], p[1], p[2], p[3]));
  }
}
/* ---------- TEF / PinPad pela rede (sem ADB) ---------- */
const TE = +process.env.TEF_ESCALA || 1;                 // 1 = tempos reais (usar menos só para testes)
const T_AGUARDA = 5000 * TE, T_PIXGERA = 1600 * TE, T_QR = 10000 * TE, T_CARTAO = 5000 * TE;
const tef = { poll: 0, dev: '', bad: 0, cmd: null, tx: {}, n: 0, ultimo: null, log: [] };
const TEF_FLAG = path.join(dir, 'tef.flag');
const tefAtivo = () => { try { return fs.readFileSync(TEF_FLAG, 'utf8').trim() !== 'off'; } catch { return true; } };
const tlog = m => { tef.log.push({ id: (tef.log.length ? tef.log[tef.log.length - 1].id : 0) + 1, t: Date.now(), m }); if (tef.log.length > 300) tef.log.shift(); };
const moeda = n => 'R$ ' + Number(n).toFixed(2).replace('.', ',');
function tefStatus() {
  let r;
  if (Date.now() - tef.poll < 5000) r = { status: 'CONECTADO', msg: 'PinPad conectado pela rede' + (tef.dev ? ' (' + tef.dev + ')' : '') };
  else if (Date.now() - tef.bad < 10000) r = { status: 'AUTORIZAÇÃO PENDENTE', msg: 'Chave do PinPad incorreta ou ausente' };
  else r = { status: 'DESCONECTADO', msg: 'Nenhum PinPad conectado. Abra o site do PinPad e conecte pela rede.' };
  return { ...r, disp: tef.dev || '', ativo: tefAtivo(), conectado: r.status === 'CONECTADO' };
}
const pinOk = () => { const s = tefStatus(); return s.conectado && s.ativo; };
/* Linha do tempo de um pagamento (contada a partir do momento em que o PinPad reconhece o pagamento):
   0-5 s: RMC "INICIANDO...." / PinPad "AGUARDANDO...."  |  PIX: 5-25 s QR-code, depois aprova  |  cartão: 5-8 s, depois aprova */
function tefAvanca(t) {
  if (t.fim) return t;
  if (!pinOk()) { t.fim = 'ERRO'; tlog('Erro -30: PinPad desconectado'); }
  else if (t.resp === 'CANCEL') { t.fim = 'CANCELADO'; tlog('Cancelado no PinPad'); }
  else {
    const el = t.vistoT ? Date.now() - t.vistoT : 0, pix = t.forma === 'PIX', ini = pix ? T_PIXGERA : T_AGUARDA;
    if (el < ini) { t.fase = 'AGUARDANDO'; t.msg = 'INICIANDO....'; }
    else if (pix) { t.fase = 'QR'; t.msg = 'LEIA O QR-CODE'; if (el >= ini + T_QR) t.fim = 'APROVADO'; }
    else { t.fase = 'CARTAO'; t.msg = 'INSIRA OU PASSE O CARTÃO NO LEITOR.'; if (el >= ini + T_CARTAO) t.fim = 'APROVADO'; }
    if (t.fase !== t.fasePrev) { t.fasePrev = t.fase; if (t.fase === 'QR') tlog('QR-Code exibido no PinPad'); if (t.fase === 'CARTAO') tlog('Aguardando cartão no PinPad'); }
    if (t.fim === 'APROVADO') tlog('Aprovado (DEMONSTRAÇÃO): ' + moeda(t.valor) + ' ' + t.forma);
  }
  if (t.fim) { if (tef.cmd && tef.cmd.id === t.id) tef.cmd = null; tef.ultimo = { id: t.id, fim: t.fim, forma: t.forma, valor: t.valor, t: Date.now() }; }
  return t;
}
const json = (res, code, obj) => { res.writeHead(code, {'Content-Type':'application/json; charset=utf-8'}); res.end(JSON.stringify(obj)); };
const body = req => new Promise(r => { let b=''; req.on('data', c => b+=c); req.on('end', () => { try { r(JSON.parse(b||'{}')); } catch { r(null); } }); });
const mime = {'.mp3':'audio/mpeg','.svg':'image/svg+xml','.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png'};
const handler = async (req, res) => {
  let u;
  try { u = new URL(req.url, 'http://x'); } catch { res.writeHead(400); return res.end('400'); } // requisição malformada não derruba o servidor
  try {
    const org = req.headers.origin; let cross = false; try { cross = !!org && new URL(org).host !== req.headers.host; } catch { cross = true; }
    if (u.pathname.startsWith('/api/scan') || u.pathname === '/api/rede' || u.pathname === '/api/tef/poll' || u.pathname === '/api/tef/resp') {
      res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Private-Network', 'true'); res.setHeader('Access-Control-Max-Age', '600');
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
      if (cross && u.searchParams.get('chave') !== leitorKey) { if (u.pathname.startsWith('/api/tef')) tef.bad = Date.now(); return json(res, 403, { erro: 'Chave incorreta' }); }
    }
    if (u.pathname.startsWith('/api/produtos') && req.method !== 'GET') {
      const me = auth(req); if (!me) return json(res, 401, { erro: 'Faça login' });
      if (!['ADMIN','GERENTE'].includes(me.nivel)) return json(res, 403, { erro: 'Somente ADMIN ou GERENTE cadastram produtos' });
      const orig = decodeURIComponent(u.pathname.split('/')[3] || '');
      if (req.method === 'DELETE') { const r = db.prepare('DELETE FROM produtos WHERE codigo=?').run(orig); return json(res, r.changes ? 200 : 404, { ok: !!r.changes }); }
      const b = await body(req) || {}, codigo = String(b.codigo||'').trim(), descricao = String(b.descricao||'').trim(), unidade = String(b.unidade||'UN').trim().toUpperCase(), preco = Math.round(Number(b.preco)*100)/100;
      if (!/^[A-Za-z0-9._-]{1,20}$/.test(codigo)) return json(res, 400, { erro: 'Código: até 20 letras, números, ponto, hífen ou sublinhado' });
      if (!descricao || descricao.length > 80) return json(res, 400, { erro: 'Informe a descrição (até 80 caracteres)' });
      if (!/^[A-Z]{1,4}$/.test(unidade)) return json(res, 400, { erro: 'Unidade inválida' });
      if (!Number.isFinite(preco) || preco < 0) return json(res, 400, { erro: 'Preço inválido' });
      const custo = (b.custo === undefined || b.custo === null || b.custo === '') ? null : Math.round(Number(b.custo) * 100) / 100;
      if (custo !== null && (!Number.isFinite(custo) || custo < 0)) return json(res, 400, { erro: 'Custo inválido' });
      const barras = String(b.barras||'').replace(/\D/g,'');
      if (barras && !/^\d{8,14}$/.test(barras)) return json(res, 400, { erro: 'Código de barras deve ter de 8 a 14 dígitos' });
      if (barras && db.prepare('SELECT 1 FROM produtos WHERE barras=? AND codigo<>?').get(barras, orig || codigo)) return json(res, 409, { erro: 'Este código de barras já está em outro produto' });
      const existe = c => db.prepare('SELECT 1 FROM produtos WHERE codigo=?').get(c);
      if (/^\d{1,11}$/.test(codigo) && db.prepare('SELECT codigo FROM produtos').all().some(p => p.codigo !== orig && /^\d{1,11}$/.test(p.codigo) && Number(p.codigo) === Number(codigo))) return json(res, 409, { erro: 'Já existe um produto com código numérico equivalente (ex.: 007 e 7)' });
      if (req.method === 'POST') { if (existe(codigo)) return json(res, 409, { erro: 'Já existe produto com este código' });
        db.prepare('INSERT INTO produtos(codigo,descricao,preco,unidade,barras,custo) VALUES(?,?,?,?,?,?)').run(codigo, descricao, preco, unidade, barras, custo); return json(res, 201, { ok: 1 }); }
      if (req.method === 'PUT') { if (!existe(orig)) return json(res, 404, {}); if (codigo !== orig && existe(codigo)) return json(res, 409, { erro: 'Já existe produto com este código' });
        db.prepare('UPDATE produtos SET codigo=?,descricao=?,preco=?,unidade=?,barras=?,custo=? WHERE codigo=?').run(codigo, descricao, preco, unidade, barras, custo, orig); return json(res, 200, { ok: 1 }); }
    }
    if (u.pathname === '/api/produtos' && req.method === 'GET') {
      const q = (u.searchParams.get('q')||'').toLowerCase();
      return json(res, 200, db.prepare('SELECT * FROM produtos ORDER BY codigo').all().filter(p => !q || p.codigo.includes(q) || p.descricao.toLowerCase().includes(q) || (p.barras||'').includes(q)));
    }
    if (u.pathname === '/api/vendas' && req.method === 'GET') {
      const tp = u.searchParams.get('tipo'); let rows = db.prepare('SELECT * FROM vendas ORDER BY id DESC').all();
      if (tp === 'abertas') rows = rows.filter(r => r.situacao === 'EM ABERTO' && !r.pagamento); else if (tp === 'feitas') rows = rows.filter(r => !!r.pagamento); else if (tp === 'pedidos') rows = rows.filter(r => !!r.status_pedido);
      return json(res, 200, rows);
    }
    if (u.pathname === '/api/vendas/proximo' && req.method === 'GET') { const r = db.prepare("SELECT seq FROM sqlite_sequence WHERE name='vendas'").get(); return json(res, 200, { numero: (r ? r.seq : 0) + 1 }); }
    if (u.pathname.startsWith('/api/vendas/') && req.method === 'GET') {
      const id = +u.pathname.split('/')[3];
      return json(res, 200, { venda: db.prepare('SELECT * FROM vendas WHERE id=?').get(id), itens: db.prepare('SELECT * FROM itens WHERE venda_id=?').all(id), pagamentos: db.prepare('SELECT forma,valor,parcelas FROM pagamentos WHERE venda_id=?').all(id) });
    }
    if (u.pathname === '/api/vendas' && req.method === 'POST') {
      const v = await body(req);
      if (!v || !Array.isArray(v.itens) || !v.itens.length) return json(res, 400, { erro: 'Venda sem itens' });
      if (!v.itens.every(i => Number.isInteger(i.qtd) && i.qtd >= 1 && Number.isFinite(i.preco) && i.preco >= 0)) return json(res, 400, { erro: 'Quantidade ou preço inválido' });
      const r2 = x => Math.round(x * 100) / 100;
      const subtotal = r2(v.itens.reduce((s,i) => s + i.qtd*i.preco, 0)), desconto = r2(Math.min(Math.max(+v.desconto||0, 0), subtotal));
      let pags = [], troco = 0;
      if (!v.orcamento && Array.isArray(v.pagamentos) && v.pagamentos.length) {
        const FORMAS = ['DINHEIRO','CRÉDITO','DÉBITO','PIX','PROMISSÓRIA','CHEQUE'];
        pags = v.pagamentos.map(p => ({ forma: p.forma, valor: r2(Number(p.valor)), parcelas: (p.forma === 'CRÉDITO' && Number.isInteger(p.parcelas) && p.parcelas >= 1 && p.parcelas <= 12) ? p.parcelas : 1 }));
        if (!pags.every(p => FORMAS.includes(p.forma) && Number.isFinite(p.valor) && p.valor >= 0)) return json(res, 400, { erro: 'Forma de pagamento inválida' });
        troco = r2(Math.max(0, Number(v.troco) || 0));
        const dinheiro = r2(pags.filter(p => p.forma === 'DINHEIRO').reduce((a,p) => a + p.valor, 0));
        if (troco > dinheiro + 0.004 || Math.abs(r2(pags.reduce((a,p) => a + p.valor, 0) - troco) - r2(subtotal - desconto)) > 0.004) return json(res, 400, { erro: 'Pagamentos não conferem com o total' });
        v.pagamento = pags.length === 1 ? pags[0].forma : 'MISTO';
      }
      const prom = pags.filter(p => p.forma === 'PROMISSÓRIA' && p.valor > 0); let cliProm = null;
      if (prom.length) {
        cliProm = db.prepare('SELECT * FROM clientes WHERE id=?').get(+v.cliente_id || 0);
        if (!cliProm) return json(res, 400, { erro: 'Informe o cliente cadastrado para lançar a promissória' });
        if (v.vencimento && !/^\d{4}-\d{2}-\d{2}$/.test(v.vencimento)) return json(res, 400, { erro: 'Vencimento inválido' });
      }
      const sit = (v.orcamento || v.pagamento === 'PROMISSÓRIA' || pags.some(p => p.forma === 'PROMISSÓRIA')) ? 'EM ABERTO' : 'PAGO';
      const r = db.prepare('INSERT INTO vendas(data,cliente,subtotal,desconto,total,pagamento,situacao,operador,cpf,troco) VALUES(?,?,?,?,?,?,?,?,?,?)')
        .run(new Date().toISOString(), v.cliente||'CONSUMIDOR FINAL', subtotal, desconto, r2(subtotal-desconto), v.pagamento||'', sit, v.operador||'', v.cpf||'', troco);
      const id = Number(r.lastInsertRowid), ii = db.prepare('INSERT INTO itens(venda_id,codigo,descricao,qtd,preco,unidade) VALUES(?,?,?,?,?,?)');
      if (v.pedido) db.prepare('UPDATE vendas SET tipo_pedido=?,atendimento=?,vendedor=?,observacao=?,status_pedido=? WHERE id=?').run(String(v.pedido.tipo||''), String(v.pedido.atendimento||''), String(v.pedido.vendedor||''), String(v.pedido.observacao||'').slice(0,300), pags.length ? '9-Faturado' : '0-Em Aberto', id);
      pags.forEach(p => db.prepare('INSERT INTO pagamentos(venda_id,forma,valor,parcelas) VALUES(?,?,?,?)').run(id, p.forma, p.valor, p.parcelas || 1));
      if (cliProm) prom.forEach(p => db.prepare('INSERT INTO contas(venda_id,cliente_id,cliente,forma,valor,vencimento,status,criado_em) VALUES(?,?,?,?,?,?,?,?)').run(id, cliProm.id, cliProm.nome, 'PROMISSÓRIA', p.valor, v.vencimento || addDays(30), 'EM ABERTO', new Date().toISOString()));
      v.itens.forEach(i => ii.run(id, i.codigo, i.descricao, i.qtd, i.preco, i.unidade||'UN'));
      return json(res, 201, { id, total: r2(subtotal-desconto), situacao: sit });
    }
    if (u.pathname === '/api/login' && req.method === 'POST') {
      const b = await body(req) || {};
      const us = db.prepare('SELECT * FROM usuarios').all().find(x => x.nome.toUpperCase() === String(b.nome||'').trim().toUpperCase());
      if (!us || !check(String(b.senha||''), us.senha)) return json(res, 401, { erro: 'Usuário ou senha inválidos' });
      const token = crypto.randomBytes(16).toString('hex'); sessions.set(token, { id: us.id, nome: us.nome, nivel: us.nivel });
      return json(res, 200, { token, nome: us.nome, nivel: us.nivel });
    }
    if (u.pathname === '/api/usuarios/lista' && req.method === 'GET') {
      if (!auth(req)) return json(res, 401, { erro: 'Faça login' });
      return json(res, 200, db.prepare('SELECT id,nome,nivel FROM usuarios ORDER BY nome').all());
    }
    if (u.pathname === '/api/autorizar' && req.method === 'POST') {
      const me = auth(req); if (!me) return json(res, 401, { erro: 'Faça login' });
      const f = falhasAut.get(req.headers['x-token']) || { n: 0, t: 0 }; if (Date.now() - f.t > 60000) { f.n = 0; }
      if (f.n >= 5) return json(res, 429, { erro: 'Muitas tentativas. Aguarde 1 minuto.' });
      const b = await body(req) || {}, us = db.prepare('SELECT * FROM usuarios WHERE id=?').get(+b.usuario_id || 0), alvo = String(b.alvo || '').slice(0, 40);
      if (!us || !alvo || !check(String(b.senha || ''), us.senha)) { f.n++; f.t = Date.now(); falhasAut.set(req.headers['x-token'], f); return json(res, 401, { erro: 'Senha incorreta' }); }
      falhasAut.delete(req.headers['x-token']); const ticket = crypto.randomBytes(16).toString('hex'); tickets.set(ticket, { nome: us.nome, alvo, exp: Date.now() + 15 * 60 * 1000 });
      return json(res, 200, { ok: true, ticket, nome: us.nome });
    }
    if (u.pathname.startsWith('/api/clientes')) {
      if (!auth(req)) return json(res, 401, { erro: 'Faça login' });
      const id = +u.pathname.split('/')[3] || 0;
      if (req.method === 'GET') { const q = (u.searchParams.get('q')||'').toLowerCase();
        return json(res, 200, db.prepare('SELECT * FROM clientes ORDER BY nome').all().filter(c => !q || c.nome.toLowerCase().includes(q) || (c.doc||'').includes(q.replace(/\D/g,'') || '\u0000') || (c.telefone||'').includes(q))); }
      if (req.method === 'DELETE') { const r = db.prepare('DELETE FROM clientes WHERE id=?').run(id); return json(res, r.changes ? 200 : 404, { ok: !!r.changes }); }
      const b = await body(req) || {}, nome = String(b.nome||'').trim(), doc = String(b.doc||'').replace(/\D/g,'');
      if (!nome) return json(res, 400, { erro: 'Informe o nome do cliente' });
      if (doc && doc.length !== 11 && doc.length !== 14) return json(res, 400, { erro: 'CPF deve ter 11 dígitos e CNPJ 14' });
      if (b.email && !/^\S+@\S+\.\S+$/.test(b.email)) return json(res, 400, { erro: 'E-mail inválido' });
      if (doc && db.prepare('SELECT id FROM clientes WHERE doc=? AND id<>?').get(doc, id)) return json(res, 409, { erro: 'Já existe cliente com este CPF/CNPJ' });
      if (req.method === 'POST') { const r = db.prepare('INSERT INTO clientes(nome,doc,telefone,email,endereco) VALUES(?,?,?,?,?)').run(nome.toUpperCase(), doc, b.telefone||'', b.email||'', b.endereco||''); return json(res, 201, { id: Number(r.lastInsertRowid) }); }
      if (req.method === 'PUT') { const r = db.prepare('UPDATE clientes SET nome=?,doc=?,telefone=?,email=?,endereco=? WHERE id=?').run(nome.toUpperCase(), doc, b.telefone||'', b.email||'', b.endereco||'', id); return json(res, r.changes ? 200 : 404, { ok: !!r.changes }); }
    }
    if (u.pathname.startsWith('/api/usuarios')) {
      const me = auth(req, true); if (!me) return json(res, 403, { erro: 'Acesso restrito ao nível ADMIN' });
      const id = +u.pathname.split('/')[3] || 0, all = () => db.prepare('SELECT id,nome,nivel,fixo FROM usuarios ORDER BY nome').all();
      if (req.method === 'GET') return json(res, 200, all());
      const admins = () => db.prepare("SELECT COUNT(*) n FROM usuarios WHERE nivel='ADMIN'").get().n, cur = id && db.prepare('SELECT * FROM usuarios WHERE id=?').get(id);
      if (req.method === 'DELETE') {
        if (!cur) return json(res, 404, {});
        if (cur.fixo) return json(res, 400, { erro: 'O USUÁRIO MESTRE não pode ser excluído' });
        if (cur.id === me.id) return json(res, 400, { erro: 'Você não pode excluir o próprio usuário' });
        if (cur.nivel === 'ADMIN' && admins() <= 1) return json(res, 400, { erro: 'Mantenha ao menos um ADMIN' });
        db.prepare('DELETE FROM usuarios WHERE id=?').run(id); for (const [t,x] of sessions) if (x.id === id) sessions.delete(t); return json(res, 200, { ok: 1 });
      }
      const b = await body(req) || {}, nome = String(b.nome||'').trim().toUpperCase(), nivel = b.nivel, senha = String(b.senha||'');
      if (!nome || nome.length > 40) return json(res, 400, { erro: 'Informe o nome (até 40 caracteres)' });
      if (!['ADMIN','GERENTE','CAIXA'].includes(nivel)) return json(res, 400, { erro: 'Nível de acesso inválido' });
      if (db.prepare('SELECT * FROM usuarios').all().some(x => x.id !== id && x.nome.toUpperCase() === nome)) return json(res, 409, { erro: 'Já existe usuário com este nome' });
      if (req.method === 'POST') { if (senha.length < 3) return json(res, 400, { erro: 'Senha com ao menos 3 caracteres' });
        const r = db.prepare('INSERT INTO usuarios(nome,senha,nivel) VALUES(?,?,?)').run(nome, hash(senha), nivel); return json(res, 201, { id: Number(r.lastInsertRowid) }); }
      if (req.method === 'PUT') {
        if (!cur) return json(res, 404, {});
        if (senha && senha.length < 3) return json(res, 400, { erro: 'Senha com ao menos 3 caracteres' });
        if (cur.fixo && (nome !== cur.nome || nivel !== 'ADMIN')) return json(res, 400, { erro: 'O USUÁRIO MESTRE mantém nome e nível ADMIN' });
        if (cur.nivel === 'ADMIN' && nivel !== 'ADMIN' && admins() <= 1) return json(res, 400, { erro: 'Mantenha ao menos um ADMIN' });
        db.prepare('UPDATE usuarios SET nome=?,nivel=?,senha=? WHERE id=?').run(nome, nivel, senha ? hash(senha) : cur.senha, id);
        for (const x of sessions.values()) if (x.id === id) { x.nome = nome; x.nivel = nivel; }
        return json(res, 200, { ok: 1 });
      }
    }
    if (u.pathname === '/api/scan' && req.method === 'POST') {
      const b = await body(req) || {}, cod = String(b.codigo || '').trim();
      if (!/^[0-9A-Za-z.\-]{3,30}$/.test(cod)) return json(res, 400, { erro: 'Código inválido' });
      const nome = String(b.leitor || 'LEITOR').slice(0, 30); leitores.set(nome, Date.now());
      scans.push({ id: ++scanSeq, codigo: cod, leitor: nome, t: Date.now() }); if (scans.length > 100) scans.shift();
      return json(res, 201, { ok: true, id: scanSeq, produto: achaCodigo(cod) });
    }
    if (u.pathname === '/api/scan' && req.method === 'GET') {
      lastPdv = Date.now(); const since = +u.searchParams.get('since') || 0;
      return json(res, 200, { seq: scanSeq, scans: scans.filter(x => x.id > since), leitores: leitoresAtivos() });
    }
    if (u.pathname === '/api/scan/ping') { leitores.set(String(u.searchParams.get('leitor') || 'LEITOR').slice(0, 30), Date.now()); return json(res, 200, { ok: 1, leitores: leitoresAtivos(), pdv: Date.now() - lastPdv < 4000 }); }
    if (u.pathname === '/api/rede') return json(res, 200, { ips: redeIps(), porta: PORT, https: httpsOn, httpsPorta: HTTPS_PORT, chave: cross ? undefined : leitorKey });
    if (u.pathname === '/api/produto-codigo') { const p = achaCodigo(String(u.searchParams.get('c') || '')); return json(res, p ? 200 : 404, p || {}); }
    if (u.pathname.startsWith('/api/contas')) {
      const me = auth(req); if (!me) return json(res, 401, { erro: 'Faça login' });
      const parts = u.pathname.split('/'), kind = parts[2], id = +parts[3] || 0, act = parts[4], canDel = ['ADMIN','GERENTE'].includes(me.nivel);
      const q = (u.searchParams.get('q') || '').toLowerCase(), now = new Date().toISOString();
      if (kind === 'os') {
        if (parts[3] === 'opcoes') return json(res, 200, { tipos: OS_TIPOS, modelos: OS_MODELOS, baixas: OS_BAIXAS });
        if (req.method === 'GET' && !id) return json(res, 200, db.prepare('SELECT * FROM os ORDER BY id DESC').all().filter(o => !q || String(o.id).padStart(6,'0').includes(q) || [o.cliente,o.tipo,o.modelo,o.status].some(x => (x||'').toLowerCase().includes(q))));
        if (req.method === 'GET') { const o = db.prepare('SELECT * FROM os WHERE id=?').get(id); return json(res, o ? 200 : 404, o || {}); }
        if (req.method === 'POST' && !id) {
          const b = await body(req) || {}; let nome = String(b.cliente||'').trim().toUpperCase(), cid = null;
          if (b.cliente_id) { const c = db.prepare('SELECT * FROM clientes WHERE id=?').get(+b.cliente_id); if (c) { cid = c.id; nome = c.nome; } }
          if (!nome) return json(res, 400, { erro: 'Informe o cliente' });
          if (!OS_TIPOS.includes(b.tipo)) return json(res, 400, { erro: 'Informe o tipo da OS' });
          if (!OS_MODELOS.includes(b.modelo)) return json(res, 400, { erro: 'Informe o modelo da OS' });
          const d = String(b.descricao||'').trim(); if (!d || d.length > 500) return json(res, 400, { erro: 'Descreva o que está acontecendo (até 500 caracteres)' });
          const r = db.prepare('INSERT INTO os(cliente_id,cliente,tipo,modelo,descricao,status,data,operador) VALUES(?,?,?,?,?,?,?,?)').run(cid, nome, b.tipo, b.modelo, d, '0- EM ABERTO', now, me.nome);
          return json(res, 201, { id: Number(r.lastInsertRowid) });
        }
        if (req.method === 'POST' && act === 'baixa') {
          const b = await body(req) || {}, o = db.prepare('SELECT * FROM os WHERE id=?').get(id);
          if (!o) return json(res, 404, {}); if (!OS_BAIXAS.includes(b.status)) return json(res, 400, { erro: 'Status de baixa inválido' });
          if (!o.status.startsWith('0-')) return json(res, 409, { erro: 'Esta OS já foi baixada' });
          const aut = autOk(req, b, 'os:' + id); if (!aut) return json(res, 403, NEGA_AUT);
          db.prepare('UPDATE os SET status=?, baixa_em=?, baixa_por=? WHERE id=?').run(b.status, now, aut, id); return json(res, 200, { ok: 1 });
        }
        if (req.method === 'DELETE') { if (!canDel) return json(res, 403, { erro: 'Somente ADMIN ou GERENTE excluem' }); const r = db.prepare('DELETE FROM os WHERE id=?').run(id); return json(res, r.changes ? 200 : 404, { ok: !!r.changes }); }
      } else {
        if (parts[3] === 'opcoes') return json(res, 200, { formas: CT_FORMAS, baixas: ['PAGO','CANCELADO'] });
        if (req.method === 'GET' && !id) return json(res, 200, db.prepare('SELECT * FROM contas ORDER BY id DESC').all().filter(c => !q || String(c.id).padStart(6,'0').includes(q) || [c.cliente,c.forma,c.status].some(x => (x||'').toLowerCase().includes(q))));
        if (req.method === 'POST' && !id) {
          const b = await body(req) || {}, c = db.prepare('SELECT * FROM clientes WHERE id=?').get(+b.cliente_id || 0), valor = Math.round(Number(b.valor) * 100) / 100;
          if (!c) return json(res, 400, { erro: 'Informe o cliente cadastrado' });
          if (!CT_FORMAS.includes(b.forma)) return json(res, 400, { erro: 'Forma de pagamento inválida' });
          if (!Number.isFinite(valor) || valor <= 0) return json(res, 400, { erro: 'Informe o valor' });
          if (!/^\d{4}-\d{2}-\d{2}$/.test(b.vencimento || '')) return json(res, 400, { erro: 'Informe o vencimento' });
          const r = db.prepare('INSERT INTO contas(cliente_id,cliente,forma,valor,vencimento,status,criado_em) VALUES(?,?,?,?,?,?,?)').run(c.id, c.nome, b.forma, valor, b.vencimento, 'EM ABERTO', now);
          return json(res, 201, { id: Number(r.lastInsertRowid) });
        }
        if (req.method === 'POST' && act === 'baixa') {
          const b = await body(req) || {}, c = db.prepare('SELECT * FROM contas WHERE id=?').get(id);
          if (!c) return json(res, 404, {}); if (!['PAGO','CANCELADO'].includes(b.status)) return json(res, 400, { erro: 'Status de baixa inválido' });
          if (c.status !== 'EM ABERTO') return json(res, 409, { erro: 'Esta conta já foi baixada' });
          const aut = autOk(req, b, 'conta:' + id); if (!aut) return json(res, 403, NEGA_AUT);
          db.prepare('UPDATE contas SET status=?, baixa_em=?, baixa_por=? WHERE id=?').run(b.status, now, aut, id);
          if (b.status === 'PAGO' && c.venda_id && !db.prepare("SELECT 1 FROM contas WHERE venda_id=? AND status='EM ABERTO'").get(c.venda_id)) db.prepare("UPDATE vendas SET situacao='PAGO' WHERE id=?").run(c.venda_id);
          return json(res, 200, { ok: 1 });
        }
        if (req.method === 'DELETE') { if (!canDel) return json(res, 403, { erro: 'Somente ADMIN ou GERENTE excluem' }); const r = db.prepare('DELETE FROM contas WHERE id=?').run(id); return json(res, r.changes ? 200 : 404, { ok: !!r.changes }); }
      }
      return json(res, 404, {});
    }
    if (u.pathname.startsWith('/api/vendas/') && req.method === 'PUT') {
      const id = +u.pathname.split('/')[3], v = await body(req) || {}, vd = db.prepare('SELECT * FROM vendas WHERE id=?').get(id);
      if (!vd) return json(res, 404, {}); if (vd.situacao !== 'EM ABERTO' || vd.pagamento) return json(res, 409, { erro: 'Só vendas em aberto podem ser alteradas' });
      if (!Array.isArray(v.itens) || !v.itens.length || !v.itens.every(i => Number.isInteger(i.qtd) && i.qtd >= 1 && Number.isFinite(i.preco) && i.preco >= 0)) return json(res, 400, { erro: 'Itens inválidos' });
      const rr = x => Math.round(x * 100) / 100, subtotal = rr(v.itens.reduce((a, i) => a + i.qtd * i.preco, 0)), desconto = rr(Math.min(Math.max(+v.desconto || 0, 0), subtotal));
      db.prepare('UPDATE vendas SET cliente=?,cpf=?,subtotal=?,desconto=?,total=?,operador=? WHERE id=?').run(v.cliente || 'CONSUMIDOR FINAL', v.cpf || '', subtotal, desconto, rr(subtotal - desconto), v.operador || vd.operador || '', id);
      db.prepare('DELETE FROM itens WHERE venda_id=?').run(id); const ii = db.prepare('INSERT INTO itens(venda_id,codigo,descricao,qtd,preco,unidade) VALUES(?,?,?,?,?,?)');
      v.itens.forEach(i => ii.run(id, i.codigo, i.descricao, i.qtd, i.preco, i.unidade || 'UN'));
      if (v.pedido) db.prepare('UPDATE vendas SET tipo_pedido=?,atendimento=?,vendedor=?,observacao=? WHERE id=?').run(String(v.pedido.tipo||''), String(v.pedido.atendimento||''), String(v.pedido.vendedor||''), String(v.pedido.observacao||'').slice(0,300), id);
      return json(res, 200, { id, total: rr(subtotal - desconto) });
    }
    if (u.pathname.startsWith('/api/vendas/') && u.pathname.endsWith('/baixa') && req.method === 'POST') {
      const id = +u.pathname.split('/')[3], v = await body(req) || {};
      const aut = autOk(req, v, 'venda:' + id); if (!aut) return json(res, 403, NEGA_AUT);
      if (Array.isArray(v.pagamentos) && v.pagamentos.length) {
        const vd = db.prepare('SELECT * FROM vendas WHERE id=?').get(id);
        if (!vd || vd.situacao !== 'EM ABERTO') return json(res, 409, { erro: 'Orçamento já baixado' });
        const rr = x => Math.round(x * 100) / 100, FORMAS = ['DINHEIRO','CRÉDITO','DÉBITO','PIX','PROMISSÓRIA','CHEQUE'];
        const desconto = rr(Math.min(Math.max(+v.desconto || 0, 0), vd.subtotal)), total = rr(vd.subtotal - desconto);
        const pags = v.pagamentos.map(p => ({ forma: p.forma, valor: rr(Number(p.valor)), parcelas: (p.forma === 'CRÉDITO' && Number.isInteger(p.parcelas) && p.parcelas >= 1 && p.parcelas <= 12) ? p.parcelas : 1 }));
        if (!pags.every(p => FORMAS.includes(p.forma) && Number.isFinite(p.valor) && p.valor >= 0)) return json(res, 400, { erro: 'Forma de pagamento inválida' });
        const troco = rr(Math.max(0, Number(v.troco) || 0)), dinheiro = rr(pags.filter(p => p.forma === 'DINHEIRO').reduce((a, p) => a + p.valor, 0));
        if (troco > dinheiro + 0.004 || Math.abs(rr(pags.reduce((a, p) => a + p.valor, 0) - troco) - total) > 0.004) return json(res, 400, { erro: 'Pagamentos não conferem com o total' });
        const prom = pags.filter(p => p.forma === 'PROMISSÓRIA' && p.valor > 0); let cliProm = null;
        if (prom.length) {
          cliProm = db.prepare('SELECT * FROM clientes WHERE id=?').get(+v.cliente_id || 0) || db.prepare('SELECT * FROM clientes').all().find(x => x.nome.toUpperCase() === String(vd.cliente).toUpperCase());
          if (!cliProm) return json(res, 400, { erro: 'Informe o cliente cadastrado para lançar a promissória' });
          if (v.vencimento && !/^\d{4}-\d{2}-\d{2}$/.test(v.vencimento)) return json(res, 400, { erro: 'Vencimento inválido' });
          if (db.prepare("SELECT 1 FROM contas WHERE venda_id=? AND forma='PROMISSÓRIA'").get(id)) return json(res, 409, { erro: 'Promissória já lançada' });
        }
        db.prepare('UPDATE vendas SET desconto=?,total=?,pagamento=?,troco=?,situacao=?,cliente=? WHERE id=?').run(desconto, total, pags.length === 1 ? pags[0].forma : 'MISTO', troco, prom.length ? 'EM ABERTO' : 'PAGO', cliProm ? cliProm.nome : vd.cliente, id);
        db.prepare("UPDATE vendas SET status_pedido='9-Faturado' WHERE id=? AND status_pedido IS NOT NULL").run(id);
      db.prepare('DELETE FROM pagamentos WHERE venda_id=?').run(id);
        pags.forEach(p => db.prepare('INSERT INTO pagamentos(venda_id,forma,valor,parcelas) VALUES(?,?,?,?)').run(id, p.forma, p.valor, p.parcelas || 1));
        if (cliProm) prom.forEach(p => db.prepare('INSERT INTO contas(venda_id,cliente_id,cliente,forma,valor,vencimento,status,criado_em) VALUES(?,?,?,?,?,?,?,?)').run(id, cliProm.id, cliProm.nome, 'PROMISSÓRIA', p.valor, v.vencimento || addDays(30), 'EM ABERTO', new Date().toISOString()));
        db.prepare('UPDATE vendas SET baixa_por=? WHERE id=?').run(aut, id);
        return json(res, 200, { ok: true, total });
      }
      if (v.pagamento === 'PROMISSÓRIA') {
        const vd = db.prepare('SELECT * FROM vendas WHERE id=?').get(id);
        if (!vd || vd.situacao !== 'EM ABERTO') return json(res, 409, { ok: false });
        const c = db.prepare('SELECT * FROM clientes').all().find(x => x.nome.toUpperCase() === String(vd.cliente).toUpperCase());
        if (!c) return json(res, 400, { erro: 'Promissória exige cliente cadastrado' });
        if (db.prepare("SELECT 1 FROM contas WHERE venda_id=? AND forma='PROMISSÓRIA'").get(id)) return json(res, 409, { erro: 'Promissória já lançada' });
        db.prepare('INSERT INTO contas(venda_id,cliente_id,cliente,forma,valor,vencimento,status,criado_em) VALUES(?,?,?,?,?,?,?,?)').run(id, c.id, c.nome, 'PROMISSÓRIA', vd.total, addDays(30), 'EM ABERTO', new Date().toISOString());
        db.prepare("UPDATE vendas SET pagamento='PROMISSÓRIA' WHERE id=?").run(id);
        db.prepare('UPDATE vendas SET baixa_por=? WHERE id=?').run(aut, id);
        return json(res, 200, { ok: true, conta: true });
      }

      const r = db.prepare("UPDATE vendas SET situacao='PAGO', pagamento=? WHERE id=? AND situacao='EM ABERTO'").run(v.pagamento||'DINHEIRO', id);
      if (r.changes) db.prepare('UPDATE vendas SET baixa_por=? WHERE id=?').run(aut, id);
      return json(res, r.changes ? 200 : 409, { ok: !!r.changes });
    }
    if (u.pathname === '/api/tef/agent' && req.method === 'POST') { await body(req); return json(res, 200, { ok: 1 }); }
    if (u.pathname === '/api/tef/status') return json(res, 200, tefStatus());
    if (u.pathname === '/api/tef/log') { const since = +u.searchParams.get('since') || 0; return json(res, 200, { log: tef.log.filter(x => x.id > since) }); }
    if (u.pathname === '/api/tef/poll') {
      const novo = Date.now() - tef.poll >= 5000; tef.poll = Date.now(); const dev = String(u.searchParams.get('dev') || '').slice(0, 30); if (dev) tef.dev = dev; if (novo) tlog('PinPad conectado' + (tef.dev ? ': ' + tef.dev : ''));
      const c = tef.cmd; if (c) { tefAvanca(c); if (!tef.cmd) { /* terminou agora */ } }
      const cc = tef.cmd; if (cc && !cc.vistoT) { cc.vistoT = Date.now(); tlog('PinPad reconheceu o pagamento'); }
      const ul = tef.ultimo && Date.now() - tef.ultimo.t < 4000 ? tef.ultimo : null;
      return json(res, 200, { cmd: cc && { id: cc.id, forma: cc.forma, valor: cc.valor, fase: cc.fase || 'AGUARDANDO', el: Date.now() - (cc.vistoT || Date.now()), tq: cc.forma === 'PIX' ? T_PIXGERA : T_AGUARDA, dur: cc.forma === 'PIX' ? T_QR : T_CARTAO }, ultimo: ul, ativo: tefAtivo() });
    }
    if (u.pathname === '/api/tef/resp' && req.method === 'POST') { const b = await body(req) || {}, t = tef.tx[b.id]; if (t && !t.fim && b.r === 'CANCEL') t.resp = 'CANCEL'; return json(res, 200, { ok: 1 }); }
    if (u.pathname === '/api/tef/pagar' && req.method === 'POST') {
      const b = await body(req) || {}; if (!pinOk()) return json(res, 409, { erro: -30 });
      const id = ++tef.n; tef.tx[id] = { id, forma: b.forma, valor: b.valor, t0: Date.now(), msg: 'INICIANDO....' }; tef.cmd = tef.tx[id]; tlog('Enviando valor: ' + moeda(b.valor) + ' (' + b.forma + ')'); return json(res, 200, { id });
    }
    if (u.pathname.startsWith('/api/tef/tx/')) {
      const t = tef.tx[+u.pathname.split('/')[4]]; if (!t) return json(res, 404, {});
      tefAvanca(t); return json(res, 200, { msg: t.msg, fim: t.fim || null, erro: t.fim === 'ERRO' ? -30 : null });
    }
    const MODOS = { '/orcamentos.html': 'orc', '/cupom.html': 'cupom' };
    if (MODOS[u.pathname]) {
      const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8').replace('<head>', '<head><script>window.APP_MODE="' + MODOS[u.pathname] + '"</script>');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(html);
    }
    let f = path.join(PUB, u.pathname === '/' ? 'index.html' : u.pathname);
    if (!f.startsWith(PUB) || !fs.existsSync(f)) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, {'Content-Type': mime[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(res);
  } catch (e) { json(res, 500, { erro: String(e.message) }); }
};
http.createServer(handler).on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'ERRO: a porta ' + PORT + ' já está em uso por outro programa.' : 'ERRO no servidor: ' + e.message); process.exit(1); }).listen(PORT, '0.0.0.0', () => { console.log('NFC-e RMC em http://localhost:' + PORT); iniciaHttps(); });
/* HTTPS opcional (necessário para a câmera do celular funcionar na rede). Gera certificado autoassinado. */
function iniciaHttps() {
  const https = require('https'), { execFile } = require('child_process'), ips = redeIps(), ipf = path.join(dir, 'cert.ips');
  const win = process.platform === 'win32', pfx = path.join(dir, 'cert.pfx'), key = path.join(dir, 'cert.key'), crt = path.join(dir, 'cert.crt');
  const start = opts => { try { https.createServer(opts, handler).on('error', () => {}).listen(HTTPS_PORT, '0.0.0.0', () => { httpsOn = true; console.log('HTTPS em https://localhost:' + HTTPS_PORT); }); } catch (e) { console.log('HTTPS desativado:', e.message); } };
  const pronto = () => win ? fs.existsSync(pfx) : (fs.existsSync(key) && fs.existsSync(crt));
  const carrega = () => start(win ? { pfx: fs.readFileSync(pfx), passphrase: 'rmc' } : { key: fs.readFileSync(key), cert: fs.readFileSync(crt) });
  const mudou = !fs.existsSync(ipf) || fs.readFileSync(ipf, 'utf8') !== ips.join(',');
  if (pronto() && !mudou) return carrega();
  const fim = e => { if (e || !pronto()) return console.log('HTTPS: não foi possível gerar o certificado (' + (e ? e.message.split('\n')[0] : 'arquivo ausente') + ')'); fs.writeFileSync(ipf, ips.join(',')); carrega(); };
  if (win) {
    const san = ['DNS=localhost', 'IPAddress=127.0.0.1', ...ips.map(i => 'IPAddress=' + i)].join('&');
    const ps = `$c=New-SelfSignedCertificate -Subject 'CN=NFC-e RMC' -TextExtension @('2.5.29.17={text}${san}') -KeyExportPolicy Exportable -CertStoreLocation Cert:\\CurrentUser\\My -NotAfter (Get-Date).AddYears(10); $p=ConvertTo-SecureString 'rmc' -AsPlainText -Force; Export-PfxCertificate -Cert $c -FilePath '${pfx}' -Password $p | Out-Null; Remove-Item $c.PSPath`;
    execFile('powershell', ['-NoProfile', '-Command', ps], { timeout: 30000, windowsHide: true }, fim);
  } else {
    const san = 'subjectAltName=DNS:localhost,IP:127.0.0.1' + ips.map(i => ',IP:' + i).join('');
    execFile('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt, '-days', '3650', '-subj', '/CN=NFC-e RMC', '-addext', san], { timeout: 30000 }, fim);
  }
}
