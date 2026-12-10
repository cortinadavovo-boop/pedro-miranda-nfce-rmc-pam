/* Gera um .exe portátil por aplicativo com Node.js SEA (Single Executable Application, oficial do Node 22).
   Não usa pkg: o script é injetado no próprio node.exe e os arquivos (public/) são lidos do disco, ao lado do .exe.
   Uso: node build-exes.js <pasta_de_saida>   (padrão: ../out)  — roda no GitHub Actions (Windows). */
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');

const APPS = [
  { pasta: 'NFC-e RMC',            exe: 'NFC-e RMC',            pagina: '/',                  kind: 'server' },
  { pasta: 'Orcamentos',           exe: 'Orcamentos',           pagina: '/orcamentos.html',   kind: 'server' },
  { pasta: 'Cupom Fiscal',         exe: 'Cupom Fiscal',         pagina: '/cupom.html',        kind: 'server' },
  { pasta: 'Cadastro de Produtos', exe: 'Cadastro de Produtos', pagina: '/cadprodutos.html',  kind: 'server' },
  { pasta: 'Contas a Receber',     exe: 'Contas a Receber',     pagina: '/contas.html',       kind: 'server' },
  { pasta: 'Leitor',               exe: 'Leitor',               pagina: '/leitor.html',       kind: 'server' },
  { pasta: 'Agente TEF',           exe: 'Agente TEF 4.1.8',     pagina: 'http://127.0.0.1:3002/', kind: 'agente' },
];

// Cabeçalho do script de cada aplicativo: define o banco na pasta do usuário, abre a janela e,
// se o servidor já estiver rodando (outro .exe do RMC), só abre a página sem iniciar outro servidor.
function cabecalho(a) {
  const url = a.kind === 'agente' ? a.pagina : 'http://localhost:3000' + a.pagina;
  return `process.env.RMC_DATA = process.env.RMC_DATA || require('path').join(process.env.LOCALAPPDATA || require('os').homedir(), 'NFC-e RMC', 'data');
const __http = require('http'), __cp = require('child_process');
function abrir(u) {
  if (process.env.RMC_NO_OPEN) return;
  const p = __cp.spawn('cmd', ['/c', 'start', '', 'msedge', '--app=' + u], { detached: true, stdio: 'ignore', windowsHide: true });
  p.on('error', () => {}); p.unref();
}
`;
}

// Monta o script único de um aplicativo (SEA não aceita require de arquivos vizinhos).
function montar(a, raiz = process.cwd()) {
  const url = a.kind === 'agente' ? a.pagina : 'http://localhost:3000' + a.pagina;
  if (a.kind === 'agente') {
    const agente = fs.readFileSync(path.join(raiz, 'agente.js'), 'utf8');
    return cabecalho(a) + `setTimeout(() => abrir(${JSON.stringify(url)}), 1500);\n` + agente + '\n';
  }
  const server = fs.readFileSync(path.join(raiz, 'server.js'), 'utf8');
  return cabecalho(a) + `function servidorNoAr(cb) { __http.get('http://127.0.0.1:3000/api/produtos', r => { r.resume(); cb(true); }).on('error', () => cb(false)); }
servidorNoAr(no => {
  if (no) { abrir(${JSON.stringify(url)}); return; }
  setTimeout(() => abrir(${JSON.stringify(url)}), 1500);
  iniciarServidor();
});
function iniciarServidor() {
${server}
}
`;
}

// Subsistema GUI (2) no cabeçalho PE: o .exe não abre a janela preta do CMD. Confere o resultado.
function subsistemaGUI(exe) {
  const b = fs.readFileSync(exe), pe = b.readUInt32LE(0x3c);
  if (b.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('cabeçalho PE inválido em ' + exe);
  if (b.readUInt16LE(pe + 24) !== 0x20b) throw new Error('não é PE32+ (x64): ' + exe);
  b.writeUInt16LE(2, pe + 24 + 68);
  fs.writeFileSync(exe, b);
  if (fs.readFileSync(exe).readUInt16LE(pe + 24 + 68) !== 2) throw new Error('falha ao definir subsistema GUI');
}

function postjectBin() {
  const dir = path.dirname(require.resolve('postject/package.json'));
  const bin = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).bin;
  return path.join(dir, typeof bin === 'string' ? bin : bin.postject);
}

async function gerar(saida = '../out') {
  const raiz = process.cwd(), tmp = path.join(raiz, 'sea-tmp');
  fs.rmSync(saida, { recursive: true, force: true }); fs.mkdirSync(saida, { recursive: true });
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  for (const [i, a] of APPS.entries()) {
    console.log('>> Gerando ' + a.exe + '.exe (Node SEA)');
    const main = path.join(tmp, `main-${i}.js`), blob = path.join(tmp, `sea-${i}.blob`), cfg = path.join(tmp, `sea-${i}.json`);
    fs.writeFileSync(main, montar(a, raiz));
    fs.writeFileSync(cfg, JSON.stringify({ main, output: blob, disableExperimentalSEAWarning: true }));
    execFileSync(process.execPath, ['--experimental-sea-config', cfg], { stdio: 'inherit' });
    if (!fs.existsSync(blob)) throw new Error('blob SEA não gerado para ' + a.exe);
    const pasta = path.join(saida, a.pasta); fs.mkdirSync(pasta, { recursive: true });
    const alvo = path.join(pasta, a.exe + '.exe');
    fs.copyFileSync(process.execPath, alvo);                              // runtime Node 22 (node.exe)
    try { await require('rcedit')(alvo, { icon: path.join(raiz, 'icone.ico') }); }
    catch (e) { console.log('   aviso: ícone não aplicado (' + e.message + ')'); }
    execFileSync(process.execPath, [postjectBin(), alvo, 'NODE_SEA_BLOB', blob, '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2'], { stdio: 'inherit' });
    subsistemaGUI(alvo);
    if (a.kind === 'server') {
      const origem = path.join(raiz, 'public'), destino = path.join(pasta, 'public');
      if (!fs.existsSync(path.join(origem, 'index.html'))) throw new Error('public/index.html ausente');
      fs.cpSync(origem, destino, { recursive: true });
      if (!fs.existsSync(path.join(destino, 'index.html'))) throw new Error('falha ao copiar public/');
    }
    const tam = fs.statSync(alvo).size;
    if (tam < 20 * 1024 * 1024) throw new Error(a.exe + '.exe muito pequeno (' + tam + ' bytes)');
    console.log('OK ' + a.exe + '.exe (' + Math.round(tam / 1048576) + ' MB)');
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('Concluído: ' + APPS.length + ' executáveis em ' + saida);
}

if (require.main === module) gerar(process.argv[2] || '../out').catch(e => { console.error('ERRO: ' + e.message); process.exit(1); });
module.exports = { APPS, montar, cabecalho };
