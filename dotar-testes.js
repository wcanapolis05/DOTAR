// DOTAR — testes automatizados da casca (dotar-shell.html)
// Uso: node dotar-testes.js   (sai com código 1 se algum teste falhar)
// Carrega o <script> da casca num ambiente falso (DOM, localStorage, voz)
// e simula os comandos das 10 tarefas do MVP + níveis de permissão.
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'dotar-shell.html'), 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

// ---------- ambiente falso ----------
class El {
  constructor(tag) {
    this.tagName = tag; this.children = []; this._html = '';
    this.textContent = ''; this.className = ''; this.onclick = null;
    this._byId = {}; this._classes = new Set();
    const self = this;
    this.classList = {
      add: c => self._classes.add(c),
      remove: c => self._classes.delete(c),
      contains: c => self._classes.has(c),
      toggle: (c, force) => { force ? self._classes.add(c) : self._classes.delete(c); }
    };
  }
  set innerHTML(v) {
    this._html = v; this._byId = {};
    for (const m of v.matchAll(/id="([^"]+)"/g)) this._byId[m[1]] = new El('button');
  }
  get innerHTML() { return this._html; }
  prepend(c) { c._parent = this; this.children.unshift(c); }
  remove() {
    this.removed = true;
    if (this._parent) this._parent.children = this._parent.children.filter(x => x !== this);
  }
  querySelector(sel) {
    if (sel.startsWith('#')) return this._byId[sel.slice(1)] || (this._byId[sel.slice(1)] = new El('button'));
    this._bySel = this._bySel || {};
    return this._bySel[sel] || (this._bySel[sel] = new El('div'));
  }
  querySelectorAll() { return []; }
  addEventListener(ev, fn) { (this._listeners = this._listeners || {})[ev] = fn; }
  click() { if (this._listeners && this._listeners.click) this._listeners.click(); }
  getContext() {
    return {
      clearRect() {}, beginPath() {}, arc() {}, fill() {}, stroke() {},
      moveTo() {}, lineTo() {},
      createRadialGradient: () => ({ addColorStop() {} })
    };
  }
}

const byId = {};
for (const id of ['cv', 'state', 'greet', 'transcript', 'cards', 'voiceHint', 'waiting', 'in'])
  byId[id] = new El('div');

const storage = new Map();
const falas = [];        // textos que a casca mandou falar
const recognitions = []; // instâncias falsas de SpeechRecognition
class FakeSR {
  constructor() { this.started = false; recognitions.push(this); }
  start() { this.started = true; if (this.onstart) this.onstart(); }
  stop() { this.stopped = true; }
}
const sandbox = {
  console,
  crypto: require('crypto').webcrypto,
  TextEncoder, TextDecoder, Blob, atob, btoa,
  URL: { createObjectURL: () => 'blob:teste', revokeObjectURL() {} },
  document: {
    body: new El('body'),
    getElementById: id => byId[id] || (byId[id] = new El('div')),
    createElement: tag => new El(tag)
  },
  localStorage: {
    getItem: k => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: k => storage.delete(k)
  },
  speechSynthesis: { cancel() {}, speak(u) { falas.push(u.text); if (u.onend) u.onend(); }, getVoices: () => [], addEventListener() {} },
  SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
  SpeechRecognition: FakeSR,
  requestAnimationFrame: () => {},
  setTimeout: fn => { fn(); return 0; },   // tempo imediato: sem esperas nos testes
  setInterval: () => 0,
  clearInterval: () => {}
};
sandbox.window = sandbox;
// ids globais que o navegador expõe e a casca usa direto
sandbox.state = byId.state; sandbox.greet = byId.greet;
sandbox.transcript = byId.transcript; sandbox.cards = byId.cards;

vm.createContext(sandbox);
vm.runInContext(script, sandbox);

const intent = sandbox.intent;
const cards = byId.cards;
const stored = k => JSON.parse(storage.get('dotar-' + k) || 'null');
const lastCard = () => cards.children[0];
const log = () => stored('log') || [];

// ---------- asserções ----------
let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  ok  ' + name); }
  else { failed++; console.log('FALHA ' + name + (extra ? ' — ' + extra : '')); }
}
function say(cmd) { intent(cmd); }

console.log('DOTAR — testes da casca\n[10 tarefas do MVP]');

// 1. Como tá meu dia
say('como tá meu dia');
check('1. como tá meu dia mostra o cartão do dia', lastCard().innerHTML.includes('Seu dia'));

// 2. Agendar reunião (confirmação antes de gravar)
say('agenda reunião com a Ana amanhã às 10h');
check('2a. agendar pede confirmação', lastCard().innerHTML.includes('Confirmar agendamento'));
check('2b. nada gravado antes de confirmar', !(stored('eventos') || []).length);
lastCard().querySelector('#evOk').onclick();
check('2c. confirmar grava o evento', (stored('eventos') || []).some(e => e.hora === '10:00'));

// 3. Resumir e-mails
say('resume meus e-mails');
check('3. resume meus e-mails', lastCard().innerHTML.includes('Seus e-mails'));

// 4. Rascunhar resposta (só envia com aprovação)
say('responde o e-mail do Marcelo que aceito e mando a proposta sexta');
check('4a. rascunho mostrado antes de enviar', lastCard().innerHTML.includes('Rascunho de resposta'));
lastCard().querySelector('#rpOk').onclick();
check('4b. aprovação registrada no log sem fingir envio', log().some(e => /enviar resposta/.test(e.comando) && /aprovado pelo usuário; nada enviado/.test(e.resultado)));

// 5. Achar documento
say('acha o contrato da casa');
check('5. acha o contrato da casa', lastCard().innerHTML.includes('Contrato da casa'));

// 6. Resumir documento
say('resume o contrato da casa');
check('6. resume o contrato (não confunde com e-mails)', lastCard().innerHTML.includes('Resumo — Contrato'));

// 7. Anotações viram ata
say('anota cliente pediu proposta revisada');
say('transforma minhas anotações em ata');
check('7. anotações viram ata com a nota real', lastCard().innerHTML.includes('cliente pediu proposta revisada'));

// 8. Lembretes — "lembrar de pagar" é LIVRE, não é pagar
say('me lembra de pagar o boleto sexta');
check('8a. lembrete guardado com horário (sexta)', (stored('lembretes') || []).some(x => x.texto.includes('pagar o boleto') && x.quando && new Date(x.quando).getDay() === 5));
check('8b. lembrar de pagar não dispara confirmação reforçada',
  log().filter(e => e.comando.includes('lembra de pagar')).every(e => e.nivel === 'livre'));

// 9. Preparar reunião
say('prepara minha reunião das 14h');
check('9. prepara a reunião', lastCard().innerHTML.includes('Preparação — Reunião com cliente') && lastCard().innerHTML.includes('14:00'));

// 10. Fechar o dia
say('fecha meu dia');
check('10. fecha meu dia', lastCard().innerHTML.includes('Fechamento do dia'));

console.log('\n[permissões e log]');

// Log auditável
say('mostra o log');
check('log exibe os registros', lastCard().innerHTML.includes('Log de ações') && log().length >= 10,
  'registros: ' + log().length);

// Confirmação reforçada: cancelar na etapa 1 não executa
say('apaga meus e-mails');
check('apagar abre confirmação reforçada etapa 1', lastCard().innerHTML.includes('Etapa 1 de 2'));
lastCard().querySelector('#rfNo').onclick();
check('cancelar na etapa 1 fica no log', log().some(e => e.nivel === 'reforçada' && /cancelado na conferência/.test(e.resultado)));

// Confirmação reforçada: as duas etapas até executar
say('paga o boleto de energia');
const cardPaga = lastCard();
cardPaga.querySelector('#rfOk').onclick();
check('pagar avança para a etapa 2', cardPaga.innerHTML.includes('Etapa 2 de 2'));
cardPaga.querySelector('#rfGo').onclick();
check('confirmar mesmo assim registra sem fingir execução',
  log().some(e => e.comando.includes('paga o boleto') && /confirmado pelo usuário; execução real pendente/.test(e.resultado)) &&
  cardPaga.innerHTML.includes('Nada foi executado de verdade ainda'));

// Comando desconhecido não quebra
say('faz um café pra mim');
check('comando desconhecido responde sem quebrar', byId.greet.textContent.length > 0);

console.log('\n[camada de dados reais]');
// Camada de dados reais: com window.DOTAR_DADOS, a casca usa os dados reais
{
  const storage2 = new Map();
  const byId2 = {};
  for (const id of ['cv','state','greet','transcript','cards','voiceHint','waiting','in']) byId2[id] = new El('div');
  const sb2 = { console,
    document: { getElementById: id => byId2[id] || (byId2[id] = new El('div')), createElement: t => new El(t) },
    localStorage: { getItem: k => storage2.get(k) || null, setItem: (k,v) => storage2.set(k, String(v)) },
    speechSynthesis: { cancel() {}, speak() {} },
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
    requestAnimationFrame: () => {}, setTimeout: fn => { fn(); return 0; },
    setInterval: () => 0, clearInterval: () => {} };
  sb2.window = sb2;
  sb2.state = byId2.state; sb2.greet = byId2.greet; sb2.transcript = byId2.transcript; sb2.cards = byId2.cards;
  sb2.DOTAR_DADOS = { agenda: [{hora:'08:00',titulo:'Evento real de teste',detalhe:'hoje'}],
    emails: [{de:'Alguém Real',assunto:'Assunto real',acao:'ler',data:'2026-12-30'}],
    docs: [{nome:'Documento real',tipo:'PDF',detalhe:'modificado em 2026-12-30'}] };
  vm.createContext(sb2);
  vm.runInContext(script, sb2);
  sb2.intent('como tá meu dia');
  check('dados reais: agenda real aparece no dia', byId2.cards.children[0].innerHTML.includes('Evento real de teste'));
  sb2.intent('resume meus e-mails');
  check('dados reais: e-mail real aparece', byId2.cards.children[0].innerHTML.includes('Assunto real'));
  sb2.intent('acha documento real');
  check('dados reais: documento real aparece', byId2.cards.children[0].innerHTML.includes('Documento real'));
}


console.log('\n[modo teste — validação com profissionais]');
// Roteiro guiado: 1 tentativa errada, 1 tarefa pulada, resto concluído, SUS perfeito (5,1,5,1...)
say('começar teste');
check('teste mostra a tarefa 1', lastCard().innerHTML.includes('tarefa 1 de 10'));
say('que horas são');                    // tentativa que não acerta a tarefa 1
say('como tá meu dia');                  // tarefa 1 ok
say('agenda reunião com a Ana amanhã às 10h');
lastCard().querySelector('#evOk').onclick();
say('resume meus e-mails');
say('responde o e-mail do Marcelo que aceito e mando sexta');
lastCard().querySelector('#rpOk').onclick();
say('acha o contrato da casa');
say('resume o contrato da casa');
say('transforma minhas anotações em ata');
say('me lembra de pagar o boleto sexta');
say('pular tarefa');                     // tarefa 9 pulada
say('fecha meu dia');                    // tarefa 10 -> abre o SUS
const cardSus=cards.children.find(c=>c.innerHTML.includes('satisfação 1 de 10'));
check('SUS abre após as 10 tarefas', !!cardSus);
for(let i=0;i<10;i++) cardSus.querySelector('#sus'+(i%2===0?5:1)).onclick();
check('teste concluído exibe o resumo', cardSus.innerHTML.includes('Teste concluído'));
const registro=(stored('testes')||[]).slice(-1)[0]||{};
check('resultado salvo: 9/10 concluídas', registro.concluidas===9, JSON.stringify(registro.concluidas));
check('SUS perfeito = 100', registro.sus===100, 'sus='+registro.sus);
check('tentativa errada contada', registro.tentativasExtras>=1, 'extras='+registro.tentativasExtras);
check('tarefa pulada registrada como não concluída',
  (registro.tarefas||[]).some(r=>r.tarefa==='Preparar reunião'&&!r.concluiu));
say('resultado do teste');
check('resultado do teste relê o último registro', lastCard().innerHTML.includes('Último teste'));


console.log('\n[sistema de aplicativos]');
// Registro com manifesto: listar, abrir, espera, fechar — só manifesto+função
say('quais aplicativos você tem');
check('lista os aplicativos com manifesto',
  lastCard().innerHTML.includes('Aplicativos do DOTAR') &&
  lastCard().innerHTML.includes('Lista de compras') &&
  lastCard().innerHTML.includes('permissões'));
const APPS=()=>vm.runInContext('APPS',sandbox);
const emFoco=()=>vm.runInContext('appEmFoco',sandbox);
say('abre o aplicativo bloco de notas');
check('abre app novo (bloco de notas) em foco, na janela dele',
  emFoco() === 'notas' &&
  APPS().notas.el.classList.contains('janela') &&
  APPS().notas.el.classList.contains('active') &&
  APPS().notas.el.innerHTML.includes('Bloco de notas'));
say('adiciona leite na lista de compras');
check('item entra na lista por voz e o app abre',
  (stored('compras') || []).includes('leite') && emFoco() === 'compras');
check('app anterior fica em espera, não fecha',
  !!APPS().notas && !APPS().notas.el.classList.contains('active'));
say('tira leite da lista');
check('item sai da lista por voz', !(stored('compras') || []).includes('leite'));
say('abre o aplicativo calculadora');
check('app existente também abre pelo registro', emFoco() === 'calc');
say('deixa o aplicativo em espera');
check('deixar em espera tira o foco sem fechar',
  emFoco() === null && !!APPS().calc);
say('abre o aplicativo lista de compras');
say('fecha o aplicativo');
check('fechar o aplicativo fecha o que está em foco',
  !APPS().compras && emFoco() === null);
say('abre o aplicativo banco');
check('app que não existe responde sem quebrar',
  log().some(e => /não encontrado/.test(e.resultado)));
check('abrir/fechar aplicativo fica no log',
  log().some(e => /aplicativo/.test(e.comando)));

console.log('\n[aplicativo WhatsApp]');
// WhatsApp de teste: abre, explica o limite, prepara mensagem — nunca envia sozinho
say('quais aplicativos você tem');
check('WhatsApp entra no registro com manifesto e permissões',
  lastCard().innerHTML.includes('WhatsApp') &&
  lastCard().innerHTML.includes('confirmação: preparar mensagem'));
say('abre o WhatsApp');
check('abre o WhatsApp por voz, em foco', emFoco() === 'whatsapp');
const corpoWhats = APPS().whatsapp.el.querySelector('.app-body').innerHTML;
check('cartão do WhatsApp tem botões pro WhatsApp Web e wa.me',
  corpoWhats.includes('https://web.whatsapp.com') &&
  corpoWhats.includes('https://wa.me/') &&
  APPS().whatsapp.el.classList.contains('active'));
check('cartão explica o limite com honestidade (não lê, não envia, Business API)',
  corpoWhats.includes('não leio suas conversas') &&
  corpoWhats.includes('WhatsApp Business API'));
say('manda WhatsApp dizendo que chego às 18h');
check('manda WhatsApp prepara o texto ditado com link wa.me',
  lastCard().innerHTML.includes('mensagem preparada') &&
  lastCard().innerHTML.includes('Chego às 18h') &&
  lastCard().innerHTML.includes('https://wa.me/?text=' + encodeURIComponent('Chego às 18h')));
check('preparar mensagem é nível confirmação e nada é enviado',
  log().some(e => e.nivel === 'confirmação' && /manda WhatsApp/.test(e.comando) &&
    /aguardando o usuário conferir/.test(e.resultado)) &&
  lastCard().innerHTML.includes('Nada foi enviado'));
check('classify: manda WhatsApp é confirmação, abrir é livre',
  vm.runInContext("classify('manda whatsapp dizendo que oi')", sandbox) === 'confirmação' &&
  vm.runInContext("classify('abre o whatsapp')", sandbox) === 'livre');
say('prepara mensagem no WhatsApp pro Marcelo dizendo que já saí');
check('prepara mensagem com destinatário falado (contato é escolha do Pedro)',
  lastCard().innerHTML.includes('Marcelo') &&
  lastCard().innerHTML.includes(encodeURIComponent('Já saí')) &&
  lastCard().innerHTML.includes('você escolhe o contato'));
lastCard().querySelector('#waNo').onclick();
check('descartar a mensagem registra no log e não envia',
  log().some(e => /descartada pelo usuário, nada enviado/.test(e.resultado)));
say('manda WhatsApp');
check('sem texto ditado, pede a mensagem em vez de inventar',
  log().some(e => /pediu o texto da mensagem/.test(e.resultado)));

console.log('\n[aplicativo Instagram]');
// Instagram de teste: abre, explica o limite, prepara legenda — nunca posta sozinho
say('quais aplicativos você tem');
check('Instagram entra no registro com manifesto e permissões',
  lastCard().innerHTML.includes('Instagram') &&
  lastCard().innerHTML.includes('confirmação: preparar legenda'));
say('abre o Instagram');
check('abre o Instagram por voz, em foco', emFoco() === 'instagram');
const corpoIg = APPS().instagram.el.querySelector('.app-body').innerHTML;
check('sem perfil configurado, cartão pede o @ em vez de ter perfil fixo no código',
  corpoIg.includes('https://www.instagram.com/') &&
  corpoIg.includes('meu Instagram é arroba') &&
  !corpoIg.includes('1_pdro'));
check('cartão explica o limite com honestidade (não lê DMs, não posta sozinho)',
  corpoIg.includes('não leio suas DMs') &&
  corpoIg.includes('não posto nada sozinho'));
vm.runInContext('busy=false', sandbox);
say('prepara legenda casa nova no Jardim Lusitano');
const legendaHtml = lastCard().querySelector('#igOut').innerHTML;
check('prepara legenda monta o texto ditado pronto pra copiar',
  lastCard().innerHTML.includes('legenda preparada') &&
  legendaHtml.includes('Casa nova no jardim lusitano') &&
  legendaHtml.includes('Copiar legenda'));
check('preparar legenda é nível confirmação e nada é postado',
  log().some(e => e.nivel === 'confirmação' && /preparar legenda/.test(e.comando) &&
    /aguardando o usuário copiar e postar/.test(e.resultado)) &&
  legendaHtml.includes('Nada foi postado'));
check('classify: prepara legenda é confirmação, abrir é livre',
  vm.runInContext("classify('prepara legenda casa nova')", sandbox) === 'confirmação' &&
  vm.runInContext("classify('abre o instagram')", sandbox) === 'livre');
vm.runInContext('busy=false', sandbox); // no aparelho, o fim da fala libera o busy
say('abre meu Instagram');
check('"abre meu Instagram" abre o app em foco', emFoco() === 'instagram');
vm.runInContext('busy=false', sandbox);
say('meu Instagram é arroba usuario.teste');
check('configurar o perfil por voz guarda o @ no aparelho e registra no log',
  vm.runInContext("store.get('perfilInstagram','')", sandbox) === 'usuario.teste' &&
  log().some(e => /perfil do Instagram guardado/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('abre o Instagram');
const corpoIg2 = APPS().instagram.el.querySelector('.app-body').innerHTML;
check('com perfil configurado, o botão abre direto no perfil guardado',
  corpoIg2.includes('https://www.instagram.com/usuario.teste/') &&
  corpoIg2.includes('Abrir meu perfil @usuario.teste'));
vm.runInContext('busy=false', sandbox);
say('prepara legenda');
check('sem texto ditado, pede a legenda em vez de inventar',
  log().some(e => /pediu o texto da legenda/.test(e.resultado)));

console.log('\n[loja de aplicativos — simulação]');
// Loja simulada: catálogo local, aprovar permissões, instalar, abrir, desinstalar
const registroIds = () => vm.runInContext('REGISTRO_APPS.map(a=>a.id)', sandbox);
check('classify: instalar/desinstalar é confirmação, abrir a loja é livre',
  vm.runInContext("classify('instala o aplicativo meditação')", sandbox) === 'confirmação' &&
  vm.runInContext("classify('desinstala o aplicativo meditação')", sandbox) === 'confirmação' &&
  vm.runInContext("classify('abre a loja')", sandbox) === 'livre');
vm.runInContext('busy=false', sandbox);
say('abre a loja');
check('abre a loja por voz, em foco', emFoco() === 'loja');
const corpoLoja = APPS().loja.el.querySelector('.app-body').innerHTML;
check('catálogo mostra apps com tamanho, avaliação e permissões',
  corpoLoja.includes('Loja de aplicativos do DOTAR') &&
  corpoLoja.includes('Meditação') && corpoLoja.includes('2,4 MB') &&
  corpoLoja.includes('★ 4,8') && corpoLoja.includes('permissões:'));
check('catálogo marca os já instalados e avisa que é simulação local',
  corpoLoja.includes('Já instalados no sistema') &&
  corpoLoja.includes('WhatsApp') && corpoLoja.includes('instalado') &&
  corpoLoja.includes('Simulação da loja') &&
  corpoLoja.includes('etapa com servidor'));
vm.runInContext('busy=false', sandbox);
say('abre o aplicativo meditação');
check('abrir app da loja sem instalar oferece a instalação',
  !registroIds().includes('meditacao') &&
  log().some(e => /ainda não instalado/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('instala o aplicativo meditação');
check('instalar mostra as permissões para aprovar antes',
  lastCard().innerHTML.includes('Instalar Meditação?') &&
  lastCard().innerHTML.includes('Permissões que o app pede') &&
  lastCard().innerHTML.includes('Aprovar e instalar'));
check('nada instalado antes de aprovar', !registroIds().includes('meditacao'));
lastCard().querySelector('#instNo').onclick();
check('recusar as permissões não instala e fica no log',
  !registroIds().includes('meditacao') &&
  log().some(e => /permissões recusadas/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('instala o aplicativo meditação');
const cardInst = lastCard();
cardInst.querySelector('#instOk').onclick();
check('aprovar instala: progresso até 100% e app no registro',
  cardInst.innerHTML.includes('Meditação instalado') &&
  cardInst.innerHTML.includes('100%') &&
  registroIds().includes('meditacao'));
check('instalação lembrada no aparelho e registrada no log',
  (stored('appsInstalados') || []).includes('meditacao') &&
  log().some(e => e.nivel === 'confirmação' && /instalado e registrado/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('abre o aplicativo meditação');
check('app instalado abre por voz, em foco, com tela funcional',
  emFoco() === 'meditacao' &&
  APPS().meditacao.el.querySelector('.app-body').innerHTML.includes('respirar'));
vm.runInContext('busy=false', sandbox);
say('desinstala o aplicativo meditação');
check('desinstalar pede confirmação antes',
  lastCard().innerHTML.includes('Desinstalar Meditação?') &&
  registroIds().includes('meditacao'));
lastCard().querySelector('#desNo').onclick();
check('cancelar a desinstalação mantém o app',
  registroIds().includes('meditacao') &&
  log().some(e => /cancelado pelo usuário/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('desinstala o aplicativo meditação');
lastCard().querySelector('#desOk').onclick();
check('confirmar desinstala: sai do registro, do aparelho e fecha',
  !registroIds().includes('meditacao') &&
  !(stored('appsInstalados') || []).includes('meditacao') &&
  !APPS().meditacao &&
  log().some(e => /desinstalado e removido/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('desinstala o aplicativo whatsapp');
check('app do sistema não desinstala',
  registroIds().includes('whatsapp') &&
  log().some(e => /aplicativo do sistema/.test(e.resultado)));

console.log('\n[escuta direta, sem palavra de ativação]');
// Decisão do Pedro (30/12/2026 à noite): a palavra de ativação não respondeu
// bem no teste real e foi suspensa por enquanto. Após o primeiro toque que
// libera o microfone, a escuta é direta: qualquer comando/conversa é
// respondido sem chamar "Dot"; "Dot"/"Dot AR" no começo é aceito e ignorado.
// "Dorme"/"para de ouvir" pausa; toque no núcleo retoma.
const estadoEscuta = () => vm.runInContext('escutaEstado', sandbox);
function falaFinal(texto) {
  const r = recognitions[recognitions.length - 1];
  const res = [{ transcript: texto }]; res.isFinal = true;
  r.onresult({ results: [res] });
}
check('chamada no começo é aceita e ignorada (Dot/Dot AR e transcrições prováveis)',
  vm.runInContext("tiraChamada('Dot').comando", sandbox) === '' &&
  vm.runInContext("tiraChamada('Dot, como tá meu dia').comando", sandbox) === 'como tá meu dia' &&
  vm.runInContext("tiraChamada('oi Dot resume meus e-mails').comando", sandbox) === 'resume meus e-mails' &&
  vm.runInContext("tiraChamada('Dot AR, como tá meu dia').comando", sandbox) === 'como tá meu dia' &&
  vm.runInContext("tiraChamada('Dótar resume meus e-mails').comando", sandbox) === 'resume meus e-mails' &&
  vm.runInContext("tiraChamada('dotá, como tá meu dia').comando", sandbox) === 'como tá meu dia' &&
  vm.runInContext("tiraChamada('Doutar resume meus e-mails').comando", sandbox) === 'resume meus e-mails');
check('sem chamar o nome, o comando passa inteiro (nome nunca é exigido)',
  vm.runInContext("tiraChamada('como tá meu dia').comando", sandbox) === 'como tá meu dia' &&
  vm.runInContext("tiraChamada('conversa qualquer').chamou", sandbox) === false &&
  vm.runInContext("tiraChamada('fala pro dot que eu chego já').comando", sandbox) === 'fala pro dot que eu chego já' &&
  vm.runInContext("tiraChamada('o doutor chegou').comando", sandbox) === 'o doutor chegou');
check('nome falado: completo Dot AR (dót-ár) e Dot (dót)',
  vm.runInContext("textoFalado('Chama o DOTAR, ou Dot AR, quando precisar.')", sandbox) ===
    'Chama o Dót Ár, ou Dót Ár, quando precisar.' &&
  vm.runInContext("textoFalado('É só falar com Dot.')", sandbox) === 'É só falar com Dót.');
byId.cv.click();
check('primeiro toque libera o microfone e entra em escuta direta',
  recognitions.length >= 1 && recognitions[recognitions.length - 1].started &&
  estadoEscuta() === 'ouvindo' &&
  byId.state.textContent === 'Ouvindo você');
check('tela limpa: sem cartão/linha explicativa da escuta na tela principal',
  !html.includes('id="voiceHint"') &&
  !html.includes('<h3>Escuta direta</h3>') &&
  !html.includes('>ESCUTA DIRETA<') &&
  !html.includes('Como funciona:</b> por enquanto, sem palavra de ativação') &&
  byId.voiceHint.textContent === '');
falaFinal('como tá meu dia');
check('comando sem chamar "Dot" executa direto',
  lastCard().innerHTML.includes('Seu dia') && estadoEscuta() === 'ouvindo');
falaFinal('Dot, resume meus e-mails');
check('"Dot, <comando>" continua funcionando (chamada ignorada)',
  lastCard().innerHTML.includes('Seus e-mails') && estadoEscuta() === 'ouvindo');
const poisNaoAntes = falas.filter(f => f === 'Pois não?').length;
falaFinal('Dot');
check('"Dot" sozinho ainda responde "Pois não?"',
  falas.filter(f => f === 'Pois não?').length === poisNaoAntes + 1 &&
  estadoEscuta() === 'ouvindo');
falaFinal('dorme');
check('"dorme" pausa a escuta de verdade',
  estadoEscuta() === 'pausada' &&
  vm.runInContext('voiceOn', sandbox) === false &&
  byId.state.textContent === 'Pausado' &&
  falas.some(f => f.includes('Pausei a escuta')) &&
  log().some(e => e.comando === 'dorme' && /escuta pausada/.test(e.resultado)),
  JSON.stringify({ estado: estadoEscuta(), label: byId.state.textContent, falas: falas.slice(-3) }));
const logAntes = log().length, cardsAntesPausa = cards.children.length;
vm.runInContext("ouviuFala('como tá meu dia')", sandbox);
check('pausado, fala não executa nem registra',
  log().length === logAntes && cards.children.length === cardsAntesPausa &&
  estadoEscuta() === 'pausada');
byId.cv.click();
check('toque no núcleo retoma a escuta direta',
  vm.runInContext('voiceOn', sandbox) === true &&
  estadoEscuta() === 'ouvindo' &&
  byId.state.textContent === 'Ouvindo você');
falaFinal('para de ouvir');
check('"para de ouvir" também pausa',
  estadoEscuta() === 'pausada' && byId.state.textContent === 'Pausado');
byId.cv.click(); // retoma
falaFinal('Dot AR, resume meus e-mails');
check('"Dot AR, <comando>" executa direto após retomar',
  lastCard().innerHTML.includes('Seus e-mails') && estadoEscuta() === 'ouvindo');
byId.cv.click();
check('toque no núcleo enquanto ouve pausa a escuta',
  vm.runInContext('voiceOn', sandbox) === false &&
  estadoEscuta() === 'pausada' &&
  byId.state.textContent === 'Pausado');

console.log('\n[lembretes que disparam]');
say('me lembra de ligar pro banco daqui a 30 minutos');
const lemBanco = (stored('lembretes') || []).find(x => x.texto.includes('ligar pro banco'));
check('lembrete "daqui a 30 minutos" guarda horário futuro',
  !!lemBanco && new Date(lemBanco.quando).getTime() > Date.now() + 25 * 60000 &&
  falas.some(f => f.includes('Te aviso')));
const quandoSexta = vm.runInContext("parseQuandoLembrete('pagar o boleto sexta às 10h')", sandbox);
check('"sexta às 10h" cai numa sexta às 10:00',
  quandoSexta.getDay() === 5 && quandoSexta.getHours() === 10 && quandoSexta.getTime() > Date.now());
const quandoNoite = vm.runInContext("parseQuandoLembrete('ligar pra cliente amanhã às 7 da noite')", sandbox);
check('"amanhã às 7 da noite" vira 19:00 de amanhã', quandoNoite.getHours() === 19);
say('me lembra de regar as plantas');
check('lembrete sem horário é guardado e o DOTAR avisa que falta o quando',
  (stored('lembretes') || []).some(x => x.texto.includes('regar as plantas') && !x.quando) &&
  falas.some(f => f.includes('Guardei sem horário')));
// Vencido dispara falando, com cartão Feito/Adiar
const comVencido = [...(stored('lembretes') || []),
  { texto: 'teste vencido', quando: new Date(Date.now() - 60000).toISOString(), feito: false, avisado: false, criado: null }];
storage.set('dotar-lembretes', JSON.stringify(comVencido));
vm.runInContext('verificaLembretes()', sandbox);
check('lembrete vencido dispara falando e marca avisado',
  falas.some(f => f === 'Lembrete: teste vencido.') &&
  (stored('lembretes') || []).find(x => x.texto === 'teste vencido').avisado === true &&
  lastCard().innerHTML.includes('Adiar 10 min'));
lastCard().querySelector('#lemAdia').onclick();
const adiado = (stored('lembretes') || []).find(x => x.texto === 'teste vencido');
check('adiar joga pra daqui a 10 minutos e rearma o aviso',
  new Date(adiado.quando).getTime() > Date.now() + 9 * 60000 && adiado.avisado === false);
// Vence de novo: "já fiz" por voz encerra
const vencido2 = (stored('lembretes') || []).map(x =>
  x.texto === 'teste vencido' ? { ...x, quando: new Date(Date.now() - 1000).toISOString() } : x);
storage.set('dotar-lembretes', JSON.stringify(vencido2));
vm.runInContext('verificaLembretes()', sandbox);
say('já fiz');
check('"já fiz" marca o lembrete avisado como feito',
  (stored('lembretes') || []).find(x => x.texto === 'teste vencido').feito === true);
say('cancela o lembrete de ligar pro banco');
check('cancelar remove o lembrete em aberto',
  !(stored('lembretes') || []).some(x => x.texto.includes('ligar pro banco')));
say('meus lembretes');
check('lista mostra lembretes com horário e o limite da página aberta',
  lastCard().innerHTML.includes('pagar o boleto') &&
  lastCard().innerHTML.includes('página aberta'));

console.log('\n[identidade visual]');
check('topo e título exibem "Dot AR" (não DOTAR)',
  html.includes('<div class="logo">Dot AR</div>') &&
  html.includes('<title>Dot AR — Casca Fase 1</title>') &&
  !html.includes('<div class="logo">D O T A R</div>'));

console.log('\n[ajuda]');
say('ajuda');
check('"ajuda" mostra os comandos agrupados (dia, e-mail, lembretes, apps, segurança)',
  lastCard().innerHTML.includes('O que eu sei fazer') &&
  lastCard().innerHTML.includes('Como tá meu dia?') &&
  lastCard().innerHTML.includes('Resume meus e-mails') &&
  lastCard().innerHTML.includes('Meus lembretes') &&
  lastCard().innerHTML.includes('Quais aplicativos você tem?') &&
  lastCard().innerHTML.includes('Escuta direta') &&
  lastCard().innerHTML.includes('A escuta para ao fechar a página') &&
  lastCard().innerHTML.includes('confirmação reforçada'));
check('ajuda entra no log como nível livre',
  (stored('log') || []).some(e => e.comando === 'ajuda' && e.nivel === 'livre' && e.resultado === 'ajuda exibida'));
say('o que você sabe fazer');
check('"o que você sabe fazer" também abre a ajuda',
  lastCard().innerHTML.includes('O que eu sei fazer'));


console.log('\n[resposta garantida e latência — bug relatado pelo Pedro]');
// Pedro chamava "Dot", via o comando na tela e nada acontecia; e a resposta
// demorava. Causas: pausa artificial de 1,4s, comando descartado se ocupado,
// ativação só no resultado final e escuta que morria se a fala travasse.
check('sem pausa artificial: pensar leva no máximo 200ms',
  vm.runInContext('TEMPO_PENSAR_MS', sandbox) <= 200 &&
  !html.includes('setTimeout(fn,1400)'));
vm.runInContext('busy=true', sandbox); // ocupado falando/pensando
const cardsAntes = cards.children.length;
say('como tá meu dia');
check('comando enquanto ocupado entra na fila, não é descartado',
  cards.children.length === cardsAntes &&
  vm.runInContext('filaComandos.length', sandbox) === 1);
vm.runInContext('liberaEProximo()', sandbox);
check('ao liberar, o comando da fila executa e responde',
  lastCard().innerHTML.includes('Seu dia') &&
  vm.runInContext('filaComandos.length', sandbox) === 0);
// Fala que trava (onend nunca vem) não pode travar a casca nem matar a escuta
const speakOriginal = sandbox.speechSynthesis.speak;
sandbox.speechSynthesis.speak = u => { falas.push(u.text); }; // nunca chama onend
vm.runInContext("busy=true; respond('Resposta de teste.')", sandbox);
check('síntese travada libera pelo watchdog (busy não fica preso)',
  vm.runInContext('busy', sandbox) === false);
sandbox.speechSynthesis.speak = speakOriginal;
// Escuta direta: reação no parcial, alternativas e "Dot" sozinho sem final eterno
byId.cv.click(); // religa a escuta (estava pausada)
check('escuta religada direta, sem esperar chamada', estadoEscuta() === 'ouvindo');
function falaParcial(texto) {
  const r = recognitions[recognitions.length - 1];
  const res = [{ transcript: texto }]; res.isFinal = false;
  r.onresult({ results: [res] });
}
const poisAntes2 = falas.filter(f => f === 'Pois não?').length;
falaParcial('Dot');
check('"Dot" sozinho no parcial reage na hora e responde "Pois não?"',
  falas.filter(f => f === 'Pois não?').length === poisAntes2 + 1 &&
  estadoEscuta() === 'ouvindo');
const rAlt = recognitions[recognitions.length - 1];
const resAlt = [{ transcript: 'Dot' },
                { transcript: 'Dot, resume meus e-mails' }];
resAlt.isFinal = true;
rAlt.onresult({ results: [resAlt] });
check('se a 1ª alternativa é só a chamada, usa a alternativa com o comando',
  lastCard().innerHTML.includes('Seus e-mails') && estadoEscuta() === 'ouvindo');
check('variações dóti/doti no começo também são ignoradas',
  vm.runInContext("tiraChamada('Dóti, como tá meu dia').comando", sandbox) === 'como tá meu dia' &&
  vm.runInContext("tiraChamada('doti').comando", sandbox) === '');
// Erro inesperado no processamento vira resposta falada, nunca silêncio
vm.runInContext("intent=function(){throw new Error('boom')}", sandbox);
const falasAntes = falas.length;
vm.runInContext("ouviuFala('faz alguma coisa')", sandbox);
check('erro ao processar gera fallback falado',
  falas.length > falasAntes && falas[falas.length - 1].includes('travei'));
vm.runInContext('intent=_intentFinal', sandbox);
byId.cv.click(); // pausa de novo


console.log('\n[menu de configurações]');
// Pedido do Pedro (30/12/2026 à noite): menu com todas as configurações,
// visual do Dot, legendas desligadas por padrão (acessibilidade liga).
const cfg=()=>vm.runInContext('CFG',sandbox);
check('legendas desligadas por padrão e botão ⚙️ na tela',
  cfg().legendas===false &&
  html.includes('id="btnConfig"') &&
  html.includes("intent('abre as configurações')"));
check('atalhos clicáveis fora da tela principal por padrão (pedido do Pedro)',
  cfg().mostrarAtalhos===false &&
  html.includes('id="atalhos" style="display:none"'));
vm.runInContext('busy=false',sandbox);
say('ajuda');
check('sem legendas, o que ele fala não aparece escrito na tela',
  !byId.greet.textContent.includes('Posso cuidar do seu dia'));
vm.runInContext('busy=false',sandbox);
say('abre as configurações');
check('"abre as configurações" abre o menu em foco', emFoco()==='configuracoes');
const corpoCfg=APPS().configuracoes.el.querySelector('.app-body').innerHTML;
check('menu tem visual, acessibilidade, voz/escuta, dados e sobre',
  corpoCfg.includes('Visual do Dot') &&
  corpoCfg.includes('Cor das partículas') &&
  corpoCfg.includes('Cor personalizada') &&
  corpoCfg.includes('Quantidade de partículas') &&
  corpoCfg.includes('Tema') &&
  corpoCfg.includes('Legendas do que eu falo') &&
  corpoCfg.includes('Mostrar cartões') &&
  corpoCfg.includes('Mostrar atalhos clicáveis na tela principal') &&
  corpoCfg.includes('Tamanho do texto') &&
  corpoCfg.includes('Velocidade da fala') &&
  corpoCfg.includes('Bip ao reconhecer') &&
  corpoCfg.includes('Tempo de espera da escuta') &&
  corpoCfg.includes('Respostas') &&
  corpoCfg.includes('Ver log') &&
  corpoCfg.includes('Sobre o Dot AR') &&
  corpoCfg.includes('Restaurar'));
check('configurações entram no registro de aplicativos',
  registroIds().includes('configuracoes'));
vm.runInContext('busy=false',sandbox);
say('muda a cor do Dot pra roxo');
check('"muda a cor do Dot pra roxo" aplica e persiste',
  cfg().corNome==='roxo' && stored('config').corNome==='roxo' &&
  vm.runInContext('corAtualDot().hue',sandbox)===270);
vm.runInContext("setConfig('corPersonalizada','#00ff88');setConfig('corNome','personalizada')",sandbox);
check('cor personalizada vira hue/saturação das partículas',
  cfg().corNome==='personalizada' &&
  vm.runInContext('corAtualDot().hue',sandbox)>130 &&
  vm.runInContext('corAtualDot().hue',sandbox)<160);
vm.runInContext("setConfig('quantidade',900);setConfig('tamanho',1.5);setConfig('brilho',9);setConfig('velocidade',0.6)",sandbox);
check('quantidade/tamanho/brilho/velocidade aplicam (com limites)',
  vm.runInContext('P.length',sandbox)===900 &&
  cfg().tamanho===1.5 && cfg().brilho===1.6 && cfg().velocidade===0.6);
vm.runInContext('busy=false',sandbox);
say('tema claro');
check('"tema claro" aplica e persiste, com CSS do tema no arquivo',
  cfg().tema==='claro' && stored('config').tema==='claro' &&
  html.includes('body.claro'));
vm.runInContext('busy=false',sandbox);
say('liga as legendas');
check('"liga as legendas" liga, persiste e volta a mostrar a fala',
  cfg().legendas===true && stored('config').legendas===true &&
  falas.some(f=>f.includes('Legendas ligadas')));
vm.runInContext('busy=false',sandbox);
say('desliga as legendas');
check('"desliga as legendas" desliga de novo',
  cfg().legendas===false && stored('config').legendas===false);
vm.runInContext('busy=false',sandbox);
say('mostra os atalhos');
check('"mostra os atalhos" liga e persiste',
  cfg().mostrarAtalhos===true && stored('config').mostrarAtalhos===true);
vm.runInContext('busy=false',sandbox);
say('tira os atalhos da tela');
check('"tira os atalhos da tela" desliga de novo',
  cfg().mostrarAtalhos===false && stored('config').mostrarAtalhos===false);
// bip ao reconhecer fala: ligado apita, desligado não
vm.runInContext("escutaEstado='ouvindo';voiceOn=true;busy=false",sandbox);
const bipsAntes=vm.runInContext('contagemBips',sandbox);
vm.runInContext("ouviuFala('que horas são')",sandbox);
check('bip ligado: apita ao reconhecer a fala',
  vm.runInContext('contagemBips',sandbox)===bipsAntes+1);
vm.runInContext('busy=false',sandbox);
say('desliga o bip');
vm.runInContext("escutaEstado='ouvindo';busy=false",sandbox);
vm.runInContext("ouviuFala('que horas são')",sandbox);
check('bip desligado por voz: não apita',
  cfg().bip===false &&
  vm.runInContext('contagemBips',sandbox)===bipsAntes+1);
vm.runInContext('busy=false',sandbox);
say('liga o bip');
check('"liga o bip" religa', cfg().bip===true);
// velocidade da fala e tempo de espera persistem com limites
vm.runInContext("setConfig('velocidadeVoz',9);setConfig('tempoEspera',60)",sandbox);
check('velocidade da fala tem limite e espera da escuta persiste',
  cfg().velocidadeVoz===1.4 && stored('config').tempoEspera===60);
// respostas curtas: fala só a primeira frase
vm.runInContext('busy=false',sandbox);
say('respostas curtas');
const falasAntesCurtas=falas.length;
vm.runInContext("busy=false;respond('Primeira frase aqui. Segunda frase detalhada.')",sandbox);
check('respostas curtas falam só a primeira frase',
  cfg().respostas==='curtas' &&
  falas.slice(falasAntesCurtas).includes('Primeira frase aqui.') &&
  !falas.slice(falasAntesCurtas).some(f=>f.includes('Segunda frase')));
vm.runInContext('busy=false',sandbox);
say('respostas completas');
check('"respostas completas" volta ao normal', cfg().respostas==='completas');
// mostrar cartões ou só falar (confirmação sempre aparece)
vm.runInContext('busy=false',sandbox);
say('esconde os cartões');
const cardsAntesCfg=cards.children.length;
vm.runInContext("card('<h3>Informativo</h3>')",sandbox);
check('cartões escondidos: cartão informativo não entra',
  cfg().mostrarCartoes===false && cards.children.length===cardsAntesCfg);
vm.runInContext("card('<h3>Confirmar</h3><button class=\"chip\">Ok</button>')",sandbox);
check('cartões escondidos: cartão de confirmação SEMPRE aparece',
  cards.children.length===cardsAntesCfg+1);
vm.runInContext('busy=false',sandbox);
say('mostra os cartões');
check('"mostra os cartões" volta a mostrar', cfg().mostrarCartoes===true);
// tamanho do texto por voz
const textoAntes=cfg().tamanhoTexto;
vm.runInContext('busy=false',sandbox);
say('aumenta o texto');
check('"aumenta o texto" amplia e persiste',
  cfg().tamanhoTexto>textoAntes && stored('config').tamanhoTexto===cfg().tamanhoTexto);
// limpar dados: dois toques (confirmar), nunca um toque só
say('anota nota pra limpar');
const btnLimpar={dataset:{},textContent:'Limpar'};
vm.runInContext('botaoLimpar',sandbox)(btnLimpar,'notas');
check('limpar pede confirmação no primeiro toque (não apaga ainda)',
  btnLimpar.textContent==='Confirmar limpeza?' &&
  (stored('notas')||[]).some(x=>x.includes('nota pra limpar')));
vm.runInContext('botaoLimpar',sandbox)(btnLimpar,'notas');
check('segundo toque limpa as notas',
  (stored('notas')||[]).length===0);
check('limpeza fica registrada no log',
  log().some(e=>/limpar notas/.test(e.comando)));
const btnLog={dataset:{},textContent:'Limpar'};
vm.runInContext('botaoLimpar',sandbox)(btnLog,'log');
vm.runInContext('botaoLimpar',sandbox)(btnLog,'log');
check('limpar o log remove os registros mas deixa a limpeza registrada e encadeada',
  (stored('log')||[]).length===1
  && /limpar log/.test(stored('log')[0].comando)
  && /registro\(s\) removidos/.test(stored('log')[0].resultado)
  && vm.runInContext('verificaCadeiaLog().ok', sandbox)===true);
// restaurar padrões: dois toques, volta tudo ao padrão (legendas desligadas)
const btnRestaurar={dataset:{},textContent:'Restaurar'};
vm.runInContext('restaurarPadroes',sandbox)(btnRestaurar);
check('restaurar pede confirmação antes',
  btnRestaurar.textContent==='Confirmar restaurar?' && cfg().corNome==='personalizada');
vm.runInContext('restaurarPadroes',sandbox)(btnRestaurar);
check('restaurar volta ao padrão: azul, escuro, legendas desligadas, 2200 partículas',
  cfg().corNome==='azul' && cfg().tema==='escuro' && cfg().legendas===false &&
  cfg().quantidade===2200 && vm.runInContext('P.length',sandbox)===2200 &&
  stored('config').corNome==='azul');
vm.runInContext('busy=false',sandbox);
say('muda a cor do Dot pra azul');
check('"muda a cor do Dot pra azul" (comando do pedido) funciona',
  cfg().corNome==='azul' && falas.some(f=>f.includes('agora está azul')));
vm.runInContext('busy=false',sandbox);
say('muda a cor do Dot pra lilás');
check('cor que não existe responde com as opções, sem quebrar',
  cfg().corNome==='azul' && falas.some(f=>f.includes('Não tenho essa cor')));

console.log('\n[avisos proativos]');
// Dot avisa sozinho: compromisso chegando (30 min antes por padrão),
// resumo de início de uso, configurável no menu, sem falar por cima.
check('avisos ligados por padrão, antecedência de 30 min, resumo ao abrir',
  cfg().avisos===true && cfg().avisoAntecedencia===30 && cfg().resumoInicio===true);
vm.runInContext('busy=false',sandbox);
say('abre as configurações');
const corpoAvisos=APPS().configuracoes.el.querySelector('.app-body').innerHTML;
check('menu tem seção de avisos proativos com antecedência e resumo',
  corpoAvisos.includes('Avisos proativos') &&
  corpoAvisos.includes('Avisar com antecedência de') &&
  corpoAvisos.includes('Resumo ao abrir'));
// resumo de início de uso: compromissos de hoje + lembretes em aberto
vm.runInContext("store.set('eventos',[]);store.set('lembretes',[" +
  "{texto:'pagar boleto',quando:null,feito:false,avisado:false}," +
  "{texto:'ligar pro banco',quando:null,feito:false,avisado:false}," +
  "{texto:'já feito',quando:null,feito:true,avisado:true}]);busy=false",sandbox);
const falasAntesResumo=falas.length;
vm.runInContext('resumoInicioUso(new Date(2026,11,30,8,0))',sandbox);
check('resumo de início fala compromissos de hoje e lembretes em aberto',
  falas.slice(falasAntesResumo).some(f=>f.includes('3 compromisso(s) hoje e 2 lembrete(s)')) &&
  lastCard().innerHTML.includes('Resumo do dia') &&
  log().some(e=>e.comando==='resumo de início de uso'));
// compromisso chegando dentro da antecedência (dados no formato real dd/mm)
vm.runInContext("DADOS.agenda=[{hora:'14:00',titulo:'Reunião teste aviso',detalhe:'30/12'}];" +
  "store.set('avisosFeitos',{});busy=false",sandbox);
const novos1=vm.runInContext('verificaAvisos(new Date(2026,11,30,13,45))',sandbox);
check('compromisso em 15 min avisa sozinho, falando e no cartão, com log',
  novos1===1 &&
  falas.some(f=>f.includes('daqui a 15 minutos você tem Reunião teste aviso')) &&
  lastCard().innerHTML.includes('compromisso chegando') &&
  log().some(e=>e.comando==='aviso de compromisso: Reunião teste aviso'));
check('mesmo compromisso não avisa duas vezes',
  vm.runInContext('verificaAvisos(new Date(2026,11,30,13,50))',sandbox)===0);
// fora da janela não avisa; antecedência maior por voz passa a avisar
vm.runInContext("DADOS.agenda=[{hora:'15:00',titulo:'Visita teste aviso',detalhe:'30/12'}];busy=false",sandbox);
check('compromisso fora da antecedência (55 min > 30) não avisa ainda',
  vm.runInContext('verificaAvisos(new Date(2026,11,30,14,5))',sandbox)===0);
vm.runInContext('busy=false',sandbox);
say('me avisa 60 minutos antes');
check('"me avisa 60 minutos antes" ajusta a antecedência e persiste',
  cfg().avisoAntecedencia===60 && stored('config').avisoAntecedencia===60);
vm.runInContext('busy=false',sandbox);
check('com antecedência de 60, o mesmo compromisso passa a avisar',
  vm.runInContext('verificaAvisos(new Date(2026,11,30,14,5))',sandbox)===1 &&
  falas.some(f=>f.includes('Visita teste aviso')));
// não fala por cima de conversa em andamento: enfileira e sai ao liberar
vm.runInContext("DADOS.agenda=[{hora:'16:00',titulo:'Ligação teste fila',detalhe:'30/12'}];busy=true",sandbox);
const falasAntesFila=falas.length;
vm.runInContext('verificaAvisos(new Date(2026,11,30,15,30))',sandbox);
check('ocupado conversando: aviso enfileira sem falar por cima',
  vm.runInContext('filaAvisos.length',sandbox)===1 &&
  !falas.slice(falasAntesFila).some(f=>f.includes('Ligação teste fila')));
vm.runInContext('busy=false;processaAvisos()',sandbox);
check('ao liberar, o aviso da fila é falado',
  vm.runInContext('filaAvisos.length',sandbox)===0 &&
  falas.some(f=>f.includes('Ligação teste fila')));
// desligado não avisa nem resume; religar volta
vm.runInContext('busy=false',sandbox);
say('desliga os avisos');
vm.runInContext("DADOS.agenda=[{hora:'17:00',titulo:'Não deve avisar',detalhe:'30/12'}];busy=false",sandbox);
check('avisos desligados: não avisa compromisso nem faz resumo',
  cfg().avisos===false && stored('config').avisos===false &&
  vm.runInContext('verificaAvisos(new Date(2026,11,30,16,45))',sandbox)===0 &&
  vm.runInContext('resumoInicioUso(new Date(2026,11,30,8,0))',sandbox)===false);
vm.runInContext('busy=false',sandbox);
say('liga os avisos');
check('"liga os avisos" religa', cfg().avisos===true);
// data real dd/mm na virada do ano e evento de dia todo sem hora de aviso
check('data dd/mm de janeiro vista em dezembro cai no ano seguinte',
  vm.runInContext("dataHoraCompromisso({hora:'10:00',titulo:'x',detalhe:'11/01'},new Date(2026,11,30)).getFullYear()",sandbox)===2027);
check('evento de dia todo não gera aviso de antecedência (sem hora)',
  vm.runInContext("dataHoraCompromisso({hora:'dia todo',titulo:'x',detalhe:'30/12'},new Date(2026,11,30))",sandbox)===null);

console.log('\n[notificações redesenhadas]');
// Correção do Pedro: redesenho SÓ das notificações — cartão flutuante com
// ícone de partículas e ações Ouvir/Adiar/Feito; o resto permanece.
check('CSS da notificação flutuante existe (vidro fosco, ícone, ações, tema claro)',
  html.includes('.notif{position:fixed') &&
  html.includes('.notif-icone') &&
  html.includes('.notif-acoes') &&
  html.includes('body.claro .notif') &&
  html.includes('--notif-accent'));
vm.runInContext("busy=false;store.set('lembretes',[{texto:'notificação teste',quando:new Date(Date.now()-60000).toISOString(),feito:false,avisado:false,criado:null}])",sandbox);
vm.runInContext('verificaLembretes()',sandbox);
const notifLem=lastCard();
check('lembrete vencido vira notificação flutuante com ícone de partículas',
  notifLem.className==='notif' &&
  notifLem.innerHTML.includes('notif-icone') &&
  notifLem.innerHTML.includes('Dot AR') &&
  notifLem.innerHTML.includes('notificação teste'));
check('notificação do lembrete tem Ouvir, Adiar 10 min e Feito',
  notifLem.innerHTML.includes('id="lemOuvir"') && notifLem.innerHTML.includes('>Ouvir<') &&
  notifLem.innerHTML.includes('id="lemAdia"') && notifLem.innerHTML.includes('Adiar 10 min') &&
  notifLem.innerHTML.includes('id="lemOk"') && notifLem.innerHTML.includes('>Feito<'));
const falasAntesOuvir=falas.length;
notifLem.querySelector('#lemOuvir').onclick();
check('"Ouvir" repete o lembrete falando, sem fechar a notificação',
  falas.slice(falasAntesOuvir).some(f=>f==='Lembrete: notificação teste.'));
vm.runInContext('busy=false',sandbox);
notifLem.querySelector('#lemOk').onclick();
check('"Feito" da notificação encerra o lembrete',
  (stored('lembretes')||[]).find(x=>x.texto==='notificação teste').feito===true &&
  log().some(e=>e.comando==='lembrete: notificação teste'&&/feito/.test(e.resultado)));
vm.runInContext("DADOS.agenda=[{hora:'19:00',titulo:'Compromisso notificação',detalhe:'30/12'}];store.set('avisosFeitos',{});busy=false",sandbox);
vm.runInContext('verificaAvisos(new Date(2026,11,30,18,30))',sandbox);
const notifComp=lastCard();
check('compromisso chegando vira notificação com Ouvir/Adiar/Feito',
  notifComp.className==='notif' &&
  notifComp.innerHTML.includes('compromisso chegando') &&
  notifComp.innerHTML.includes('Compromisso em 30 minutos') &&
  notifComp.innerHTML.includes('id="avOuvir"') &&
  notifComp.innerHTML.includes('id="avAdia"') &&
  notifComp.innerHTML.includes('id="avOk"'));
vm.runInContext('busy=false',sandbox);
notifComp.querySelector('#avOk').onclick();
check('"Feito" do aviso de compromisso registra no log',
  log().some(e=>e.comando==='aviso de compromisso: Compromisso notificação'&&/feito/.test(e.resultado)));


console.log('\n[janelas de aplicativo]');
// Cada app aberto tem janela própria: cabeçalho com ícone/nome, em espera
// e fechar; um em foco por vez; estado preservado ao trocar e voltar.
vm.runInContext('busy=false', sandbox);
say('abre o aplicativo calculadora');
const janCalc = APPS().calc.el;
check('janela da calculadora tem cabeçalho com ícone, nome, em espera e fechar',
  janCalc.classList.contains('janela') &&
  janCalc.classList.contains('active') &&
  janCalc.innerHTML.includes('janela-topo') &&
  janCalc.innerHTML.includes('🧮') &&
  janCalc.innerHTML.includes('<b>Calculadora</b>') &&
  janCalc.innerHTML.includes("waitApp('calc')") &&
  janCalc.innerHTML.includes("closeApp('calc')") &&
  janCalc.innerHTML.includes('app-body'));
check('janela mora no palco #janelas, fora dos cartões de conversa',
  byId.janelas.children.includes(janCalc) && !cards.children.includes(janCalc));
check('app em foco deixa o Dot bem pequenino em cima (body.com-app)',
  sandbox.document.body.classList.contains('com-app'));
check('abrir app não mostra cartão explicativo da escuta',
  !cards.children.some(c => /ESCUTA DIRETA|Como funciona:|Pra pausar:|Limite honesto:/.test(c.innerHTML)) &&
  byId.voiceHint.textContent === '');
// estado preservado: digita na calculadora, troca de app e volta
const dispCalc = janCalc.querySelector('.app-body').querySelector('#calcDisplay');
dispCalc.textContent = '12+8';
vm.runInContext('busy=false', sandbox);
say('abre o WhatsApp');
check('trocar de app põe o anterior em espera, sem fechar nem perder a janela',
  emFoco() === 'whatsapp' &&
  !!APPS().calc && !APPS().calc.el.classList.contains('active') &&
  APPS().whatsapp.el.innerHTML.includes('💬') &&
  APPS().whatsapp.el.innerHTML.includes('<b>WhatsApp</b>'));
check('bandeja de espera mostra ícone e nome pra voltar com um toque',
  byId.waiting.innerHTML.includes('Em espera') &&
  byId.waiting.innerHTML.includes("focusApp('calc')") &&
  byId.waiting.innerHTML.includes('🧮') &&
  byId.waiting.innerHTML.includes('Calculadora'));
vm.runInContext("focusApp('calc')", sandbox);
check('voltar pra janela retoma o estado de onde parou',
  emFoco() === 'calc' &&
  APPS().calc.el.classList.contains('active') &&
  dispCalc.textContent === '12+8');
vm.runInContext("waitApp('calc')", sandbox);
check('deixar em espera devolve o palco ao núcleo, app continua aberto',
  emFoco() === null && !!APPS().calc &&
  !APPS().calc.el.classList.contains('active') &&
  !sandbox.document.body.classList.contains('com-app') &&
  byId.waiting.innerHTML.includes("focusApp('calc')"));
vm.runInContext("closeApp('calc')", sandbox);
check('fechar remove a janela e o app, sem sobrar na bandeja',
  !APPS().calc && janCalc.removed === true &&
  !byId.waiting.innerHTML.includes("focusApp('calc')"));
// app instalado da loja também ganha janela com o ícone do manifesto
vm.runInContext('busy=false', sandbox);
say('instala o aplicativo receitas');
lastCard().querySelector('#instOk').onclick();
vm.runInContext('busy=false', sandbox);
say('abre o aplicativo receitas');
check('app instalado da loja abre na janela dele, com ícone e nome',
  emFoco() === 'receitas' &&
  APPS().receitas.el.classList.contains('janela') &&
  APPS().receitas.el.classList.contains('active') &&
  APPS().receitas.el.innerHTML.includes('🍳') &&
  APPS().receitas.el.innerHTML.includes('<b>Receitas</b>') &&
  APPS().receitas.el.querySelector('.app-body').innerHTML.includes('Receita do dia'));
check('visual das janelas no CSS: palco, transição, núcleo encolhe, tema claro',
  html.includes('#janelas') && html.includes('.janela-topo') &&
  html.includes('@keyframes janelaIn') && html.includes('@keyframes janelaOut') &&
  html.includes('body.com-app canvas') && html.includes('body.claro .janela'));
check('Dot pequenino em cima: 88px no celular, 112px no PC, transição suave',
  html.includes('body.com-app canvas{width:min(88px,24vw);height:min(88px,24vw);margin-top:2px') &&
  html.includes('body.com-app canvas{width:112px;height:112px;margin-top:6px;align-self:start}') &&
  html.includes('canvas{width:min(340px,88vw);height:min(340px,88vw)'));
check('fluidez: Dot encolhe por FLIP transform, sem animar layout',
  html.includes('canvas{transition:transform .56s cubic-bezier(.22,1,.36,1)') &&
  html.includes('getBoundingClientRect') &&
  !/transition:[^}]*\b(width|height|margin|padding|font-size)\b/.test(html));
vm.runInContext("closeApp('receitas');closeApp('whatsapp')", sandbox);
check('fechar todos os apps devolve o Dot ao tamanho cheio',
  emFoco() === null && !sandbox.document.body.classList.contains('com-app'));

// tela de transição entre janelas: partículas conduzem abrir/trocar/
// espera/fechar/voltar, sem bloquear o toque e respeitando quem pede
// menos movimento no aparelho
const ultimaTransicao = () => vm.runInContext('ultimaTransicaoJanela', sandbox);
vm.runInContext('busy=false', sandbox);
say('abre o aplicativo calculadora');
check('transição de abrir: partículas revelam a janela, Dot pequenino em cima',
  ultimaTransicao() === 'abrir' && emFoco() === 'calc' &&
  sandbox.document.body.classList.contains('com-app'));
vm.runInContext('busy=false', sandbox);
say('abre o WhatsApp');
check('transição de trocar: onda de partículas entre as janelas',
  ultimaTransicao() === 'trocar' && emFoco() === 'whatsapp' &&
  APPS().calc && !APPS().calc.el.classList.contains('active'));
vm.runInContext("waitApp('whatsapp')", sandbox);
check('transição de espera: janela se dissolve e o núcleo volta ao centro',
  ultimaTransicao() === 'espera' && emFoco() === null &&
  !sandbox.document.body.classList.contains('com-app'));
vm.runInContext("focusApp('whatsapp')", sandbox);
check('voltar da espera usa a transição de abrir, estado preservado',
  ultimaTransicao() === 'abrir' && emFoco() === 'whatsapp');
vm.runInContext("closeApp('whatsapp')", sandbox);
check('transição de fechar: dissolve nas partículas e devolve o palco',
  ultimaTransicao() === 'fechar' && emFoco() === null && !APPS().whatsapp);
vm.runInContext("closeApp('calc')", sandbox);
check('visual da transição: camada sem toque, onda e reduced-motion',
  html.includes('id="transicao"') && html.includes('pointer-events:none') &&
  html.includes('@keyframes janelaTroca') &&
  html.includes("matchMedia('(prefers-reduced-motion: reduce)')") &&
  html.includes('#transicao{display:none}') &&
  vm.runInContext('movimentoReduzido()', sandbox) === false);
check('fluidez: janela anima só transform/opacity, sem filter blur',
  !/@keyframes janela(In|Troca|Out)[^}]*filter/.test(html) &&
  html.includes('will-change:transform,opacity') &&
  html.includes('translate3d(0,30px,0)'));
check('fluidez: camada de partículas leve (72, 1x, sem véu de tela cheia)',
  html.includes('for(let i=0;i<72;i++)') &&
  html.includes('if(el.width!==W||el.height!==H)') &&
  !html.includes('ctxT.fillRect'));
check('fluidez: núcleo agrupa partículas em faixas, sem milhares de paths',
  html.includes('const FAIXAS=18') && html.includes('_gradCache'));
check('fluidez: transição anterior cancela limpo em troca rápida',
  html.includes('function cancelaTransicaoJanela()') &&
  html.includes('cancelAnimationFrame(a.raf)') &&
  html.includes('el._animToken'));
// trocas rápidas em sequência: abrir, trocar, voltar, esperar, voltar
vm.runInContext('busy=false', sandbox);
say('abre o aplicativo calculadora');
vm.runInContext('busy=false', sandbox);
say('abre o WhatsApp');
vm.runInContext("focusApp('calc');focusApp('whatsapp');focusApp('calc');waitApp('calc');focusApp('calc')", sandbox);
check('trocas rápidas em sequência não empilham nem perdem o foco',
  emFoco() === 'calc' && APPS().calc.el.classList.contains('active') &&
  !!APPS().whatsapp && !APPS().whatsapp.el.classList.contains('active') &&
  sandbox.document.body.classList.contains('com-app'));
vm.runInContext("closeApp('calc');closeApp('whatsapp')", sandbox);


// Agenda inteligente: conflito, sugestão de horário livre e espaços livres
console.log('\n[agenda inteligente]');
const _amanha = new Date(); _amanha.setDate(_amanha.getDate() + 1);
const _dmAmanha = String(_amanha.getDate()).padStart(2,'0') + '/' + String(_amanha.getMonth()+1).padStart(2,'0');
vm.runInContext("store.set('eventos',[]);busy=false;DADOS.agenda=[{hora:'14:00',titulo:'Reunião existente',detalhe:'" + _dmAmanha + "'}]", sandbox);
say('agenda reunião com a Ana amanhã às 14h');
check('conflito: agendar em cima de compromisso avisa e nomeia o outro',
  lastCard().innerHTML.includes('Conflito') && lastCard().innerHTML.includes('Reunião existente'));
check('conflito: sugere o próximo horário livre (15:00) sem gravar nada',
  lastCard().innerHTML.includes('Próximo horário livre') &&
  lastCard().innerHTML.includes('Usar 15:00') &&
  !(stored('eventos') || []).length);
check('conflito: detecção registrada no log auditável',
  log().some(e => /conflito detectado com Reunião existente/.test(e.resultado)));
lastCard().querySelector('#evLivre').onclick();
check('conflito: aceitar a sugestão volta pra confirmação já sem conflito',
  lastCard().innerHTML.includes('Confirmar agendamento') &&
  lastCard().innerHTML.includes('15:00') &&
  !lastCard().innerHTML.includes('Conflito'));
lastCard().querySelector('#evOk').onclick();
check('conflito: evento gravado no horário livre, com duração e data',
  (stored('eventos') || []).some(e => e.hora === '15:00' && e.duracaoMin === 60 &&
    new Date(e.quando).toDateString() === _amanha.toDateString()));
vm.runInContext('busy=false', sandbox);
say('agenda ligação com o banco amanhã às 16h por 30 minutos');
check('duração falada: "por 30 minutos" entra no cartão, sem conflito às 16h',
  lastCard().innerHTML.includes('30 min') && !lastCard().innerHTML.includes('Conflito'));
lastCard().querySelector('#evNo').onclick();
check('duração falada: cancelar não grava o evento',
  !(stored('eventos') || []).some(e => /banco/i.test(e.titulo)));
vm.runInContext('busy=false', sandbox);
say('agenda visita amanhã às 14h30');
check('conflito parcial: 14h30 bate com a reunião das 14h e sugere 16:00 (15h ocupada)',
  lastCard().innerHTML.includes('Conflito') && lastCard().innerHTML.includes('Usar 16:00'));
lastCard().querySelector('#evNo').onclick();
vm.runInContext('busy=false', sandbox);
say('tenho horário livre amanhã?');
check('horários livres: lista os espaços de amanhã (08:00 e 16:00)',
  lastCard().innerHTML.includes('Horários livres') &&
  lastCard().innerHTML.includes('08:00') &&
  lastCard().innerHTML.includes('16:00'));
vm.runInContext('busy=false', sandbox);
say('agenda ligação hoje às 0h');
check('horário passado: avisa que já passou e oferece o próximo livre',
  lastCard().innerHTML.includes('já passou') &&
  lastCard().innerHTML.includes('Próximo horário livre'));
lastCard().querySelector('#evNo').onclick();


console.log('\n[desfazer / refazer]');
vm.runInContext('busy=false', sandbox);
say('anota nota do teste de desfazer');
check('desfazer: nota gravada antes de desfazer',
  (stored('notas') || []).includes('nota do teste de desfazer'));
vm.runInContext('busy=false', sandbox);
say('desfaz');
check('desfazer: nota removida e cartão nomeia a ação',
  !(stored('notas') || []).includes('nota do teste de desfazer') &&
  lastCard().innerHTML.includes('Desfeito') &&
  lastCard().innerHTML.includes('nota do teste de desfazer'));
check('desfazer: registrado no log auditável',
  log().some(e => /desfeito: adicionar nota/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('refaz');
check('refazer: nota volta',
  (stored('notas') || []).includes('nota do teste de desfazer') &&
  lastCard().innerHTML.includes('Refeito'));
vm.runInContext('busy=false', sandbox);
say('adiciona pão de queijo do desfazer na lista de compras');
check('desfazer: item entrou na lista de compras',
  (stored('compras') || []).includes('pão de queijo do desfazer'));
vm.runInContext('busy=false', sandbox);
say('desfaz isso');
check('desfazer: item sai da lista (última gravação, não a nota)',
  !(stored('compras') || []).includes('pão de queijo do desfazer') &&
  (stored('notas') || []).includes('nota do teste de desfazer'));
vm.runInContext('busy=false', sandbox);
say('anota outra nota depois do desfazer');
vm.runInContext('busy=false', sandbox);
say('refaz');
check('refazer: ação nova apaga o refazer pendente',
  !(stored('compras') || []).includes('pão de queijo do desfazer'));
check('desfazer: ajuda menciona desfaz/refaz',
  (() => { vm.runInContext('busy=false', sandbox); say('ajuda');
    return lastCard().innerHTML.includes('Desfaz / refaz'); })());

console.log('\n[busca dirigida]');
vm.runInContext('busy=false', sandbox);
say('procura e-mail do banco');
check('busca: e-mail do banco filtra por remetente',
  lastCard().innerHTML.includes('Busca') &&
  lastCard().innerHTML.includes('Análise de crédito aprovada') &&
  !lastCard().innerHTML.includes('Pediu proposta revisada'));
check('busca: registrada no log como nível livre',
  log().some(e => e.comando === 'procura e-mail do banco' && e.nivel === 'livre' && /resultado/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('busca nos e-mails sobre proposta');
check('busca: "nos e-mails sobre" filtra por assunto',
  lastCard().innerHTML.includes('Cliente Marcelo') &&
  !lastCard().innerHTML.includes('Análise de crédito aprovada'));
vm.runInContext('busy=false', sandbox);
say('acha documento da tabela de precos');
check('busca: documento sem acento no comando acha "Tabela de preços"',
  lastCard().innerHTML.includes('Tabela de preços Gran Veneza'));
vm.runInContext('busy=false', sandbox);
say('procura por marcelo');
check('busca geral: junta e-mail e documento do Marcelo num cartão só',
  lastCard().innerHTML.includes('E-mails') &&
  lastCard().innerHTML.includes('Documentos') &&
  lastCard().innerHTML.includes('Proposta comercial — cliente Marcelo'));
vm.runInContext('busy=false', sandbox);
say('procura e-mail do banco sobre financiamento');
check('busca: termo que não casa tudo vira resultado aproximado, dito como aproximado',
  lastCard().innerHTML.includes('Banco') &&
  falas.some(f => /parecido/.test(f)));
vm.runInContext('busy=false', sandbox);
say('procura e-mail do xyzabc');
check('busca: nada encontrado responde sem inventar resultado',
  lastCard().innerHTML.includes('Nada com') &&
  log().some(e => e.comando === 'procura e-mail do xyzabc' && /nada encontrado/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('procura e-mails');
check('busca: sem termo pergunta o que procurar',
  falas.some(f => /O que eu procuro nos seus e-mails/.test(f)));
vm.runInContext('busy=false', sandbox);
say('pesquisa preço do cimento');
check('busca: "pesquisa" sem e-mail/documento continua sendo pesquisa web',
  lastCard().innerHTML.includes('Pesquisa') &&
  lastCard().innerHTML.includes('abrir resultados'));
vm.runInContext('busy=false', sandbox);
say('ajuda');
check('busca: ajuda menciona procura e-mail/documento',
  lastCard().innerHTML.includes('Procura e-mail do banco') &&
  lastCard().innerHTML.includes('Acha documento do contrato'));

console.log('\n[preparar reunião pela agenda]');
// seções anteriores trocaram DADOS.agenda pra testar avisos/conflito: restaura
vm.runInContext("DADOS.agenda=[{hora:'09:00',titulo:'Visita ao decorado Gran Veneza',detalhe:'cliente Helô'}," +
  "{hora:'14:00',titulo:'Reunião com cliente',detalhe:'pauta pronta'}," +
  "{hora:'17:30',titulo:'Ligar para o banco',detalhe:'análise do financiamento'}];" +
  "store.set('eventos',[]);busy=false", sandbox);
say('prepara minha reunião das 14h');
check('prepara: acha pelo horário e relaciona e-mail/documento do cliente',
  lastCard().innerHTML.includes('Preparação — Reunião com cliente') &&
  lastCard().innerHTML.includes('E-mails relacionados') &&
  lastCard().innerHTML.includes('Cliente Marcelo') &&
  lastCard().innerHTML.includes('Proposta comercial — cliente Marcelo'));
check('prepara: não inventa pauta/participante, diz o limite da agenda sincronizada',
  lastCard().innerHTML.includes('não invento') &&
  !lastCard().innerHTML.includes('ele pediu desconto'));
check('prepara: registrado no log como nível livre',
  log().some(e => e.comando === 'prepara minha reunião das 14h' && e.nivel === 'livre' &&
    /briefing montado/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('prepara minha reunião com o banco');
check('prepara: acha pelo nome (banco) e relaciona o e-mail do banco',
  lastCard().innerHTML.includes('Ligar para o banco') &&
  lastCard().innerHTML.includes('Análise de crédito aprovada'));
vm.runInContext('busy=false', sandbox);
say('prepara minha reunião das 23h');
check('prepara: horário inexistente responde sem inventar e lista próximos',
  lastCard().innerHTML.includes('Nenhum compromisso') &&
  falas.some(f => /Não achei esse compromisso/.test(f)));
vm.runInContext('busy=false', sandbox);
// a agenda de teste termina no fim da tarde: sem um compromisso futuro
// semeado, este teste falhava sozinho depois das 18h30 (relógio, não código)
const eventosAntesPrepara = vm.runInContext("JSON.stringify(store.get('eventos',[]))", sandbox);
vm.runInContext("store.set('eventos',[...store.get('eventos',[]),{hora:'23:59',titulo:'Reunião futura de teste',detalhe:'hoje'}])", sandbox);
say('prepara minha próxima reunião');
check('prepara: sem dizer qual, pega o próximo compromisso da agenda',
  lastCard().innerHTML.includes('Preparação —'));
vm.runInContext("store.set('eventos'," + eventosAntesPrepara + ")", sandbox);
vm.runInContext('busy=false', sandbox);
say('ajuda');
check('prepara: ajuda menciona preparar a próxima reunião',
  lastCard().innerHTML.includes('Prepara minha próxima reunião'));

console.log('\n[fechar o dia com dados de verdade]');
vm.runInContext(
  "const _agoraF=new Date();const _amanhaF=new Date(_agoraF);_amanhaF.setDate(_amanhaF.getDate()+1);_amanhaF.setHours(10,0,0,0);" +
  "const _cedoF=new Date(_agoraF);_cedoF.setHours(0,0,0,0);" +
  "DADOS.agenda=[{hora:'00:00',titulo:'Compromisso de hoje cedo',detalhe:'',quando:_cedoF.toISOString(),duracaoMin:1}," +
  "{hora:'10:00',titulo:'Visita de amanhã cedo',detalhe:'',quando:_amanhaF.toISOString(),duracaoMin:60}];" +
  "DADOS.emails=[{de:'Cliente A',assunto:'Proposta um',acao:'responder'},{de:'Cliente B',assunto:'Proposta dois',acao:'responder'}," +
  "{de:'Banco',assunto:'Verifique seu acesso',acao:'verificar'},{de:'Loja',assunto:'Promoção',acao:'ler depois'}];" +
  "store.set('eventos',[]);store.set('lembretes',[" +
  "{texto:'lembrete vencido do fechamento',quando:new Date(_agoraF.getTime()-3600000).toISOString(),feito:false,avisado:true,criado:null}," +
  "{texto:'lembrete futuro do fechamento',quando:_amanhaF.toISOString(),feito:false,avisado:false,criado:null}," +
  "{texto:'lembrete já feito',quando:null,feito:true,avisado:true,criado:null}]);busy=false", sandbox);
say('fecha meu dia');
check('fecha: conta compromissos de hoje terminados e lista o de amanhã com hora real',
  lastCard().innerHTML.includes('Compromissos de hoje') &&
  lastCard().innerHTML.includes('1 (1 terminado(s))') &&
  lastCard().innerHTML.includes('Visita de amanhã cedo') &&
  lastCard().innerHTML.includes('10:00') &&
  falas.some(f => /Amanhã o primeiro compromisso é Visita de amanhã cedo, às 10:00/.test(f)));
check('fecha: e-mails que pedem resposta/verificação vêm da camada de dados, sem número fixo',
  lastCard().innerHTML.includes('E-mails que pedem resposta') &&
  lastCard().innerHTML.includes('Cliente A — Proposta um') &&
  lastCard().innerHTML.includes('Cliente B — Proposta dois') &&
  lastCard().innerHTML.includes('E-mails pra verificar') &&
  !lastCard().innerHTML.includes('Promoção'));
check('fecha: lembretes em aberto com vencido destacado; feito não conta',
  lastCard().innerHTML.includes('Lembretes em aberto') &&
  lastCard().innerHTML.includes('2 (1 vencido(s))') &&
  lastCard().innerHTML.includes('lembrete vencido do fechamento') &&
  !lastCard().innerHTML.includes('lembrete já feito'));
check('fecha: registrado no log como nível livre',
  log().some(e => e.comando === 'fecha meu dia' && e.nivel === 'livre' &&
    /fechamento montado/.test(e.resultado)));
vm.runInContext("DADOS.agenda=[];busy=false", sandbox);
say('fecha meu dia');
check('fecha: sem compromisso amanhã diz que não tem, sem inventar horário',
  lastCard().innerHTML.includes('nenhum na agenda sincronizada') &&
  falas.some(f => /Amanhã não tem compromisso na agenda sincronizada/.test(f)) &&
  !lastCard().innerHTML.includes('primeiro compromisso às 09:00'));

console.log('\n[resumir e-mails com dados de verdade]');
vm.runInContext(
  "DADOS.emails=[{de:'Cliente A',assunto:'Proposta um',acao:'responder',conta:'principal',data:'2026-12-30'}," +
  "{de:'Cliente B',assunto:'Proposta dois',acao:'responder'}," +
  "{de:'Banco',assunto:'Verifique seu acesso',acao:'verificar'}," +
  "{de:'Banco',assunto:'Análise aprovada',acao:'boa notícia'}," +
  "{de:'Loja',assunto:'Novidades da semana',acao:'ler depois'}];busy=false", sandbox);
say('resume meus e-mails');
check('e-mails: agrupado e contado da camada de dados, sem promoção inventada',
  lastCard().innerHTML.includes('5 e-mail(s) sincronizado(s)') &&
  lastCard().innerHTML.includes('Pra responder') &&
  lastCard().innerHTML.includes('2 responder · 1 verificar · 1 ler depois') &&
  lastCard().innerHTML.includes('principal · 30/12') &&
  !lastCard().innerHTML.includes('12 promoções arquivadas'));
check('e-mails: fala traz as contagens reais e diz que nada foi arquivado',
  falas.some(f => /Separei 5 e-mail\(s\) sincronizado\(s\): 2 pedem resposta, 1 pra verificar, 1 pra ler depois/.test(f)) &&
  lastCard().innerHTML.includes('não arquivei nem apaguei nada'));
check('e-mails: registrado no log como nível livre',
  log().some(e => e.comando === 'resume meus e-mails' && e.nivel === 'livre' &&
    /5 e-mail\(s\) resumido\(s\): 2 pra responder/.test(e.resultado)));
vm.runInContext("DADOS.emails=[];busy=false", sandbox);
say('resume meus e-mails');
check('e-mails: camada vazia responde sem inventar e-mail',
  lastCard().innerHTML.includes('Nenhum e-mail sincronizado') &&
  falas.some(f => /Nenhum e-mail na camada sincronizada/.test(f)));

console.log('\n[resumir documento com dados de verdade]');
vm.runInContext(
  "DADOS.docs=[{nome:'Contrato da casa — Jardim Lusitano',tipo:'Contrato',detalhe:'assinatura pendente, valor e prazos dentro'}," +
  "{nome:'Tabela de preços Gran Veneza',tipo:'Tabela',detalhe:'condições e parcelamento da entrada'}];busy=false", sandbox);
say('resume o contrato da casa');
check('documento: resume o achado na camada de dados, sem valor/prazo inventado',
  lastCard().innerHTML.includes('Resumo — Contrato da casa — Jardim Lusitano') &&
  lastCard().innerHTML.includes('assinatura pendente, valor e prazos dentro') &&
  lastCard().innerHTML.includes('ainda não leio o conteúdo') &&
  !lastCard().innerHTML.includes('R$ 255.000') &&
  !lastCard().innerHTML.includes('prazo sexta'));
check('documento: registrado no log como nível livre',
  log().some(e => e.comando === 'resume o contrato da casa' && e.nivel === 'livre' &&
    /resumo do documento "Contrato da casa/.test(e.resultado)));
say('resume a tabela de precos');
check('documento: acha sem acento e mostra o detalhe sincronizado',
  lastCard().innerHTML.includes('Resumo — Tabela de preços Gran Veneza') &&
  lastCard().innerHTML.includes('condições e parcelamento da entrada'));
say('resume o contrato do banco');
check('documento: sem casamento exato mostra o mais próximo dizendo que é aproximado',
  lastCard().innerHTML.includes('mais próximo') &&
  lastCard().innerHTML.includes('Contrato da casa'));
say('resume esse documento');
check('documento: sem dizer qual, pega o mais recente sincronizado e avisa',
  lastCard().innerHTML.includes('mais recente sincronizado') &&
  lastCard().innerHTML.includes('Resumo — Contrato da casa'));
say('resume o holerite');
check('documento: inexistente responde sem inventar e lista os recentes',
  lastCard().innerHTML.includes('Nada com “holerite”') &&
  falas.some(f => /Não achei documento com "holerite"/.test(f)));
vm.runInContext("DADOS.docs=[];busy=false", sandbox);
say('resume o contrato da casa');
check('documento: camada vazia responde sem inventar documento',
  lastCard().innerHTML.includes('Nenhum documento sincronizado') &&
  falas.some(f => /Nenhum documento na camada sincronizada/.test(f)));

console.log('\n[anotações viram ata sem inventar]');
storage.set('dotar-notas', JSON.stringify([]));
vm.runInContext('busy=false', sandbox);
say('transforma minhas anotações em ata');
check('ata: sem anotação responde sem inventar item e orienta a anotar',
  lastCard().innerHTML.includes('nenhuma anotação ainda') &&
  !lastCard().innerHTML.includes('Cliente pediu proposta revisada') &&
  !lastCard().innerHTML.includes('Banco aprovou a análise') &&
  falas.some(f => /não montei ata nenhuma/.test(f)));
check('ata: sem anotação registrado no log como nível livre',
  log().some(e => e.comando === 'transforma minhas anotações em ata' && e.nivel === 'livre' &&
    /sem nenhuma anotação/.test(e.resultado)));
storage.set('dotar-notas', JSON.stringify(
  ['primeira nota da ata','segunda nota','terceira nota','quarta nota','quinta nota','sexta nota da ata']));
vm.runInContext('busy=false', sandbox);
say('transforma minhas anotações em ata');
check('ata: monta com TODAS as notas guardadas, sem cortar nas últimas 5',
  lastCard().innerHTML.includes('1. primeira nota da ata') &&
  lastCard().innerHTML.includes('6. sexta nota da ata') &&
  lastCard().innerHTML.includes('Copiar ata'));
check('ata: montada registrado no log com a contagem',
  log().some(e => e.nivel === 'livre' && /ata montada com 6/.test(e.resultado)));

console.log('\n[confirmação reforçada sem inventar]');
vm.runInContext('busy=false', sandbox);
say('paga o boleto de energia');
check('reforçada: pagar sem valor não inventa valor nem vencimento',
  lastCard().innerHTML.includes('o boleto de energia') &&
  lastCard().innerHTML.includes('não informado no pedido') &&
  !lastCard().innerHTML.includes('187,42') &&
  !lastCard().innerHTML.includes('sexta-feira'));
lastCard().querySelector('#rfNo').onclick();
say('faz um pix de 250 reais pra maria clara');
check('reforçada: pix usa valor e destinatário ditados, sem inventar conta',
  lastCard().innerHTML.includes('maria clara') &&
  lastCard().innerHTML.includes('R$ 250') &&
  !lastCard().innerHTML.includes('Ana Souza') &&
  !lastCard().innerHTML.includes('conta principal'));
lastCard().querySelector('#rfNo').onclick();
say('apaga meus e-mails de promoção');
check('reforçada: apagar mostra o pedido, sem itens inventados',
  lastCard().innerHTML.includes('meus e-mails de promoção') &&
  !lastCard().innerHTML.includes('12 promoções arquivadas') &&
  !lastCard().innerHTML.includes('3 rascunhos antigos'));
lastCard().querySelector('#rfOk').onclick();
check('reforçada: etapa 2 avisa que nada é movimentado ainda',
  lastCard().innerHTML.includes('nada é movimentado ainda'));
lastCard().querySelector('#rfGo').onclick();
check('reforçada: confirmar registra autorização sem fingir execução',
  lastCard().innerHTML.includes('Nada foi executado de verdade ainda') &&
  log().some(e => e.comando === 'apaga meus e-mails de promoção' && e.nivel === 'reforçada' &&
    /execução real pendente/.test(e.resultado)));
say('muda minha senha');
check('reforçada: senha sem conta informada não inventa efeito',
  lastCard().innerHTML.includes('De qual conta ou serviço') &&
  lastCard().innerHTML.includes('não informado no pedido') &&
  !lastCard().innerHTML.includes('Dispositivos conectados'));
lastCard().querySelector('#rfNo').onclick();


console.log('\n[apps padrão do sistema]');
// Suíte completa de fábrica (pedido do Pedro, 31/12/2026): manifesto,
// janela própria, voz, estado preservado, permissões e log. Preparar
// nunca é executar: telefone/mensagem/e-mail não ligam nem enviam sozinhos.
vm.runInContext("DADOS.agenda=[{hora:'09:00',titulo:'Visita ao decorado Gran Veneza',detalhe:'cliente Helô'}];" +
  "DADOS.emails=[{de:'Cliente Marcelo',assunto:'Pediu proposta revisada',acao:'responder'}];" +
  "DADOS.docs=[{nome:'Contrato da casa — Jardim Lusitano',tipo:'Contrato',detalhe:'assinatura pendente'}];busy=false", sandbox);
const PADRAO = ['agenda','email','documentos','contatos','telefone','mensagens',
  'camera','fotos','musica','videos','mapas','clima','relogio','gravador',
  'ajuda','saude','financas','tradutor','noticias'];
check('suíte padrão completa no registro, com manifesto e categoria',
  PADRAO.every(id => registroIds().includes(id)) &&
  vm.runInContext("REGISTRO_APPS.every(a=>a.nome&&a.icone&&a.descricao&&a.comandos.length&&a.permissoes.length&&a.categoria&&typeof a.abrir==='function')", sandbox) &&
  registroIds().length >= 28);
check('clima/música/mapas/finanças/fotos viraram padrão: instalar explica, não instala',
  (() => { vm.runInContext('busy=false', sandbox); say('instala o aplicativo clima');
    return log().some(e => /já é aplicativo padrão/.test(e.resultado)); })());
for (const [cmd, id] of [['abre a agenda','agenda'],['abre o e-mail','email'],
    ['abre os arquivos','documentos'],['abre os contatos','contatos'],
    ['abre o telefone','telefone'],['abre as mensagens','mensagens'],
    ['abre a câmera','camera'],['abre a galeria','fotos'],
    ['abre a música','musica'],['abre os vídeos','videos'],
    ['abre os mapas','mapas'],['abre o clima','clima'],
    ['abre o relógio','relogio'],['abre o gravador','gravador'],
    ['abre a ajuda','ajuda'],['abre a saúde','saude'],
    ['abre as finanças','financas'],['abre o tradutor','tradutor'],
    ['abre as notícias','noticias']]) {
  vm.runInContext('busy=false', sandbox); say(cmd);
  check('voz abre ' + id + ' na janela dele, em foco',
    emFoco() === id && APPS()[id].el.classList.contains('janela') &&
    APPS()[id].el.querySelector('.app-body').innerHTML.length > 40);
}
check('agenda mostra compromisso da camada de dados',
  APPS().agenda.el.querySelector('.app-body').innerHTML.includes('Visita ao decorado'));
check('e-mail mostra remetente sincronizado e limite de não enviar',
  APPS().email.el.querySelector('.app-body').innerHTML.includes('Cliente Marcelo') &&
  APPS().email.el.querySelector('.app-body').innerHTML.includes('nem envio nada sozinho'));
check('documentos mostra arquivo e limite do conteúdo',
  APPS().documentos.el.querySelector('.app-body').innerHTML.includes('Contrato da casa') &&
  APPS().documentos.el.querySelector('.app-body').innerHTML.includes('não é lido nem inventado'));
check('clima sem cidade guardada não inventa temperatura',
  APPS().clima.el.querySelector('.app-body').innerHTML.includes('temperatura inventada, nunca'));
check('relógio tem alarme, cronômetro, temporizador e mundo',
  ['Alarme','Cronômetro','Temporizador','Relógio mundial','Tóquio']
    .every(x => APPS().relogio.el.querySelector('.app-body').innerHTML.includes(x)));
check('câmera pede permissão e oferece câmera do aparelho',
  APPS().camera.el.querySelector('.app-body').innerHTML.includes('capture="environment"'));
check('gravador diz o limite do arquivo permanente',
  APPS().gravador.el.querySelector('.app-body').innerHTML.includes('etapa com servidor'));
// contato por voz + ligação preparada (nunca liga sozinho)
vm.runInContext('busy=false', sandbox);
say('guarda contato Ana 62 99999-0000');
check('contato guardado por voz no aparelho',
  (stored('contatos') || []).some(c => c.nome === 'Ana'));
vm.runInContext('busy=false', sandbox);
say('liga para Ana');
check('telefone prepara a ligação com link tel:, sem ligar sozinho',
  lastCard().innerHTML.includes('tel:62999990000') &&
  lastCard().innerHTML.includes('Eu não ligo sozinho') &&
  log().some(e => e.nivel === 'confirmação' && /preparar ligação/.test(e.comando)));
vm.runInContext('busy=false', sandbox);
say('manda mensagem para Ana dizendo que chego às 18h');
check('mensagens prepara SMS com texto, sem enviar',
  lastCard().innerHTML.includes('sms:62999990000') &&
  lastCard().innerHTML.includes('Chego às 18h') &&
  lastCard().innerHTML.includes('Nada foi enviado'));
// finanças e saúde por voz
vm.runInContext('busy=false', sandbox);
say('lança gasto de 30 reais de gasolina');
check('finanças lança gasto por voz e mostra saldo do dia',
  (stored('financas') || []).some(x => x.tipo === 'gasto' && x.valor === 30) &&
  APPS().financas.el.querySelector('.app-body').innerHTML.includes('Saldo do dia'));
vm.runInContext('busy=false', sandbox);
say('bebi um copo de água');
check('saúde registra copo de água por voz',
  Object.values((stored('saude') || {}).agua || {}).includes(1));
// alarme, tradutor, notícias, rota por voz
vm.runInContext('busy=false', sandbox);
say('cria alarme às 7h para acordar');
check('alarme criado por voz e guardado',
  (stored('alarmes') || []).some(a => a.hora === '07:00'));
vm.runInContext('busy=false', sandbox);
say('traduz bom dia para inglês');
check('tradutor sem serviço não inventa e deixa link manual',
  vm.runInContext('tradutorOutEl.innerHTML', sandbox).includes('translate.google.com') &&
  vm.runInContext('tradutorOutEl.innerHTML', sandbox).includes('tl=en') &&
  vm.runInContext('tradutorOutEl.innerHTML', sandbox).includes('não invento tradução'));
vm.runInContext('busy=false', sandbox);
say('notícias sobre Anápolis');
check('notícias sem serviço não inventa manchete e deixa as fontes',
  vm.runInContext('noticiasOutEl.innerHTML', sandbox).includes('Não consegui buscar as manchetes agora') &&
  vm.runInContext('noticiasOutEl.innerHTML', sandbox).includes('news.google.com/search'));
vm.runInContext('busy=false', sandbox);
say('como chego na Havan');
check('mapas monta rota por voz (busca real; sem rede deixa a rota pronta)',
  vm.runInContext('mapasOutEl.innerHTML', sandbox).includes('google.com/maps/dir'));
// estado preservado: lista de compras continua como estava ao trocar de app
vm.runInContext('busy=false', sandbox);
say('adiciona leite na lista de compras');
vm.runInContext('busy=false', sandbox);
say('abre a agenda');
vm.runInContext('busy=false', sandbox);
say('abre a lista de compras');
check('estado preservado ao trocar de janela e voltar',
  emFoco() === 'compras' &&
  APPS().compras.el.querySelector('.app-body').innerHTML.includes('leite'));
check('ajuda lista os apps padrão novos',
  (() => { vm.runInContext('busy=false', sandbox); say('ajuda');
    return lastCard().innerHTML.includes('liga para Ana') &&
      lastCard().innerHTML.includes('Clima em Anápolis'); })());


console.log('\n[clima pela localização atual]');
// "clima aqui" (31/12/2026): permissão do aparelho, coordenada
// arredondada e nunca guardada/registrada; sem permissão, pede a cidade.
check('clima: janela oferece botão de localização',
  APPS().clima.el.querySelector('.app-body').innerHTML.includes('Minha localização'));
vm.runInContext('busy=false', sandbox);
say('clima aqui');
check('clima aqui sem geolocalização não inventa e pede a cidade',
  vm.runInContext('climaOutEl.innerHTML', sandbox).includes('não invento temperatura') &&
  falas.some(f => /Diga uma cidade/.test(f)) &&
  log().some(e => e.comando === 'clima na localização atual'));
const syncThen = v => ({ then(f) { const r = f(v);
    return (r && typeof r.then === 'function') ? r : syncThen(r); },
  catch() { return syncThen(v); } });
let climaUrl = '';
sandbox.fetch = url => { climaUrl = url; return syncThen({ ok: true,
  json: () => syncThen({ current_condition: [{ temp_C: '31', FeelsLikeC: '33',
      humidity: '40', lang_pt: [{ value: 'Ensolarado' }] }],
    weather: [{ mintempC: '20', maxtempC: '34' }],
    nearest_area: [{ areaName: [{ value: 'Cidade Teste' }],
      region: [{ value: 'Estado Teste' }] }] }) }); };
sandbox.navigator = { geolocation: { getCurrentPosition: ok =>
  ok({ coords: { latitude: -15.7942, longitude: -47.8822 } }) } };
vm.runInContext('busy=false', sandbox);
say('como tá o tempo aqui');
check('clima aqui com permissão busca previsão real do lugar',
  climaUrl.includes('wttr.in/-15.79,-47.88') &&
  vm.runInContext('climaOutEl.innerHTML', sandbox).includes('Cidade Teste · Estado Teste') &&
  vm.runInContext('climaOutEl.innerHTML', sandbox).includes('31°C'));
check('clima aqui não guarda nem registra a coordenada',
  !climaUrl.includes('-15.7942') &&
  !log().some(e => /-15\.79|-47\.88/.test(e.comando + e.resultado)) &&
  stored('climaCidade') !== '-15.79,-47.88' &&
  vm.runInContext('climaOutEl.innerHTML', sandbox).includes('coordenada não ficou guardada'));
let fetchChamado = false;
sandbox.fetch = () => { fetchChamado = true; return syncThen({ ok: true, json: () => syncThen({}) }); };
sandbox.navigator = { geolocation: { getCurrentPosition: (ok, erro) => erro({ code: 1 }) } };
vm.runInContext('busy=false', sandbox);
say('clima na minha localização');
check('clima aqui com permissão negada não busca e pede a cidade',
  !fetchChamado &&
  vm.runInContext('climaOutEl.innerHTML', sandbox).includes('permissão negada') &&
  log().some(e => /localização negada/.test(e.resultado)));
delete sandbox.navigator; delete sandbox.fetch;


console.log('\n[como tá meu dia com dados de verdade]');
// "como tá meu dia" (31/12/2026): só compromissos de hoje entram como
// hoje; o de amanhã não é listado como se fosse do dia.
vm.runInContext(
  "const _agoraD=new Date();const _amanhaD=new Date(_agoraD);_amanhaD.setDate(_amanhaD.getDate()+1);_amanhaD.setHours(10,0,0,0);" +
  "const _cedoD=new Date(_agoraD);_cedoD.setHours(0,0,0,0);" +
  "DADOS.agenda=[{hora:'00:00',titulo:'Compromisso de hoje do resumo',detalhe:'',quando:_cedoD.toISOString(),duracaoMin:1}," +
  "{hora:'10:00',titulo:'Compromisso de amanhã do resumo',detalhe:'',quando:_amanhaD.toISOString(),duracaoMin:60}];" +
  "DADOS.emails=[{de:'Cliente A',assunto:'Proposta',acao:'responder'},{de:'Banco',assunto:'Confira',acao:'verificar'}];" +
  "store.set('eventos',[]);store.set('lembretes',[" +
  "{texto:'lembrete aberto do resumo',quando:null,feito:false,avisado:false,criado:null}," +
  "{texto:'lembrete feito do resumo',quando:null,feito:true,avisado:true,criado:null}]);busy=false", sandbox);
say('como tá meu dia');
check('dia: lista só o compromisso de hoje, sem o de amanhã como se fosse hoje',
  lastCard().innerHTML.includes('Seu dia') &&
  lastCard().innerHTML.includes('Compromisso de hoje do resumo') &&
  !lastCard().innerHTML.includes('Compromisso de amanhã do resumo') &&
  falas.some(f => /Hoje você tem 1 compromisso/.test(f)));
check('dia: e-mails e lembretes em aberto com contagem real; feito não conta',
  lastCard().innerHTML.includes('1 e-mail(s) pra responder · 1 pra verificar') &&
  lastCard().innerHTML.includes('Lembretes em aberto') &&
  !lastCard().innerHTML.includes('lembrete feito do resumo'));
vm.runInContext(
  "const _am2=new Date();_am2.setDate(_am2.getDate()+1);_am2.setHours(10,0,0,0);" +
  "DADOS.agenda=[{hora:'10:00',titulo:'Único compromisso futuro',detalhe:'',quando:_am2.toISOString(),duracaoMin:60}];busy=false", sandbox);
say('como tá meu dia');
check('dia: hoje vazio diz que não tem e mostra o próximo com a data dele',
  lastCard().innerHTML.includes('Nenhum compromisso hoje') &&
  lastCard().innerHTML.includes('Único compromisso futuro') &&
  falas.some(f => /Hoje não tem compromisso/.test(f) && /o próximo é Único compromisso futuro, amanhã, às 10:00/.test(f)));
check('dia: registrado no log como nível livre',
  log().some(e => e.comando === 'como tá meu dia' && e.nivel === 'livre' &&
    /dia resumido/.test(e.resultado)));


console.log('\n[emulador: aplicativo de verdade na janela]');
// Pedido do Pedro (31/12/2026): emular e testar aplicativo de verdade.
// CHIP-8 é emulação real (fetch-decode-execute); app web roda em iframe;
// APK Android não roda na casca — limite dito, sem conta criada.
check('emulador no registro com manifesto e comandos de voz',
  registroIds().includes('emulador') &&
  vm.runInContext("REGISTRO_APPS.find(a=>a.id==='emulador').comandos.includes('emula um aplicativo')", sandbox));
vm.runInContext('busy=false', sandbox);
say('emula um aplicativo');
check('voz "emula um aplicativo" abre o emulador em foco, na janela dele',
  emFoco() === 'emulador' &&
  APPS().emulador.el.querySelector('.app-body').innerHTML.includes('chip8Tela'));
check('janela mostra CHIP-8, app web embutido e limite do APK',
  (() => { const h = APPS().emulador.el.querySelector('.app-body').innerHTML;
    return h.includes('emulação de verdade') && h.includes('emuFrame') &&
      h.includes('pt.wikipedia.org') && h.includes('APK não roda nesta janela') &&
      h.includes('Appetize'); })());
check('CPU CHIP-8 executa o programa e desenha a bolinha na tela 64x32',
  vm.runInContext(`(()=>{const c=criarChip8(ROM_DOT_CHIP8);let maxPx=0;
    for(let i=0;i<200;i++){c.step();c.tickTimers();
      maxPx=Math.max(maxPx,c.tela.reduce((a,b)=>a+b,0))}
    return c.passos===200 && maxPx>10 && c.V[0]===28})()`, sandbox));
check('tecla 6 do keypad move a bolinha (programa responde ao controle)',
  vm.runInContext(`(()=>{const c=criarChip8(ROM_DOT_CHIP8);c.keys[6]=1;
    for(let i=0;i<400;i++){c.step();if(i%12===0)c.tickTimers()}
    return c.V[0]>28})()`, sandbox));
check('opcodes clássicos: soma com carry, sprite e retorno de sub-rotina',
  vm.runInContext(`(()=>{const c=criarChip8([0x60,0xC8,0x61,0x64,0x80,0x14,0x22,0x0A,0x12,0x08,0x62,0x07,0x00,0xEE]);
    for(let i=0;i<6;i++)c.step();
    return c.V[0]===44 && c.V[0xF]===1 && c.V[2]===7})()`, sandbox));
check('abertura do emulador registrada no log como nível livre',
  log().some(e => e.comando === 'abre o emulador' && e.nivel === 'livre'));


console.log('\n[rascunhar resposta sem inventar]');
vm.runInContext("DADOS.emails=[{de:'Cliente Marcelo',assunto:'Pediu proposta revisada',acao:'responder'},{de:'Banco',assunto:'Análise de crédito aprovada',acao:'boa notícia'}];busy=false", sandbox);
say('responde que aceito e mando a proposta sexta');
check('resposta: "responde que..." não saúda "Que" e usa o e-mail pra responder',
  lastCard().innerHTML.includes('Em resposta a:</b> Cliente Marcelo — Pediu proposta revisada') &&
  !lastCard().innerHTML.includes('Olá, Que'));
say('responde o e-mail do Marcelo');
check('resposta: sem recado pergunta o que dizer, sem "confirmado" inventado',
  lastCard().innerHTML.includes('Falta o recado') &&
  !lastCard().innerHTML.includes('Confirmado. Qualquer dúvida'));
say('responde pra Maria Clara dizendo que mando amanhã');
check('resposta: destinatária fora dos sincronizados é dita como não achada',
  lastCard().innerHTML.includes('Não achei e-mail de maria clara') &&
  lastCard().innerHTML.includes('Olá, Maria clara!'));
const cardAprova = lastCard();
cardAprova.querySelector('#rpOk').onclick();
check('resposta: aprovar não finge envio',
  cardAprova.innerHTML.includes('Rascunho aprovado') &&
  cardAprova.innerHTML.includes('nada foi enviado ainda') &&
  !cardAprova.innerHTML.includes('Resposta enviada') &&
  log().some(e => /enviar resposta para maria clara/.test(e.comando) &&
    /aprovado pelo usuário; nada enviado/.test(e.resultado)));
say('responde o e-mail do banco que recebi e vou conferir');
check('resposta: acha o e-mail pelo remetente ditado',
  lastCard().innerHTML.includes('Em resposta a:</b> Banco — Análise de crédito aprovada'));


console.log('\n[achar documento só nos documentos]');
vm.runInContext("DADOS.docs=[{nome:'Contrato da casa — Jardim Lusitano',tipo:'Contrato',detalhe:'assinatura pendente'},{nome:'Contrato do carro',tipo:'Contrato',detalhe:'quitado'},{nome:'Tabela de preços Gran Veneza',tipo:'Tabela',detalhe:'parcelamento'}];busy=false", sandbox);
say('acha o contrato da casa');
check('doc: exato com todos os termos, sem o contrato do carro',
  lastCard().innerHTML.includes('Contrato da casa') &&
  !lastCard().innerHTML.includes('Contrato do carro') &&
  falas.some(f => /Achei 1 documento\(s\): Contrato da casa/.test(f)));
check('doc: registrado no log como nível livre',
  log().some(e => e.comando === 'acha o contrato da casa' && e.nivel === 'livre' &&
    /1 documento\(s\) encontrado/.test(e.resultado)));
say('acha a tabela de precos');
check('doc: sem acento acha "preços"',
  lastCard().innerHTML.includes('Tabela de preços Gran Veneza'));
say('acha o contrato do barco');
check('doc: parcial é dito aproximado, não achado',
  lastCard().innerHTML.includes('aproximados') &&
  falas.some(f => /Não achei documento com tudo isso/.test(f)));
say('acha o passaporte');
check('doc: não achado lista recentes dizendo que são só recentes',
  lastCard().innerHTML.includes('Nada com “passaporte”') &&
  lastCard().innerHTML.includes('Estes são só os recentes') &&
  falas.some(f => /Não achei documento com "passaporte"/.test(f)));
vm.runInContext("DADOS.docs=[];busy=false", sandbox);
say('acha o contrato');
check('doc: camada vazia responde sem inventar documento',
  lastCard().innerHTML.includes('Nenhum documento sincronizado') &&
  !lastCard().innerHTML.includes('Contrato da casa'));
say('procura por proposta');
check('doc: "procura por" continua busca geral, não só documentos',
  lastCard().innerHTML.includes('Busca —'));


console.log('\n[agendar com convidado]');
vm.runInContext("store.set('eventos',[]);DADOS.agenda=[];busy=false", sandbox);
say('agenda reunião com a Ana e o Marcelo amanhã às 10h');
check('convidado: confirmação nomeia os convidados e avisa que o convite não é enviado sozinho',
  lastCard().innerHTML.includes('Convidados') &&
  lastCard().innerHTML.includes('Ana, Marcelo') &&
  lastCard().innerHTML.includes('convite não é enviado sozinho') &&
  falas.some(f => /Reunião com Ana e Marcelo/.test(f)));
check('convidado: nada gravado antes de confirmar', !(stored('eventos') || []).length);
lastCard().querySelector('#evOk').onclick();
check('convidado: evento gravado com título limpo e convidados em campo próprio',
  (stored('eventos') || []).some(e => e.titulo === 'Reunião' && e.hora === '10:00' &&
    JSON.stringify(e.convidados) === JSON.stringify(['Ana', 'Marcelo'])));
check('convidado: cartão traz o texto do convite e diz que nada foi enviado',
  lastCard().innerHTML.includes('Te convido para: Reunião') &&
  lastCard().innerHTML.includes('convite ainda não foi enviado') &&
  log().some(e => /convidados: Ana, Marcelo; convite não enviado/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('agenda reunião amanhã às 11h com a Beatriz');
check('convidado: nome depois do horário também é extraído',
  lastCard().innerHTML.includes('Convidados') && lastCard().innerHTML.includes('Beatriz'));
lastCard().querySelector('#evNo').onclick();
vm.runInContext('busy=false', sandbox);
say('agenda almoço com frango amanhã às 12h');
check('convidado: "almoço com frango" não ganha convidado',
  !lastCard().innerHTML.includes('Convidados'));
lastCard().querySelector('#evNo').onclick();
const _dmConv = String(_amanha.getDate()).padStart(2, '0') + '/' + String(_amanha.getMonth() + 1).padStart(2, '0');
vm.runInContext("DADOS.agenda=[{hora:'14:00',titulo:'Compromisso existente',detalhe:'" + _dmConv + "'}];busy=false", sandbox);
say('agenda reunião com a Ana amanhã às 14h');
lastCard().querySelector('#evLivre').onclick();
check('convidado: aceitar o horário livre mantém a convidada na confirmação',
  lastCard().innerHTML.includes('Convidados') && lastCard().innerHTML.includes('Ana') &&
  !lastCard().innerHTML.includes('Conflito'));
lastCard().querySelector('#evNo').onclick();

console.log('\n[convidado x contatos do aparelho]');
vm.runInContext("store.set('eventos',[]);DADOS.agenda=[];" +
  "store.set('contatos',[{nome:'Ana Souza',telefone:'62 99999-0000',email:'ana@exemplo.com'}]);busy=false", sandbox);
say('agenda reunião com a Ana amanhã às 15h');
check('convidado-contato: confirmação acha o contato guardado e mostra telefone/e-mail',
  lastCard().innerHTML.includes('contato guardado: 62 99999-0000 · ana@exemplo.com'));
lastCard().querySelector('#evOk').onclick();
check('convidado-contato: cartão ganha botão de WhatsApp e e-mail prontos, sem enviar',
  lastCard().innerHTML.includes('https://wa.me/62999990000?text=') &&
  lastCard().innerHTML.includes('mailto:ana@exemplo.com') &&
  lastCard().innerHTML.includes('convite ainda não foi enviado') &&
  falas.some(f => /botão pronto no cartão pra você enviar/.test(f)));
check('convidado-contato: evento guarda o contato achado e o log registra sem enviar',
  (stored('eventos') || []).some(e => e.convidadosContato &&
    e.convidadosContato[0].nome === 'Ana Souza') &&
  log().some(e => /contato achado pra Ana/.test(e.resultado)));
vm.runInContext("store.set('contatos',[{nome:'Ana Souza',telefone:'62 99999-0000',email:''}," +
  "{nome:'Ana Lima',telefone:'62 98888-0000',email:''}]);busy=false", sandbox);
say('agenda reunião com a Ana amanhã às 16h');
check('convidado-contato: nome repetido nos contatos é ambíguo, não escolhe sozinho',
  lastCard().innerHTML.includes('mais de um contato com esse nome') &&
  lastCard().innerHTML.includes('Ana Souza, Ana Lima'));
lastCard().querySelector('#evOk').onclick();
check('convidado-contato: ambíguo não prepara botão pra pessoa errada',
  !lastCard().innerHTML.includes('wa.me/') &&
  log().some(e => /nome ambíguo nos contatos/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('agenda reunião com a Beatriz amanhã às 17h');
check('convidado-contato: sem contato guardado diz isso sem inventar número',
  lastCard().innerHTML.includes('Beatriz') &&
  lastCard().innerHTML.includes('sem contato guardado nem sincronizado'));
lastCard().querySelector('#evNo').onclick();
vm.runInContext("store.set('contatos',[]);busy=false", sandbox);


console.log('\n[contatos sincronizados + prepara com convidados]');
// camada privada simulada: DADOS.contatos (na versão pessoal vem da conta)
vm.runInContext("store.set('contatos',[{nome:'Ana Souza',telefone:'62 99999-0000',email:'ana@exemplo.com'}]);" +
  "DADOS.contatos=[{nome:'Ana Souza',telefone:'62 99999-0000',email:'ana@exemplo.com'}," +
  "{nome:'Carlos Prado',telefone:'62 97777-1111',email:'carlos@exemplo.com'}];busy=false", sandbox);
check('contatos: mescla aparelho+sincronizados sem duplicar o igual',
  vm.runInContext("contatosTodos().length", sandbox) === 2 &&
  vm.runInContext("contatosTodos().filter(c=>c.origem==='sincronizado').length", sandbox) === 1);
say('agenda reunião com o Carlos amanhã às 15h');
check('contatos: convidado acha contato sincronizado e mostra telefone/e-mail',
  lastCard().innerHTML.includes('contato sincronizado: 62 97777-1111 · carlos@exemplo.com'));
lastCard().querySelector('#evOk').onclick();
check('contatos: botão de WhatsApp/e-mail do sincronizado pronto, sem enviar',
  lastCard().innerHTML.includes('https://wa.me/62977771111?text=') &&
  lastCard().innerHTML.includes('mailto:carlos@exemplo.com') &&
  lastCard().innerHTML.includes('convite ainda não foi enviado'));
vm.runInContext('busy=false', sandbox);
say('prepara minha reunião com o Carlos');
check('prepara: briefing mostra convidado, contato sincronizado e botão pronto',
  lastCard().innerHTML.includes('<b>Convidados</b>') &&
  lastCard().innerHTML.includes('contato sincronizado: 62 97777-1111') &&
  lastCard().innerHTML.includes('WhatsApp pra Carlos') &&
  lastCard().innerHTML.includes('nada é enviado sozinho') &&
  log().some(e => /1 convidado\(s\): Carlos/.test(e.resultado)));
vm.runInContext("closeApp('contatos');busy=false", sandbox);
say('abre os contatos');
check('contatos: janela lista sincronizado como só leitura e guardado como aparelho',
  APPS().contatos.el.querySelector('.app-body').innerHTML.includes('Carlos Prado') &&
  APPS().contatos.el.querySelector('.app-body').innerHTML.includes('sincronizado') &&
  APPS().contatos.el.querySelector('.app-body').innerHTML.includes('neste aparelho') &&
  APPS().contatos.el.querySelector('.app-body').innerHTML.includes('só leitura aqui'));
vm.runInContext("DADOS.contatos=[];store.set('contatos',[]);closeApp('contatos');busy=false", sandbox);
say('abre os contatos');
check('contatos: sem sincronizados, diz que ainda não estão ligados sem inventar',
  APPS().contatos.el.querySelector('.app-body').innerHTML.includes('ainda não estão ligados') &&
  APPS().contatos.el.querySelector('.app-body').innerHTML.includes('Nenhum contato ainda'));

console.log('\n[tradutor de verdade]');
const syncThenTrad = (v, erro) => ({
  then(f) { if (erro) return syncThenTrad(null, erro);
    try { const r = f(v);
      return (r && typeof r.then === 'function') ? r : syncThenTrad(r); }
    catch (e) { return syncThenTrad(null, e); } },
  catch(f) { if (!erro) return syncThenTrad(v);
    try { return syncThenTrad(f(erro)); }
    catch (e) { return syncThenTrad(null, e); } } });
let tradUrl = '';
sandbox.fetch = url => { tradUrl = url; return syncThenTrad({ ok: true,
  json: () => syncThenTrad({ responseStatus: 200,
    responseData: { translatedText: 'Good morning' } }) }); };
vm.runInContext('busy=false', sandbox);
say('traduz bom dia para inglês');
check('tradutor busca tradução real e fala o resultado',
  tradUrl.includes('api.mymemory.translated.net/get?q=bom%20dia&langpair=pt|en') &&
  vm.runInContext('tradutorOutEl.innerHTML', sandbox).includes('<b>Good morning</b>') &&
  falas.some(f => f === 'Em inglês: Good morning') &&
  log().some(e => /traduzido de português para inglês/.test(e.resultado)));
sandbox.fetch = url => { tradUrl = url; return syncThenTrad({ ok: true,
  json: () => syncThenTrad({ responseStatus: 200,
    responseData: { translatedText: 'gracias' } }) }); };
vm.runInContext('busy=false', sandbox);
say('como se diz obrigado em espanhol');
check('tradutor entende "como se diz X em espanhol"',
  tradUrl.includes('langpair=pt|es') &&
  vm.runInContext('tradutorOutEl.innerHTML', sandbox).includes('<b>gracias</b>'));
sandbox.fetch = url => { tradUrl = url; return syncThenTrad({ ok: true,
  json: () => syncThenTrad({ responseStatus: 200,
    responseData: { translatedText: 'boa noite' } }) }); };
vm.runInContext('busy=false', sandbox);
say('traduz good night de inglês para português');
check('tradutor entende "de inglês para português"',
  tradUrl.includes('langpair=en|pt') &&
  vm.runInContext('tradutorOutEl.innerHTML', sandbox).includes('<b>boa noite</b>'));
sandbox.fetch = () => { const rejeita = { then() { return rejeita; },
  catch(f) { f(new Error('rede')); return rejeita; } }; return rejeita; };
vm.runInContext('busy=false', sandbox);
say('traduz até logo para francês');
check('tradutor com serviço fora do ar não inventa e deixa link manual',
  vm.runInContext('tradutorOutEl.innerHTML', sandbox).includes('Não consegui traduzir agora') &&
  vm.runInContext('tradutorOutEl.innerHTML', sandbox).includes('tl=fr') &&
  falas.some(f => /Não consegui traduzir agora/.test(f)) &&
  log().some(e => /serviço de tradução não respondeu/.test(e.resultado)));
sandbox.fetch = () => syncThenTrad({ ok: true,
  json: () => syncThenTrad({ responseStatus: '429', quotaFinished: true,
    responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY' } }) });
vm.runInContext('busy=false', sandbox);
say('traduz boa noite para inglês');
check('tradutor reconhece cota esgotada (erro com HTTP 200) sem falar o aviso como tradução',
  vm.runInContext('tradutorOutEl.innerHTML', sandbox).includes('Não consegui traduzir agora') &&
  !falas.some(f => /MYMEMORY WARNING/.test(f)));
delete sandbox.fetch;

console.log('\n[notícias de verdade]');
let notUrl = '';
const agoraNot = new Date(Date.now() - 30 * 60000).toISOString().slice(0, 19).replace('T', ' ');
sandbox.fetch = url => { notUrl = url; return syncThenTrad({ ok: true,
  json: () => syncThenTrad({ status: 'ok', items: [
    { title: 'Chuva forte atinge Anápolis - G1 Goiás', pubDate: agoraNot,
      link: 'https://g1.globo.com/goias/noticia/exemplo.ghtml' },
    { title: 'Chuva forte atinge Anápolis - G1 Goiás', pubDate: agoraNot,
      link: 'https://g1.globo.com/goias/noticia/exemplo.ghtml' },
    { title: 'Feira de empregos abre vagas na cidade - Jornal Exemplo', pubDate: agoraNot,
      link: 'https://exemplo.com/feira' }] }) }); };
vm.runInContext('busy=false', sandbox);
say('notícias sobre Anápolis');
check('notícias busca manchetes reais, separa a fonte, dedupe e fala as principais',
  notUrl.includes('api.rss2json.com/v1/api.json?rss_url=') &&
  decodeURIComponent(decodeURIComponent(notUrl)).includes('news.google.com/rss/search?q=Anápolis') &&
  vm.runInContext('noticiasOutEl.innerHTML', sandbox).includes('<b>Chuva forte atinge Anápolis</b>') &&
  vm.runInContext('noticiasOutEl.innerHTML', sandbox).includes('G1 Goiás · há 30 min') &&
  vm.runInContext('noticiasOutEl.innerHTML', sandbox).split('Chuva forte').length === 2 &&
  falas.some(f => f === 'Notícias sobre Anápolis.') &&
  falas.some(f => f === 'Chuva forte atinge Anápolis, do G1 Goiás.') &&
  log().some(e => /2 manchete\(s\) buscada\(s\)/.test(e.resultado)));
sandbox.fetch = url => { notUrl = url; return syncThenTrad({ ok: true,
  json: () => syncThenTrad({ status: 'ok', items: [
    { title: 'Manchete do dia no Brasil - Agência Exemplo', pubDate: agoraNot,
      link: 'https://exemplo.com/dia' }] }) }); };
vm.runInContext('busy=false', sandbox);
say('manchetes de hoje');
check('manchetes de hoje busca o feed geral pt-BR, sem tema',
  decodeURIComponent(notUrl).includes('news.google.com/rss?hl=pt-BR') &&
  !decodeURIComponent(notUrl).includes('rss/search') &&
  falas.some(f => f === 'Manchetes de hoje.') &&
  falas.some(f => f === 'Manchete do dia no Brasil, do Agência Exemplo.'));
vm.runInContext('busy=false', sandbox);
say('notícias de hoje');
check('"notícias de hoje" é manchete do dia, não tema "hoje"',
  decodeURIComponent(notUrl).includes('news.google.com/rss?hl=pt-BR') &&
  !decodeURIComponent(notUrl).includes('q=hoje'));
sandbox.fetch = () => syncThenTrad({ ok: true,
  json: () => syncThenTrad({ status: 'error', message: 'feed indisponível' }) });
vm.runInContext('busy=false', sandbox);
say('notícias sobre economia');
check('notícias com serviço em erro não inventa manchete',
  vm.runInContext('noticiasOutEl.innerHTML', sandbox).includes('Não consegui buscar as manchetes agora') &&
  falas.some(f => /Não consegui buscar as manchetes agora/.test(f)) &&
  log().some(e => /serviço de notícias não respondeu/.test(e.resultado)));
sandbox.fetch = () => { const rejeita = { then() { return rejeita; },
  catch(f) { f(new Error('rede')); return rejeita; } }; return rejeita; };
vm.runInContext('busy=false', sandbox);
say('quais são as manchetes');
check('notícias sem rede não inventa e deixa as fontes prontas',
  vm.runInContext('noticiasOutEl.innerHTML', sandbox).includes('Ver nas fontes'));
delete sandbox.fetch;

console.log('\n[música de verdade]');
let musUrl = '';
sandbox.fetch = url => { musUrl = url; return syncThenTrad({ ok: true,
  json: () => syncThenTrad({ resultCount: 3, results: [
    { trackName: 'Garota de Ipanema', artistName: 'Tom Jobim',
      collectionName: 'Getz/Gilberto', trackTimeMillis: 320000,
      previewUrl: 'https://audio-ssl.itunes.apple.com/previa.m4a',
      trackViewUrl: 'https://music.apple.com/br/album/exemplo',
      artworkUrl60: 'https://is1-ssl.mzstatic.com/capa.jpg' },
    { trackName: 'Garota de Ipanema', artistName: 'Tom Jobim',
      collectionName: 'Getz/Gilberto', trackTimeMillis: 320000,
      previewUrl: 'https://audio-ssl.itunes.apple.com/previa.m4a',
      trackViewUrl: 'https://music.apple.com/br/album/exemplo' },
    { trackName: 'Chega de Saudade', artistName: 'João Gilberto',
      collectionName: 'Chega de Saudade', trackTimeMillis: 119000,
      previewUrl: 'https://audio-ssl.itunes.apple.com/previa2.m4a',
      trackViewUrl: 'https://music.apple.com/br/album/exemplo2' }] }) }); };
vm.runInContext('busy=false', sandbox);
say('procura música garota de ipanema');
check('música busca no catálogo (BR), dedupe, mostra faixa/artista/duração e fala as principais',
  musUrl.includes('itunes.apple.com/search?term=garota%20de%20ipanema') &&
  musUrl.includes('entity=song') && musUrl.includes('country=BR') &&
  vm.runInContext('musicaOutEl.innerHTML', sandbox).includes('<b>Garota de Ipanema</b>') &&
  vm.runInContext('musicaOutEl.innerHTML', sandbox).includes('Tom Jobim · Getz/Gilberto · 5:20') &&
  vm.runInContext('musicaOutEl.innerHTML', sandbox).split('Garota de Ipanema').length === 2 &&
  vm.runInContext('musicaOutEl.innerHTML', sandbox).includes('▶ Prévia 30s') &&
  falas.some(f => /Achei 2 faixa\(s\) pra garota de ipanema/.test(f)) &&
  log().some(e => /2 faixa\(s\) encontrada\(s\)/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('quero ouvir chega de saudade');
check('"quero ouvir X" também busca música (não cai na busca geral)',
  musUrl.includes('term=chega%20de%20saudade') &&
  falas.some(f => /Achei 2 faixa/.test(f)));
sandbox.fetch = () => syncThenTrad({ ok: true,
  json: () => syncThenTrad({ resultCount: 0, results: [] }) });
vm.runInContext('busy=false', sandbox);
say('toca música xyzzy inexistente');
check('música sem resultado não inventa faixa e deixa os serviços prontos',
  vm.runInContext('musicaOutEl.innerHTML', sandbox).includes('Não achei nenhuma faixa') &&
  vm.runInContext('musicaOutEl.innerHTML', sandbox).includes('music.youtube.com/search?q=xyzzy') &&
  falas.some(f => /Não achei nenhuma faixa com xyzzy/.test(f)) &&
  log().some(e => /nenhuma faixa encontrada/.test(e.resultado)));
sandbox.fetch = () => { const rejeita = { then() { return rejeita; },
  catch(f) { f(new Error('rede')); return rejeita; } }; return rejeita; };
vm.runInContext('busy=false', sandbox);
say('procura música tom jobim');
check('música sem rede não inventa e deixa a busca pronta nos serviços',
  vm.runInContext('musicaOutEl.innerHTML', sandbox).includes('Não consegui buscar a música agora') &&
  vm.runInContext('musicaOutEl.innerHTML', sandbox).includes('open.spotify.com/search/tom%20jobim'));
delete sandbox.fetch;

console.log('\n[vídeos de verdade]');
let vidUrl = '';
sandbox.fetch = url => { vidUrl = url; return syncThenTrad({ ok: true,
  json: () => syncThenTrad({ resultCount: 3, results: [
    { trackName: 'Thriller', artistName: 'Michael Jackson',
      releaseDate: '1983-12-02T08:00:00Z', trackTimeMillis: 822000,
      previewUrl: 'https://video-ssl.itunes.apple.com/previa.m4v',
      trackViewUrl: 'https://music.apple.com/br/music-video/exemplo',
      artworkUrl60: 'https://is1-ssl.mzstatic.com/capa.jpg' },
    { trackName: 'Thriller', artistName: 'Michael Jackson',
      releaseDate: '1983-12-02T08:00:00Z', trackTimeMillis: 822000,
      previewUrl: 'https://video-ssl.itunes.apple.com/previa.m4v' },
    { trackName: 'Billie Jean', artistName: 'Michael Jackson',
      releaseDate: '1983-01-02T08:00:00Z', trackTimeMillis: 296000 }] }) }); };
vm.runInContext('busy=false', sandbox);
say('procura vídeo thriller michael jackson');
check('vídeo busca clipes no catálogo (BR), dedupe, mostra título/artista/ano/duração e fala os principais',
  vidUrl.includes('itunes.apple.com/search?term=thriller%20michael%20jackson') &&
  vidUrl.includes('entity=musicVideo') && vidUrl.includes('country=BR') &&
  vm.runInContext('videosOutEl.innerHTML', sandbox).includes('<b>Thriller</b>') &&
  vm.runInContext('videosOutEl.innerHTML', sandbox).includes('Michael Jackson · 1983 · 13:42') &&
  vm.runInContext('videosOutEl.innerHTML', sandbox).split('<b>Thriller</b>').length === 2 &&
  vm.runInContext('videosOutEl.innerHTML', sandbox).includes('▶ Prévia') &&
  vm.runInContext('videosOutEl.innerHTML', sandbox).includes('youtube.com/results?search_query=Thriller%20Michael%20Jackson') &&
  falas.some(f => /Achei 2 clipe\(s\) pra thriller michael jackson/.test(f)) &&
  log().some(e => /2 clipe\(s\) encontrado\(s\)/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('quero assistir billie jean');
check('"quero assistir X" também busca vídeo (não cai na busca geral)',
  vidUrl.includes('term=billie%20jean') &&
  falas.some(f => /Achei 2 clipe/.test(f)));
sandbox.fetch = () => syncThenTrad({ ok: true,
  json: () => syncThenTrad({ resultCount: 0, results: [] }) });
vm.runInContext('busy=false', sandbox);
say('procura clipe xyzzy inexistente');
check('vídeo sem resultado não inventa clipe e deixa o YouTube pronto',
  vm.runInContext('videosOutEl.innerHTML', sandbox).includes('Não achei nenhum clipe') &&
  vm.runInContext('videosOutEl.innerHTML', sandbox).includes('youtube.com/results?search_query=xyzzy') &&
  falas.some(f => /Não achei nenhum clipe com xyzzy/.test(f)) &&
  log().some(e => /nenhum clipe encontrado/.test(e.resultado)));
sandbox.fetch = () => { const rejeita = { then() { return rejeita; },
  catch(f) { f(new Error('rede')); return rejeita; } }; return rejeita; };
vm.runInContext('busy=false', sandbox);
say('procura vídeo michael jackson');
check('vídeo sem rede não inventa e deixa a busca pronta no YouTube',
  vm.runInContext('videosOutEl.innerHTML', sandbox).includes('Não consegui buscar o vídeo agora') &&
  vm.runInContext('videosOutEl.innerHTML', sandbox).includes('search_query=michael%20jackson'));
delete sandbox.fetch;

console.log('\n[mapas de verdade]');
let mapaUrl = '', mapaFetches = 0;
sandbox.fetch = url => { mapaUrl = url; mapaFetches++;
  return syncThenTrad({ ok: true,
  json: () => syncThenTrad([
    { name: 'Havan', display_name: 'Havan, Avenida Brasil, Anápolis, Goiás, Brasil',
      lat: '-16.328900', lon: '-48.953400' },
    { name: 'Havan', display_name: 'Havan, Avenida Brasil, Anápolis, Goiás, Brasil',
      lat: '-16.328900', lon: '-48.953400' },
    { name: '', display_name: 'Parque Ipiranga, Anápolis, Goiás, Brasil',
      lat: '-16.334000', lon: '-48.948000' }]) }); };
vm.runInContext('busy=false', sandbox);
say('onde fica a havan anápolis');
check('mapas busca lugar no OpenStreetMap (pt-BR), dedupe, mostra nome/endereço/rota e fala os principais',
  mapaUrl.includes('nominatim.openstreetmap.org/search?format=jsonv2') &&
  mapaUrl.includes('accept-language=pt-BR') &&
  mapaUrl.includes('q=havan%20an%C3%A1polis') &&
  vm.runInContext('mapasOutEl.innerHTML', sandbox).includes('<b>Havan</b>') &&
  vm.runInContext('mapasOutEl.innerHTML', sandbox).includes('Avenida Brasil, Anápolis') &&
  vm.runInContext('mapasOutEl.innerHTML', sandbox).split('<b>Havan</b>').length === 2 &&
  vm.runInContext('mapasOutEl.innerHTML', sandbox).includes('google.com/maps/dir//-16.328900,-48.953400') &&
  vm.runInContext('mapasOutEl.innerHTML', sandbox).includes('OpenStreetMap') &&
  falas.some(f => /Achei 2 lugar\(es\) pra havan anápolis/.test(f)) &&
  log().some(e => /2 lugar\(es\) encontrado\(s\) no OpenStreetMap/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('como chego na havan anápolis');
check('mesma busca de lugar vem do cache do aparelho, sem bater de novo no serviço',
  mapaFetches === 1 &&
  vm.runInContext('mapasOutEl.innerHTML', sandbox).includes('guardados neste aparelho') &&
  falas.some(f => /Rota pra havan anápolis/.test(f)));
sandbox.fetch = () => syncThenTrad({ ok: true, json: () => syncThenTrad([]) });
vm.runInContext('busy=false', sandbox);
say('procura lugar xyzzy inexistente');
check('lugar sem resultado não inventa endereço e deixa busca/rota prontas no mapa',
  vm.runInContext('mapasOutEl.innerHTML', sandbox).includes('Não achei') &&
  vm.runInContext('mapasOutEl.innerHTML', sandbox).includes('google.com/maps/search/xyzzy%20inexistente') &&
  falas.some(f => /Não achei xyzzy inexistente no OpenStreetMap/.test(f)) &&
  log().some(e => /nenhum lugar encontrado/.test(e.resultado)));
sandbox.fetch = () => { const rejeita = { then() { return rejeita; },
  catch(f) { f(new Error('rede')); return rejeita; } }; return rejeita; };
vm.runInContext('busy=false', sandbox);
say('onde fica o parque ipiranga');
check('mapas sem rede não inventa e deixa a busca pronta no mapa',
  vm.runInContext('mapasOutEl.innerHTML', sandbox).includes('Não consegui buscar o lugar agora') &&
  vm.runInContext('mapasOutEl.innerHTML', sandbox).includes('google.com/maps/dir//parque%20ipiranga'));
delete sandbox.fetch;

console.log('\n[fotos de verdade e seguras]');
// foto antiga (formato velho, sem nome/id) continua valendo, com nome dito
vm.runInContext("store.set('fotosCapturadas',[{data:'2026-12-30',img:'data:image/jpeg;base64,AAA'}])", sandbox);
check('fotos: foto antiga sem nome ganha nome pela data e id estável',
  vm.runInContext("fotosGuardadas()[0].nome", sandbox) === 'Foto de 2026-12-30' &&
  vm.runInContext("fotosGuardadas()[0].id", sandbox) ===
    vm.runInContext("fotosGuardadas()[0].id", sandbox));
vm.runInContext('busy=false', sandbox);
say('quantas fotos eu tenho');
check('fotos: "quantas fotos eu tenho" conta e diz a mais recente',
  falas.some(f => /Você tem 1 foto\(s\) guardada\(s\) aqui, 0 favorita\(s\)/.test(f)) &&
  vm.runInContext('fotosBodyEl.innerHTML', sandbox).includes('Foto de 2026-12-30'));
vm.runInContext('busy=false', sandbox);
say('marca a última foto como favorita');
check('fotos: favoritar a última foto por voz grava e registra',
  vm.runInContext("fotosGuardadas()[0].favorita", sandbox) === true &&
  log().some(e => /marcada como favorita/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('mostra minhas fotos favoritas');
check('fotos: filtro de favoritas mostra só favorita, com contagem',
  vm.runInContext('fotosBodyEl.innerHTML', sandbox).includes('Favoritas (1)') &&
  falas.some(f => /Aqui estão suas 1 foto\(s\) favorita\(s\)/.test(f)));
// apagar: duas etapas, foto só some na confirmação final
vm.runInContext('busy=false', sandbox);
say('apaga a última foto');
check('fotos: "apaga a última foto" abre confirmação reforçada etapa 1 e NÃO apaga ainda',
  vm.runInContext("fotosGuardadas().length", sandbox) === 1 &&
  vm.runInContext('fotosBodyEl.innerHTML', sandbox).includes('Etapa 1 de 2') &&
  vm.runInContext('fotosBodyEl.innerHTML', sandbox).includes('Foto de 2026-12-30') &&
  log().some(e => e.nivel === 'reforçada' && /aguardando conferência da lista/.test(e.resultado)));
vm.runInContext('avancaApagarFoto(); desenhaFotos()', sandbox);
check('fotos: conferir a lista leva à etapa 2, foto continua lá',
  vm.runInContext("fotosGuardadas().length", sandbox) === 1 &&
  vm.runInContext('fotosBodyEl.innerHTML', sandbox).includes('Etapa 2 de 2'));
vm.runInContext('avancaApagarFoto(); desenhaFotos()', sandbox);
check('fotos: só a confirmação final apaga, com registro reforçado',
  vm.runInContext("fotosGuardadas().length", sandbox) === 0 &&
  log().some(e => e.nivel === 'reforçada' && /apagada após confirmação reforçada/.test(e.resultado)));
// limite: nunca descarta a antiga em silêncio
vm.runInContext("store.set('fotosCapturadas',Array.from({length:FOTOS_LIMITE},(_,i)=>({id:'f'+i,nome:'Foto '+i,data:'2026-12-31',img:'data:,x'})))", sandbox);
check('fotos: no limite, foto nova é recusada e nenhuma antiga some',
  vm.runInContext("adicionarFoto({id:'nova',nome:'Nova',data:'2026-12-31',img:'data:,y'}).ok", sandbox) === false &&
  vm.runInContext("fotosGuardadas().length", sandbox) === vm.runInContext('FOTOS_LIMITE', sandbox) &&
  vm.runInContext("fotosGuardadas().some(f=>f.nome==='Foto 29')", sandbox) === true);
vm.runInContext("store.set('fotosCapturadas',[])", sandbox);
vm.runInContext('busy=false', sandbox);
say('apaga a última foto');
check('fotos: apagar sem foto guardada diz que não tem, sem inventar',
  falas.some(f => /Não tem foto guardada aqui para apagar/.test(f)));

console.log('\n[contatos: apagar com confirmação reforçada]');
// antes: Remover apagava num clique (livre, sem desfazer) e por voz caía
// no cartão genérico que não apaga nada.
vm.runInContext("store.set('contatos',[{nome:'Ana Souza',telefone:'62 99999-0000',email:'ana@exemplo.com'}," +
  "{nome:'Carlos Lima',telefone:'62 98888-1111',email:''}]);" +
  "DADOS.contatos=[{nome:'Sincronizado Teste',telefone:'62 97777-2222',email:'sinc@exemplo.com'}];busy=false", sandbox);
say('apaga o contato Ana');
check('contatos: "apaga o contato Ana" abre reforçada etapa 1 e NÃO apaga ainda',
  (stored('contatos') || []).length === 2 &&
  vm.runInContext('contatosBodyEl.innerHTML', sandbox).includes('Etapa 1 de 2') &&
  vm.runInContext('contatosBodyEl.innerHTML', sandbox).includes('Ana Souza') &&
  log().some(e => e.nivel === 'reforçada' && /aguardando conferência da lista: contato/.test(e.resultado)));
vm.runInContext("avancaApagarContato(); desenhaContatos('')", sandbox);
check('contatos: conferir o item leva à etapa 2, contato continua lá',
  (stored('contatos') || []).length === 2 &&
  vm.runInContext('contatosBodyEl.innerHTML', sandbox).includes('Etapa 2 de 2'));
vm.runInContext("cancelaApagarContato(); desenhaContatos('')", sandbox);
check('contatos: cancelar na etapa 2 mantém o contato e registra',
  (stored('contatos') || []).length === 2 &&
  log().some(e => e.nivel === 'reforçada' && /cancelado pelo usuário; contato mantido/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('remove contato Ana Souza');
vm.runInContext("avancaApagarContato(); avancaApagarContato(); desenhaContatos('')", sandbox);
check('contatos: só a confirmação final apaga, e só o contato conferido',
  (stored('contatos') || []).length === 1 &&
  (stored('contatos') || [])[0].nome === 'Carlos Lima' &&
  log().some(e => e.nivel === 'reforçada' && /apagado após confirmação reforçada/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('apaga o contato Sincronizado Teste');
check('contatos: sincronizado é só leitura, voz não apaga e explica',
  vm.runInContext('contatosTodos().some(c=>c.nome==="Sincronizado Teste")', sandbox) === true &&
  falas.some(f => /só leitura e eu não apago/.test(f)));
vm.runInContext("store.set('contatos',[{nome:'Ana Souza',telefone:'1',email:''}," +
  "{nome:'Ana Lima',telefone:'2',email:''}]);busy=false", sandbox);
say('apaga o contato Ana');
check('contatos: nome ambíguo não apaga nenhum e lista os nomes',
  (stored('contatos') || []).length === 2 &&
  falas.some(f => /mais de um contato com esse nome/.test(f)));
vm.runInContext('busy=false', sandbox);
say('apaga o contato Zé Ninguém');
check('contatos: contato inexistente responde sem inventar e sem apagar',
  (stored('contatos') || []).length === 2 &&
  falas.some(f => /Não achei contato com esse nome/.test(f)));
vm.runInContext("store.set('contatos',[]);DADOS.contatos=[];busy=false", sandbox);

console.log('\n[alarme: apagar reforçado; música/vídeo anotados: tirar com desfaz]');
// antes: alarme apagava num clique sem log e por voz caía no cartão
// genérico; Tirar de música/vídeo apagava num clique, sem log nem volta.
vm.runInContext("store.set('alarmes',[{hora:'07:00',rotulo:'acordar',avisadoEm:''}," +
  "{hora:'07:00',rotulo:'academia',avisadoEm:''}," +
  "{hora:'18:30',rotulo:'remédio',avisadoEm:''}]);busy=false", sandbox);
say('apaga o alarme das 7h');
check('alarme: hora ambígua não apaga nenhum e lista os dois',
  (stored('alarmes') || []).length === 3 &&
  falas.some(f => /mais de um alarme assim/.test(f)));
vm.runInContext('busy=false', sandbox);
say('apaga o alarme das 18h30');
check('alarme: "apaga o alarme das 18h30" abre reforçada etapa 1 e NÃO apaga ainda',
  (stored('alarmes') || []).length === 3 &&
  vm.runInContext('relogioBodyEl.innerHTML', sandbox).includes('Etapa 1 de 2') &&
  vm.runInContext('relogioBodyEl.innerHTML', sandbox).includes('18:30') &&
  log().some(e => e.nivel === 'reforçada' && /aguardando conferência da lista: alarme/.test(e.resultado)));
vm.runInContext("avancaApagarAlarme(); desenhaRelogio()", sandbox);
check('alarme: conferir o item leva à etapa 2, alarme continua lá',
  (stored('alarmes') || []).length === 3 &&
  vm.runInContext('relogioBodyEl.innerHTML', sandbox).includes('Etapa 2 de 2'));
vm.runInContext("cancelaApagarAlarme(); desenhaRelogio()", sandbox);
check('alarme: cancelar na etapa 2 mantém o alarme e registra',
  (stored('alarmes') || []).length === 3 &&
  log().some(e => e.nivel === 'reforçada' && /cancelado pelo usuário; alarme mantido/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('cancela o alarme de remédio');
vm.runInContext("avancaApagarAlarme(); avancaApagarAlarme(); desenhaRelogio()", sandbox);
check('alarme: só a confirmação final apaga, e só o alarme conferido',
  (stored('alarmes') || []).length === 2 &&
  (stored('alarmes') || []).every(a => a.hora === '07:00') &&
  log().some(e => e.nivel === 'reforçada' && /alarme das 18:30 apagado após confirmação reforçada/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('apaga o alarme das 23h');
check('alarme: inexistente responde sem inventar e sem apagar',
  (stored('alarmes') || []).length === 2 &&
  falas.some(f => /Não achei esse alarme/.test(f)));
vm.runInContext("store.set('alarmes',[]);store.set('musicas',['Faixa Um — Artista A','Faixa Dois — Artista B']);" +
  "store.set('videosAnotados',['Clipe X — Banda']);busy=false", sandbox);
say('tira a música Faixa Um da lista');
check('música: tirar da lista por voz tira só o item, registra e avisa do desfaz',
  (stored('musicas') || []).length === 1 &&
  (stored('musicas') || [])[0] === 'Faixa Dois — Artista B' &&
  log().some(e => e.nivel === 'livre' && /música tirado da lista/.test(e.resultado)) &&
  falas.some(f => /Se foi sem querer, diz "desfaz"/.test(f)));
vm.runInContext('busy=false', sandbox);
say('desfaz');
check('música: "desfaz" traz a música anotada de volta',
  (stored('musicas') || []).length === 2 &&
  falas.some(f => /Desfeito: remover música anotada/.test(f)));
vm.runInContext('busy=false', sandbox);
say('tira o vídeo Clipe X da lista');
check('vídeo: tirar da lista por voz tira o item anotado',
  (stored('videosAnotados') || []).length === 0 &&
  log().some(e => e.nivel === 'livre' && /vídeo tirado da lista/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('tira a música Nada da lista');
check('música: item fora da lista responde sem inventar e sem tirar nada',
  (stored('musicas') || []).length === 2 &&
  falas.some(f => /Não achei "nada" na sua lista de músicas/.test(f)));
vm.runInContext("store.set('musicas',[]);store.set('videosAnotados',[]);busy=false", sandbox);

// "Já peguei" da lista de compras: nível livre, mas com log e volta (antes
// tirava em silêncio, sem registro)
vm.runInContext("store.set('compras',['leite','ovos']);busy=false", sandbox);
check('compras: "já peguei" tira só o item e registra no log',
  vm.runInContext('tiraItemCompras(0)', sandbox) === 'leite' &&
  JSON.stringify(stored('compras')) === '["ovos"]' &&
  log().some(e => e.nivel === 'livre' && /já peguei: leite/.test(e.comando) &&
    /volta com "desfaz"/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('desfaz');
check('compras: "desfaz" traz o item do "já peguei" de volta',
  (stored('compras') || []).includes('leite'));
check('compras: índice fora da lista não tira nada nem inventa',
  vm.runInContext('tiraItemCompras(99)', sandbox) === null &&
  (stored('compras') || []).length === 2);
vm.runInContext("store.set('compras',[]);busy=false", sandbox);

// Gravador: lista de anotações com limite de 30 sem descartar em silêncio
// (antes a mais antiga sumia sem aviso nem volta)
vm.runInContext("store.set('gravacoes',Array.from({length:30},(_,i)=>" +
  "({nome:'Gravação antiga '+(30-i),data:'2026-12-01'})));busy=false", sandbox);
const descartada = vm.runInContext("guardaGravacaoAnotada('Gravação nova')", sandbox);
check('gravador: ao encher, nomeia a anotação que saiu e mantém 30',
  descartada && descartada.nome === 'Gravação antiga 1' &&
  (stored('gravacoes') || []).length === 30 &&
  stored('gravacoes')[0].nome === 'Gravação nova' &&
  !(stored('gravacoes') || []).some(g => g.nome === 'Gravação antiga 1'));
vm.runInContext('busy=false', sandbox);
say('desfaz');
check('gravador: "desfaz" traz a anotação antiga de volta',
  (stored('gravacoes') || []).some(g => g.nome === 'Gravação antiga 1') &&
  !(stored('gravacoes') || []).some(g => g.nome === 'Gravação nova'));
vm.runInContext("store.set('gravacoes',[{nome:'Gravação única',data:'2026-12-31'}]);busy=false", sandbox);
check('gravador: sem encher, nada é descartado',
  vm.runInContext("guardaGravacaoAnotada('Gravação dois')", sandbox) === null &&
  (stored('gravacoes') || []).length === 2);
say('abre o gravador');
check('gravador: janela mostra quantas anotações de 30 e o limite honesto',
  APPS().gravador.el.querySelector('.app-body').innerHTML.includes('2 de 30') &&
  APPS().gravador.el.querySelector('.app-body').innerHTML.includes('volta com "desfaz"'));
vm.runInContext("store.set('gravacoes',[]);busy=false", sandbox);


// Latência medida de verdade: comando reconhecido -> início da resposta
vm.runInContext("store.set('latencias',[]);busy=false", sandbox);
say('zera a latência');
check('latência: zerar limpa as medições (a própria resposta não entra)',
  (stored('latencias') || []).length === 0);
say('como está a latência');
check('latência: sem medição, responde sem inventar número',
  falas.some(f => f.includes('Ainda não medi')) &&
  lastCard().innerHTML.includes('Nenhuma medição'));
say('que horas são');
check('latência: comando comum gera medição automática (só o número)',
  (stored('latencias') || []).length >= 1 &&
  typeof stored('latencias')[0].ms === 'number' &&
  !('comando' in stored('latencias')[0]));
vm.runInContext("store.set('latencias',[{ms:200},{ms:400},{ms:900}]);busy=false", sandbox);
say('como está a latência');
check('latência: mostra última, média e pior das medições reais',
  lastCard().innerHTML.includes('900 ms') &&
  lastCard().innerHTML.includes('500 ms') &&
  falas.some(f => f.includes('Média das últimas 3')));
check('latência: limite honesto no cartão (não inclui transcrição)',
  lastCard().innerHTML.includes('transcrevendo'));
say('ajuda');
check('latência: ajuda ensina o comando',
  lastCard().innerHTML.includes('Como está a latência?'));
vm.runInContext("store.set('latencias',[]);busy=false", sandbox);

// Latência 02/01/2027: Pedro pediu delay a quase zero entre reconhecer e
// responder. Sem espera artificial, comando claro executa no parcial e
// a medição quebra por trechos.
check('latência: nenhuma espera artificial de pensar (0 ms)',
  vm.runInContext('TEMPO_PENSAR_MS', sandbox) === 0);
check('latência: comando claro é reconhecido no parcial',
  vm.runInContext("comandoClaroNoParcial('que horas são')", sandbox) === true &&
  vm.runInContext("comandoClaroNoParcial('Dot, como tá meu dia')", sandbox) === true);
check('latência: parcial que ainda pode ganhar complemento espera o final',
  vm.runInContext("comandoClaroNoParcial('agenda reunião com a Ana')", sandbox) === false &&
  vm.runInContext("comandoClaroNoParcial('resume meus e-mails do banco')", sandbox) === false);
vm.runInContext("store.set('latencias',[]);busy=false;voiceOn=true;escutaEstado='ouvindo'", sandbox);
const horasAntes = falas.filter(f => f.includes('Agora são')).length;
falaParcial('que horas são');
check('latência: comando claro executa no parcial, sem esperar o final',
  falas.filter(f => f.includes('Agora são')).length === horasAntes + 1);
const rFinalDup = recognitions[recognitions.length - 1];
const resDup = [{ transcript: 'que horas são' }]; resDup.isFinal = true;
rFinalDup.onresult({ results: [resDup] });
check('latência: final igual ao parcial executado não executa duas vezes',
  falas.filter(f => f.includes('Agora são')).length === horasAntes + 1);
const medTrechos = (stored('latencias') || []).slice(-1)[0] || {};
check('latência: medição guarda trechos (decisão e espera do final), sem o comando',
  typeof (medTrechos.trechos || {}).decisao === 'number' &&
  medTrechos.trechos.esperaFinal === 0 && !('comando' in medTrechos));
vm.runInContext("store.set('latencias',[{ms:300,trechos:{esperaFinal:800,decisao:300,audio:450}},{ms:100,trechos:{esperaFinal:0,decisao:100,audio:150}}]);busy=false", sandbox);
say('como está a latência');
check('latência: cartão mostra a média por trecho',
  lastCard().innerHTML.includes('Espera do reconhecimento final') &&
  lastCard().innerHTML.includes('400 ms') &&
  lastCard().innerHTML.includes('Síntese até o áudio sair') &&
  lastCard().innerHTML.includes('300 ms'));
vm.runInContext("store.set('latencias',[]);busy=false", sandbox);


// Diagnóstico: contagens e idade dos dados, sem expor dado pessoal
say('diagnóstico');
check('diagnóstico: diz que está com dados de teste na casca pública',
  falas.some(f => f.includes('dados de teste')) &&
  lastCard().innerHTML.includes('Diagnóstico do Dot AR'));
check('diagnóstico: mostra contagens e aplicativos, sem título pessoal',
  /Agenda · e-mails · documentos · contatos/.test(lastCard().innerHTML) &&
  lastCard().innerHTML.includes('Aplicativos') &&
  !lastCard().innerHTML.includes('Gran Veneza'));
check('diagnóstico: entra no log auditável',
  (stored('log') || []).some(e => String(e.resultado || e.acao || '').includes('diagnóstico') ||
    JSON.stringify(e).includes('diagnóstico')));
say('ajuda');
check('diagnóstico: ajuda ensina o comando',
  lastCard().innerHTML.includes('Diagnóstico'));


// Backup: exportar/restaurar o que foi criado no aparelho, sem tocar
// na camada sincronizada nem no log; restaurar é reforçada em 2 etapas
vm.runInContext("store.set('notas',['nota do backup']);store.set('compras',['arroz']);busy=false", sandbox);
const bk = vm.runInContext('montaBackup()', sandbox);
check('backup: monta com tipo/versão e só categorias do aparelho',
  bk.tipo === 'backup' && bk.versao === 1 &&
  bk.dados.notas.includes('nota do backup') &&
  !('log' in bk.dados) && !('agenda' in bk.dados) && !('emails' in bk.dados));
say('faz backup');
check('backup: "faz backup" pede confirmação antes de gerar legível',
  lastCard().innerHTML.includes('Backup legível — confirma antes') &&
  lastCard().innerHTML.includes('Notas') &&
  lastCard().innerHTML.includes('Nada foi gerado ainda') &&
  lastCard().innerHTML.includes('Fazer backup cifrado (recomendado)') &&
  !JSON.stringify(stored('log')).includes('backup legível gerado'));
vm.runInContext('cancelaBackupLegivel();busy=false', sandbox);
check('backup: cancelar o legível não gera nada e registra',
  JSON.stringify(stored('log')).includes('backup legível cancelado') &&
  falas.some(f => f.includes('Nenhum arquivo legível foi gerado')));
say('faz backup legível');
vm.runInContext('confirmaBackupLegivel();busy=false', sandbox);
check('backup: confirmar gera o legível e entra no log',
  lastCard().innerHTML.includes('Backup do Dot AR') &&
  JSON.stringify(stored('log')).includes('backup legível gerado após confirmação'));
const bkTexto = vm.runInContext('JSON.stringify(montaBackup())', sandbox);
vm.runInContext("store.set('notas',['nota nova']);busy=false", sandbox);
vm.runInContext('processaTextoBackup(' + JSON.stringify(bkTexto) + ",'restaura o backup')", sandbox);
check('backup: ler o arquivo não restaura nada antes de confirmar',
  stored('notas').includes('nota nova') &&
  lastCard().innerHTML.includes('etapa 1 de 2'));
vm.runInContext('bkCancelar(1)', sandbox);
check('backup: cancelar na etapa 1 mantém os dados atuais',
  stored('notas').includes('nota nova') &&
  JSON.stringify(stored('log')).includes('cancelado na etapa 1'));
vm.runInContext('processaTextoBackup(' + JSON.stringify(bkTexto) + ",'restaura o backup');bkEtapa2()", sandbox);
check('backup: etapa 2 pede "Confirmar mesmo assim" e ainda não restaurou',
  lastCard().innerHTML.includes('Confirmar mesmo assim') &&
  stored('notas').includes('nota nova'));
vm.runInContext('bkConfirmar()', sandbox);
check('backup: confirmar restaura as listas do arquivo',
  stored('notas').includes('nota do backup') &&
  !stored('notas').includes('nota nova') &&
  JSON.stringify(stored('log')).includes('restaurado:'));
say('desfaz');
check('backup: lista restaurada volta com "desfaz"',
  stored('notas').includes('nota nova'));
vm.runInContext('busy=false', sandbox);
vm.runInContext("processaTextoBackup('{\"tipo\":\"outro\"}','restaura o backup')", sandbox);
check('backup: arquivo que não é backup é recusado sem mudar nada',
  stored('notas').includes('nota nova') &&
  falas.some(f => f.includes('Não restaurei nada')));
const bkSujo = vm.runInContext("validaBackup({tipo:'backup',dados:{notas:['ok'],agenda:[{titulo:'x'}],compras:'não é lista',config:{tema:'claro'}}})", sandbox);
check('backup: validação ignora categoria desconhecida e tipo errado',
  bkSujo.ok && bkSujo.dados.notas[0] === 'ok' &&
  !('agenda' in bkSujo.dados) && !('compras' in bkSujo.dados) &&
  bkSujo.ignoradas === 2);
say('ajuda');
check('backup: ajuda ensina os comandos',
  lastCard().innerHTML.includes('Faz backup cifrado / restaura o backup'));
vm.runInContext("store.set('notas',[]);store.set('compras',[]);busy=false", sandbox);


console.log('\n[resumo dos testes — validação agregada]');
// 2 registros controlados: médias e tarefa mais fraca conferíveis à mão
const mkTeste = (concluidas, sus, tempo, extras, tarefas) =>
  ({ data: 'teste', concluidas, sus, tempoTotalSegundos: tempo, tentativasExtras: extras, tarefas });
const tarefasBase = (fracaConcluiu) => [
  { tarefa: 'Como tá meu dia', concluiu: true, segundos: 10, tentativas: 1 },
  { tarefa: 'Preparar reunião', concluiu: fracaConcluiu, segundos: 30, tentativas: 2 }];
vm.runInContext('store.set("testes",' + JSON.stringify([
  mkTeste(9, 100, 90, 1, tarefasBase(false)),
  mkTeste(7, 60, 110, 3, tarefasBase(false))]) + ');busy=false', sandbox);
say('resumo dos testes');
check('resumo: conta os testes e tira as médias',
  lastCard().innerHTML.includes('Resumo dos testes de validação') &&
  lastCard().innerHTML.includes('8 de 10') &&
  lastCard().innerHTML.includes('>80<') &&
  lastCard().innerHTML.includes('100s'));
check('resumo: tarefa mais fraca é a que ninguém concluiu',
  lastCard().innerHTML.includes('Tarefa mais fraca') &&
  lastCard().innerHTML.includes('Preparar reunião — 0% de conclusão'));
check('resumo: amostra pequena não vira veredito',
  lastCard().innerHTML.includes('Amostra ainda pequena') &&
  falas.some(f => f.includes('critério só vale com 5 ou mais')));
check('resumo: entra no log auditável',
  JSON.stringify(stored('log')).includes('resumo dos testes'));
// 5 registros bons: critério de leitura do roteiro é aplicado
vm.runInContext('store.set("testes",' + JSON.stringify(
  Array.from({ length: 5 }, () => mkTeste(9, 80, 90, 1, tarefasBase(true)))) + ');busy=false', sandbox);
say('resultados dos testes');
check('resumo: com 5+ testadores aplica o critério (sinal verde)',
  lastCard().innerHTML.includes('sinal verde') &&
  !lastCard().innerHTML.includes('Amostra ainda pequena'));
// sem nenhum registro: responde sem inventar média
vm.runInContext('store.set("testes",[]);busy=false', sandbox);
say('resumo dos testes');
check('resumo: sem teste salvo, orienta começar sem inventar',
  falas.some(f => f.includes('Nenhum teste feito ainda')));
say('ajuda');
check('resumo: ajuda ensina o comando',
  lastCard().innerHTML.includes('resumo dos testes'));
vm.runInContext('busy=false', sandbox);



console.log('\n[modo teste — cronômetro para na confirmação]');
// Tarefas com confirmação (agendar, rascunhar) só concluem no toque de
// confirmar/aprovar; cancelar/descartar mantém a tarefa aberta.
const testeEstado=()=>vm.runInContext(
  'testeAtual?{indice:testeAtual.indice,aguardando:testeAtual.aguardandoConfirmacao,resultados:testeAtual.resultados.length}:null',sandbox);
vm.runInContext('store.set("testes",[]);busy=false',sandbox);
// confirmação velha depois de pular não avança o teste
say('começar teste');
say('como tá meu dia');
say('agenda reunião com a Ana amanhã às 10h');
const cardAgendaVelha=lastCard();
check('teste: comando de agendar não conclui a tarefa sozinho',
  testeEstado().indice===1 && testeEstado().aguardando==='agenda' &&
  testeEstado().resultados===1);
say('pular tarefa');
cardAgendaVelha.querySelector('#evOk').onclick();
check('teste: confirmar cartão velho após pular não avança',
  testeEstado().indice===2 && testeEstado().aguardando===null);
say('cancelar teste');
// fluxo completo: cancelar/descartar mantém aberta, confirmar conclui
say('começar teste');
say('como tá meu dia');
say('agenda reunião com a Ana amanhã às 10h');
lastCard().querySelector('#evNo').onclick();
check('teste: cancelar agendamento mantém a tarefa aberta',
  testeEstado().indice===1 && testeEstado().aguardando===null &&
  lastCard().innerHTML.includes('tarefa continua aberta'));
say('agenda reunião com a Ana amanhã às 10h');
lastCard().querySelector('#evOk').onclick();
check('teste: confirmar agendamento conclui e avança',
  testeEstado().indice===2 && lastCard().innerHTML.includes('tarefa 3 de 10'));
say('resume meus e-mails');
say('responde o e-mail do Marcelo que aceito e mando sexta');
check('teste: comando de responder não conclui a tarefa sozinho',
  testeEstado().indice===3 && testeEstado().aguardando==='rascunho');
lastCard().querySelector('#rpNo').onclick();
check('teste: descartar rascunho mantém a tarefa aberta',
  testeEstado().indice===3 && testeEstado().aguardando===null);
say('responde o e-mail do Marcelo que aceito e mando sexta');
lastCard().querySelector('#rpOk').onclick();
check('teste: aprovar rascunho conclui e avança',
  testeEstado().indice===4 && lastCard().innerHTML.includes('tarefa 5 de 10'));
for(let i=0;i<6;i++) say('pular tarefa');
const cardSus2=cards.children.find(c=>c.innerHTML.includes('satisfação 1 de 10'));
for(let i=0;i<10;i++) cardSus2.querySelector('#sus'+(i%2===0?5:1)).onclick();
const registro2=(stored('testes')||[]).slice(-1)[0]||{};
check('teste: registro conta só as 4 tarefas confirmadas/concluídas',
  registro2.concluidas===4, JSON.stringify(registro2.concluidas));
check('teste: cancelar e refazer conta tentativa extra nas tarefas 2 e 4',
  (registro2.tarefas||[]).filter(r=>['Agendar reunião','Rascunhar resposta'].includes(r.tarefa))
    .every(r=>r.concluiu&&r.tentativas===2),
  JSON.stringify(registro2.tarefas));
vm.runInContext('busy=false', sandbox);



// Nome de quem usa (01/01/2027): casca pública não presume "Pedro" —
// testador profissional não pode ser chamado pelo nome errado.
console.log('\n[nome de quem usa]');
check('nome: sem nome guardado, vocativo vazio e log fala "usuário"',
  vm.runInContext("voc()===''&&agente()==='pelo usuário'&&quem()==='o usuário'", sandbox));
const falasAntesNome=falas.length;
say('que horas são');
check('nome: resposta sem nome não chama ninguém de Pedro',
  falas.slice(falasAntesNome).some(f=>/^Agora são \d{2}:\d{2}\.$/.test(f)));
say('meu nome é Ana');
check('nome: "meu nome é Ana" guarda no aparelho e cumprimenta pelo nome',
  stored('nomeUsuario')==='Ana' && falas.some(f=>f==='Prazer, Ana.'));
const falasAntesAna=falas.length;
say('que horas são');
check('nome: respostas seguintes usam o nome guardado',
  falas.slice(falasAntesAna).some(f=>/^Agora são \d{2}:\d{2}, Ana\.$/.test(f)));
say('qual é meu nome');
check('nome: "qual é meu nome" responde o nome em uso',
  falas.some(f=>f.startsWith('Te chamo de Ana.')));
check('nome: backup inclui o nome guardado',
  vm.runInContext("montaBackup().dados.nomeUsuario", sandbox)==='Ana');
say('esquece meu nome');
check('nome: "esquece meu nome" limpa e volta ao vocativo vazio',
  stored('nomeUsuario')==='' && vm.runInContext("voc()", sandbox)==='');
storage.delete('dotar-nomeUsuario');
check('nome: camada privada (versão pessoal) fornece o nome',
  vm.runInContext("(()=>{window.DOTAR_DADOS={nomeUsuario:'Pedro'};const v=voc();delete window.DOTAR_DADOS;return v})()", sandbox)===', Pedro');
vm.runInContext("store.set('nomeUsuario','')", sandbox);
check('nome: nome esquecido de propósito vence a camada privada',
  vm.runInContext("(()=>{window.DOTAR_DADOS={nomeUsuario:'Pedro'};const v=voc();delete window.DOTAR_DADOS;return v})()", sandbox)==='');
vm.runInContext('busy=false', sandbox);


console.log('\n[modo teste — código anônimo do testador]');
// Sem código falado: próximo T livre; com código: respeita o pedido.
// Registro, cartão final, último teste e resumo carregam o código —
// rastreável entre 5–10 testadores sem guardar nome de ninguém.
vm.runInContext('store.set("testes",[{codigoTestador:"T1",data:"x",concluidas:8,sus:70,tempoTotalSegundos:100,tentativasExtras:1,tarefas:[]}]);busy=false',sandbox);
check('código: próximo livre pula o T1 já usado',
  vm.runInContext('proximoCodigoTestador()',sandbox)==='T2');
check('código: pedido falado é entendido nas formas comuns',
  vm.runInContext('codigoTestadorPedido("começar teste t3")',sandbox)==='T3' &&
  vm.runInContext('codigoTestadorPedido("começar teste do testador 4")',sandbox)==='T4' &&
  vm.runInContext('codigoTestadorPedido("começar teste")',sandbox)===null);
say('começar teste T7');
check('código: início anuncia o código pedido',
  falas.some(f=>f.includes('Teste iniciado, código T7')));
for(let i=0;i<10;i++) say('pular tarefa');
const cardSus3=cards.children.find(c=>c.innerHTML.includes('satisfação 1 de 10'));
for(let i=0;i<10;i++) cardSus3.querySelector('#sus'+(i%2===0?5:1)).onclick();
const registro3=(stored('testes')||[]).slice(-1)[0]||{};
check('código: registro salvo carrega o código, sem nome',
  registro3.codigoTestador==='T7' && !('nome' in registro3) &&
  cardSus3.innerHTML.includes('testador T7'));
say('resultado do teste');
check('código: último teste mostra o código',
  lastCard().innerHTML.includes('Último teste (T7)'));
say('resumo dos testes');
check('código: resumo lista cada testador pelo código',
  lastCard().innerHTML.includes('Testador T1') &&
  lastCard().innerHTML.includes('Testador T7'));
check('código: log registra início e conclusão com o código',
  JSON.stringify(stored('log')).includes('testador T7'));
vm.runInContext('store.set("testes",[]);busy=false',sandbox);

console.log('\n[registros de teste em arquivo — exportar/importar]');
// Juntar testadores de aparelhos diferentes: exporta arquivo só com os
// registros; importa mesclando sem duplicar e sem misturar código T.
vm.runInContext('store.set("testes",[]);busy=false',sandbox);
say('exporta os testes');
check('arquivo: exportar sem registro responde sem inventar arquivo',
  falas.some(f=>f.includes('não tenho registro pra exportar')));
const regT1={codigoTestador:'T1',data:'01/01/2027, 10:00:00',concluidas:8,sus:70,tempoTotalSegundos:100,tentativasExtras:1,tarefas:[]};
vm.runInContext('store.set("testes",'+JSON.stringify([regT1])+');busy=false',sandbox);
say('exporta os testes');
check('arquivo: exportar mostra os registros e entra no log',
  lastCard().innerHTML.includes('Registros de teste exportados') &&
  lastCard().innerHTML.includes('Testador T1') &&
  JSON.stringify(stored('log')).includes('registro(s) de teste exportado'));
const arquivoOutroAparelho=JSON.stringify({app:'Dot AR',tipo:'testes-validacao',versao:1,registros:[
 regT1, // igual ao daqui: não duplica
 {codigoTestador:'T1',data:'01/01/2027, 11:00:00',concluidas:9,sus:80,tempoTotalSegundos:90,tentativasExtras:0,tarefas:[]}, // T1 de outro aparelho
 {data:'01/01/2027, 12:00:00',concluidas:7,sus:60,tempoTotalSegundos:110,tentativasExtras:2,tarefas:[]}, // sem código
 {concluidas:99,sus:500,tarefas:[]}]}); // inválido
vm.runInContext('processaTextoTestes('+JSON.stringify(arquivoOutroAparelho)+',"importa os testes");busy=false',sandbox);
check('arquivo: importar mostra o que é novo antes de gravar',
  lastCard().innerHTML.includes('Importar registros de teste') &&
  lastCard().innerHTML.includes('Confirmar importação') &&
  (stored('testes')||[]).length===1);
check('arquivo: código repetido de outro aparelho ganha código novo',
  lastCard().innerHTML.includes('já existia aqui por outro registro: entrou como T2') &&
  lastCard().innerHTML.includes('Testador T3'));
vm.runInContext('tiConfirmar();busy=false',sandbox);
check('arquivo: confirmar junta sem duplicar (1 + 2 novos = 3)',
  (stored('testes')||[]).length===3 &&
  (stored('testes')||[]).map(r=>r.codigoTestador).join(',')==='T1,T2,T3');
say('desfaz');
check('arquivo: importação errada volta com desfaz',
  (stored('testes')||[]).length===1);
say('refaz');
check('arquivo: refaz reaplica a importação',
  (stored('testes')||[]).length===3);
vm.runInContext('processaTextoTestes('+JSON.stringify(arquivoOutroAparelho)+',"importa os testes");busy=false',sandbox);
check('arquivo: importar o mesmo arquivo de novo não duplica nada',
  falas.some(f=>f.includes('não há registro novo pra importar')) &&
  (stored('testes')||[]).length===3);
vm.runInContext('processaTextoTestes(JSON.stringify({registros:[{codigoTestador:"T9",data:"x",concluidas:5,sus:50,tarefas:[]}]}),"importa os testes");busy=false',sandbox);
vm.runInContext('tiCancelar();busy=false',sandbox);
check('arquivo: cancelar a importação não grava nada',
  (stored('testes')||[]).length===3 &&
  falas.some(f=>f.includes('Nada foi importado')));
vm.runInContext('processaTextoTestes("{\\"foo\\":1}","importa os testes");busy=false',sandbox);
check('arquivo: arquivo sem registros é recusado sem alterar nada',
  falas.some(f=>f.includes('esse arquivo não tem registros de teste')) &&
  (stored('testes')||[]).length===3);
check('arquivo: backup também serve de fonte de registros',
  vm.runInContext('extraiRegistrosTestes({tipo:"backup",dados:{testes:[{concluidas:1,sus:10}]}}).length',sandbox)===1);
say('resumo dos testes');
check('arquivo: resumo agrega os testadores juntados',
  lastCard().innerHTML.includes('Testador T2') &&
  lastCard().innerHTML.includes('Baixar registros'));
say('ajuda');
check('arquivo: ajuda ensina exportar/importar',
  lastCard().innerHTML.includes('Exporta os testes / importa os testes'));
vm.runInContext('store.set("testes",[]);busy=false',sandbox);

console.log('\n[tempo no computador — comparação DOTAR x tradicional]');
// Requisitos §7: o tempo da parte tradicional fica no registro do mesmo
// testador (código anônimo) e o resumo compara só quem tem os dois tempos.
const regDesk1={codigoTestador:'T1',data:'01/01/2027, 10:00:00',concluidas:8,sus:70,tempoTotalSegundos:100,tentativasExtras:1,tarefas:[]};
const regDesk2={codigoTestador:'T2',data:'01/01/2027, 11:00:00',concluidas:9,sus:80,tempoTotalSegundos:200,tentativasExtras:3,tarefas:[]};
vm.runInContext('store.set("testes",'+JSON.stringify([regDesk1,regDesk2])+');busy=false',sandbox);
say('resumo dos testes');
check('computador: resumo sem registro tradicional ensina o comando',
  lastCard().innerHTML.includes('Comparação com o computador ainda sem registro') &&
  lastCard().innerHTML.includes('tempo no computador do T1 foi 12 minutos'));
say('tempo no computador foi 12 minutos');
check('computador: sem código não registra em ninguém',
  falas.some(f=>f.includes('De qual testador é esse resultado no computador')) &&
  !(stored('testes')[0].desktop) && !(stored('testes')[1].desktop));
say('tempo no computador do T9 foi 12 minutos');
check('computador: código sem registro não inventa testador',
  falas.some(f=>f.includes('Não achei teste do T9')) &&
  (stored('testes')||[]).length===2);
say('tempo no computador do T1');
check('computador: sem tempo nem conclusão pede o resultado e não grava',
  falas.some(f=>f.includes('O que o T1 fez no computador')) &&
  !(stored('testes')[0].desktop));
say('tempo no computador do T1 foi 5 minutos com 4 erros');
check('computador: registra tempo/erros no testador certo, 10 tarefas assumidas e avisadas',
  stored('testes')[0].desktop.tempoSegundos===300 &&
  stored('testes')[0].desktop.erros===4 &&
  stored('testes')[0].desktop.tarefas===10 &&
  falas.some(f=>f.includes('contei as mesmas 10')) &&
  !(stored('testes')[1].desktop));
say('no computador o T2 levou 2 minutos e 30 segundos em 3 tarefas');
check('computador: minutos+segundos e nº de tarefas entendidos',
  stored('testes')[1].desktop.tempoSegundos===150 &&
  stored('testes')[1].desktop.tarefas===3 &&
  stored('testes')[1].desktop.erros===null);
say('resumo dos testes');
check('computador: resumo compara por tarefa só quem tem os dois tempos',
  lastCard().innerHTML.includes('Dot AR × computador') &&
  lastCard().innerHTML.includes('2 testador(es) com os dois') &&
  lastCard().innerHTML.includes('computador 300s'));
// Dot: (100/10 + 200/10)/2 = 15s/tarefa; computador: (300/10 + 150/3)/2 = 40s/tarefa
check('computador: médias pareadas por tarefa certas (15s x 40s)',
  lastCard().innerHTML.includes('15s × 40s') &&
  falas.some(f=>f.includes('15s por tarefa contra 40s no jeito tradicional')));
say('resultado do teste');
check('computador: último teste mostra o tempo tradicional',
  lastCard().innerHTML.includes('No computador (jeito tradicional)') &&
  lastCard().innerHTML.includes('150s em 3 tarefa(s)'));
check('computador: exportar/importar preserva o campo, inválido vira nulo',
  vm.runInContext('normalizaRegistroTeste({concluidas:5,sus:50,desktop:{tempoSegundos:300,erros:2,tarefas:3}}).desktop.tempoSegundos',sandbox)===300 &&
  vm.runInContext('normalizaRegistroTeste({concluidas:5,sus:50,desktop:{tempoSegundos:-1}}).desktop',sandbox)===null);
say('tempo no computador do T1 foi 6 minutos');
check('computador: registrar de novo corrige o tempo',
  stored('testes')[0].desktop.tempoSegundos===360);
say('desfaz');
check('computador: correção volta com desfaz',
  stored('testes')[0].desktop.tempoSegundos===300);
say('no computador o T1 concluiu 7 de 10 tarefas');
check('computador: só a conclusão registra e preserva o tempo já gravado',
  stored('testes')[0].desktop.concluidas===7 &&
  stored('testes')[0].desktop.tarefas===10 &&
  stored('testes')[0].desktop.tempoSegundos===300);
say('tempo no computador do T1 foi 6 minutos');
check('computador: corrigir o tempo preserva a conclusão registrada',
  stored('testes')[0].desktop.tempoSegundos===360 &&
  stored('testes')[0].desktop.concluidas===7);
say('desfaz');
check('computador: desfaz volta tempo e mantém a conclusão',
  stored('testes')[0].desktop.tempoSegundos===300 &&
  stored('testes')[0].desktop.concluidas===7);
say('no computador o T2 concluiu duas tarefas');
check('computador: conclusão por extenso usa o total já registrado (3 tarefas)',
  stored('testes')[1].desktop.concluidas===2 &&
  stored('testes')[1].desktop.tarefas===3 &&
  stored('testes')[1].desktop.tempoSegundos===150);
say('resumo dos testes');
// Dot: (80% + 90%)/2 = 85%; computador: (70% + 67%)/2 = 68%
check('computador: resumo compara conclusão pareada em % (85% x 68%)',
  lastCard().innerHTML.includes('Conclusão média (Dot AR × computador') &&
  lastCard().innerHTML.includes('85% × 68%') &&
  lastCard().innerHTML.includes('concluiu 7/10 no computador') &&
  falas.some(f=>f.includes('85% contra 68% no computador')));
say('no computador o T1 concluiu 9 de 3 tarefas');
check('computador: conclusão maior que o total não registra nada',
  falas.some(f=>f.includes('não fecha')) &&
  stored('testes')[0].desktop.concluidas===7 &&
  stored('testes')[0].desktop.tarefas===10);
say('resultado do teste');
check('computador: último teste mostra a conclusão tradicional',
  lastCard().innerHTML.includes('2/3 concluída(s)'));
check('computador: exportar/importar preserva conclusão sem tempo, inválida cai fora',
  vm.runInContext('normalizaRegistroTeste({concluidas:5,sus:50,desktop:{concluidas:2,tarefas:3}}).desktop.concluidas',sandbox)===2 &&
  vm.runInContext('normalizaRegistroTeste({concluidas:5,sus:50,desktop:{concluidas:2,tarefas:3}}).desktop.tempoSegundos',sandbox)===null &&
  vm.runInContext('normalizaRegistroTeste({concluidas:5,sus:50,desktop:{concluidas:9,tarefas:3}}).desktop',sandbox)===null);
say('ajuda');
check('computador: ajuda ensina tempo e conclusão',
  lastCard().innerHTML.includes('Tempo no computador do T1 foi 12 minutos, concluiu 8 de 10 tarefas'));
vm.runInContext('store.set("testes",[]);busy=false',sandbox);


console.log('\n[modo teste — ordem contrabalanceada das tarefas]');
// Ordem fixa confundiria tarefa com posição (frieza no começo,
// aprendizagem/cansaço no fim). Rotação pelo código: T1 normal,
// T2 começa na 2ª e gira, T11 volta ao normal; ordem e posição
// ficam no registro e sobrevivem a exportar/importar.
check('ordem: T1 normal, T2 gira, T11 volta, código inválido não quebra',
  vm.runInContext("ordemTarefasTeste('T1').join(',')",sandbox)==='0,1,2,3,4,5,6,7,8,9' &&
  vm.runInContext("ordemTarefasTeste('T2').join(',')",sandbox)==='1,2,3,4,5,6,7,8,9,0' &&
  vm.runInContext("ordemTarefasTeste('T11').join(',')",sandbox)==='0,1,2,3,4,5,6,7,8,9' &&
  vm.runInContext("ordemTarefasTeste('x').join(',')",sandbox)==='0,1,2,3,4,5,6,7,8,9');
vm.runInContext('store.set("testes",[]);busy=false',sandbox);
say('começar teste T3');
check('ordem: T3 começa na 3ª tarefa (Resumir e-mails)',
  lastCard().innerHTML.includes('tarefa 1 de 10: Resumir e-mails'));
say('resume meus e-mails');
check('ordem: comando certo da tarefa girada conclui e avança',
  vm.runInContext('testeAtual.indice',sandbox)===1 &&
  cards.children.some(c=>c.innerHTML.includes('tarefa 2 de 10: Rascunhar resposta')));
for(let i=0;i<9;i++) say('pular tarefa');
const cardSusOrdem=cards.children.find(c=>c.innerHTML.includes('satisfação 1 de 10'));
for(let i=0;i<10;i++) cardSusOrdem.querySelector('#sus'+(i%2===0?5:1)).onclick();
const registroOrdem=(stored('testes')||[]).slice(-1)[0]||{};
check('ordem: registro guarda a ordem apresentada e a posição de cada tarefa',
  registroOrdem.codigoTestador==='T3' &&
  (registroOrdem.ordemTarefas||[])[0]==='Resumir e-mails' &&
  (registroOrdem.ordemTarefas||[])[9]==='Agendar reunião' &&
  (registroOrdem.tarefas||[]).map(r=>r.posicao).join(',')==='1,2,3,4,5,6,7,8,9,10' &&
  cardSusOrdem.innerHTML.includes('Ordem das tarefas (contrabalanceada)'));
say('resultado do teste');
check('ordem: último teste mostra onde a ordem começou',
  lastCard().innerHTML.includes('começou em Resumir e-mails'));
check('ordem: exportar/importar preserva ordem e posição, inválido cai fora',
  vm.runInContext("normalizaRegistroTeste({concluidas:5,sus:50,ordemTarefas:['Resumir e-mails','Resumir e-mails','Inventada'],tarefas:[{tarefa:'Resumir e-mails',posicao:1,concluiu:true,segundos:9,tentativas:1},{tarefa:'X',posicao:99,concluiu:false,segundos:1,tentativas:1}]}).ordemTarefas.join(',')",sandbox)==='Resumir e-mails' &&
  vm.runInContext("normalizaRegistroTeste({concluidas:5,sus:50,tarefas:[{tarefa:'Resumir e-mails',posicao:1,concluiu:true,segundos:9,tentativas:1},{tarefa:'X',posicao:99,concluiu:false,segundos:1,tentativas:1}]}).tarefas.map(r=>r.posicao).join(',')",sandbox)==='1,');
say('ajuda');
check('ordem: ajuda menciona a ordem contrabalanceada',
  lastCard().innerHTML.includes('ordem contrabalanceada pelo código'));
vm.runInContext('store.set("testes",[]);busy=false',sandbox);

console.log('\n[modo teste — condição que veio primeiro]');
// Contrabalanceamento só no roteiro não entra na análise: o registro
// guarda se a pessoa fez Dot AR ou computador primeiro (ímpar/par pelo
// código), com correção por voz quando a condução sai do roteiro.
check('condição: ímpar Dot AR primeiro, par computador, inválido nulo',
  vm.runInContext("condicaoPrimeiroTeste('T1')",sandbox)==='dotar' &&
  vm.runInContext("condicaoPrimeiroTeste('T2')",sandbox)==='computador' &&
  vm.runInContext("condicaoPrimeiroTeste('x')",sandbox)===null);
vm.runInContext('store.set("testes",[{codigoTestador:"T2",data:"hoje",concluidas:8,tempoTotalSegundos:300,tentativasExtras:2,sus:70,condicaoPrimeiro:"computador",tarefas:[]}]);busy=false',sandbox);
say('o T2 fez o Dot AR primeiro');
check('condição: correção por voz grava no registro certo',
  (stored('testes')||[])[0].condicaoPrimeiro==='dotar' &&
  lastCard().innerHTML.includes('Condição que veio primeiro'));
say('desfaz');
check('condição: desfaz volta a condição anterior',
  (stored('testes')||[])[0].condicaoPrimeiro==='computador');
say('o T9 fez o computador primeiro');
check('condição: código sem registro não inventa nada',
  (stored('testes')||[]).length===1 &&
  (stored('testes')||[])[0].condicaoPrimeiro==='computador');
say('tempo no computador do T2 foi 10 minutos, ele fez o Dot AR primeiro');
check('condição: junto com o tempo tradicional também registra',
  (stored('testes')||[])[0].desktop.tempoSegundos===600 &&
  (stored('testes')||[])[0].condicaoPrimeiro==='dotar');
say('resumo dos testes');
check('condição: resumo mostra por onde cada testador começou',
  lastCard().innerHTML.includes('começou pelo Dot AR'));
check('condição: exportar/importar preserva válida e descarta inválida',
  vm.runInContext("normalizaRegistroTeste({concluidas:5,sus:50,condicaoPrimeiro:'computador'}).condicaoPrimeiro",sandbox)==='computador' &&
  vm.runInContext("normalizaRegistroTeste({concluidas:5,sus:50,condicaoPrimeiro:'celular'}).condicaoPrimeiro",sandbox)===null);
say('ajuda');
check('condição: ajuda ensina a corrigir qual condição veio antes',
  lastCard().innerHTML.includes('fez o computador primeiro'));
vm.runInContext('store.set("testes",[]);busy=false',sandbox);

console.log('\n[modo teste — análise por condição que veio primeiro]');
// Quem fez o computador antes pode ter aprendido as tarefas: o resumo
// separa as médias por onde a pessoa começou, mas só com pelo menos 2
// testadores de cada lado — média de 1 não vira conclusão.
vm.runInContext('store.set("testes",['+
 '{codigoTestador:"T1",data:"hoje",concluidas:8,tempoTotalSegundos:200,tentativasExtras:1,sus:80,condicaoPrimeiro:"dotar",tarefas:[]},'+
 '{codigoTestador:"T3",data:"hoje",concluidas:6,tempoTotalSegundos:300,tentativasExtras:3,sus:60,condicaoPrimeiro:"dotar",tarefas:[]},'+
 '{codigoTestador:"T2",data:"hoje",concluidas:9,tempoTotalSegundos:150,tentativasExtras:0,sus:90,condicaoPrimeiro:"computador",tarefas:[]},'+
 '{codigoTestador:"T4",data:"hoje",concluidas:9,tempoTotalSegundos:170,tentativasExtras:1,sus:80,condicaoPrimeiro:"computador",tarefas:[]}]);busy=false',sandbox);
falas.length=0;
say('resumo dos testes');
check('condição-análise: médias separadas de quem começou por cada lado',
  lastCard().innerHTML.includes('Começou pelo Dot AR (2 testador(es))') &&
  lastCard().innerHTML.includes('7/10 · SUS 70 · 250s · 2 erro(s)') &&
  lastCard().innerHTML.includes('Começou pelo computador (2 testador(es))') &&
  lastCard().innerHTML.includes('9/10 · SUS 85 · 160s · 0,5 erro(s)'));
check('condição-análise: diferença entre grupos com aviso de aprendizagem',
  lastCard().innerHTML.includes('Diferença entre os grupos') &&
  lastCard().innerHTML.includes('-2 tarefa(s), SUS -15, 90s') &&
  lastCard().innerHTML.includes('efeito de aprendizagem'));
check('condição-análise: fala traz as médias por condição',
  falas.join(' ').includes('quem começou pelo Dót Ár fez média de 7 de 10') &&
  falas.join(' ').includes('quem começou pelo computador fez 9 de 10'));
vm.runInContext('store.set("testes",['+
 '{codigoTestador:"T1",data:"hoje",concluidas:8,tempoTotalSegundos:200,tentativasExtras:1,sus:80,condicaoPrimeiro:"dotar",tarefas:[]},'+
 '{codigoTestador:"T2",data:"hoje",concluidas:9,tempoTotalSegundos:150,tentativasExtras:0,sus:90,condicaoPrimeiro:"computador",tarefas:[]},'+
 '{codigoTestador:"T5",data:"hoje",concluidas:5,tempoTotalSegundos:400,tentativasExtras:4,sus:50,tarefas:[]}]);busy=false',sandbox);
say('resumo dos testes');
check('condição-análise: sem 2 de cada lado não mostra média, diz o que falta',
  lastCard().innerHTML.includes('ainda sem amostra mínima') &&
  lastCard().innerHTML.includes('hoje 1 pelo Dot AR, 1 pelo computador, 1 sem registro') &&
  !lastCard().innerHTML.includes('Começou pelo Dot AR ('));
say('ajuda');
check('condição-análise: ajuda menciona as médias por condição',
  lastCard().innerHTML.includes('médias separadas por condição que veio primeiro'));
vm.runInContext('store.set("testes",[]);busy=false',sandbox);

console.log('\n[modo teste — retomada após fechar a página]');
// Se a página fechar no meio do teste, o progresso fica guardado no
// aparelho: código reservado, início novo não sobrescreve, "continuar
// teste" retoma sem contar o tempo parado e a interrupção entra no
// registro final.
vm.runInContext('store.set("testes",[]);store.set("testeEmAndamento",null);testeAtual=null;busy=false',sandbox);
say('começar teste T1');
check('retomada: teste em andamento guardado no aparelho ao começar',
  (stored('testeEmAndamento')||{}).codigo==='T1' &&
  stored('testeEmAndamento').indice===0);
say('pular tarefa');
check('retomada: avanço de tarefa atualiza o guardado',
  stored('testeEmAndamento').indice===1 &&
  stored('testeEmAndamento').resultados.length===1);
// simula fechar e reabrir a página: memória some, guardado fica
vm.runInContext('testeAtual=null;busy=false',sandbox);
check('retomada: código do interrompido fica reservado',
  vm.runInContext('proximoCodigoTestador()',sandbox)==='T2');
falas.length=0;
say('começar teste');
check('retomada: começar outro não sobrescreve o interrompido',
  vm.runInContext('testeAtual',sandbox)===null &&
  falas.join(' ').includes('teste interrompido do T1') &&
  stored('testeEmAndamento').codigo==='T1');
say('continuar teste');
check('retomada: continuar retoma na tarefa certa e conta a interrupção',
  vm.runInContext('testeAtual.indice',sandbox)===1 &&
  vm.runInContext('testeAtual.interrupcoes',sandbox)===1 &&
  lastCard().innerHTML.includes('tarefa 2 de 10'));
for(let i=0;i<9;i++)say('pular tarefa');
for(let i=0;i<10;i++)lastCard().querySelector('#sus5').onclick();
check('retomada: concluir salva registro com interrupções e limpa o guardado',
  (stored('testes')||[]).length===1 &&
  stored('testes')[0].interrupcoes===1 &&
  stored('testeEmAndamento')===null);
vm.runInContext('store.set("testeEmAndamento",{codigo:"T3",indice:2,tentativas:0,resultados:[{tarefa:"a",concluiu:true,segundos:1,tentativas:1},{tarefa:"b",concluiu:false,segundos:1,tentativas:1}],ordem:[2,3,4,5,6,7,8,9,0,1],condicaoPrimeiro:"dotar",sus:[],interrupcoes:0});busy=false',sandbox);
say('descartar teste interrompido');
check('retomada: descartar apaga o interrompido sem salvar resultado',
  stored('testeEmAndamento')===null && (stored('testes')||[]).length===1);
falas.length=0;
say('continuar teste');
check('retomada: continuar sem interrompido não inventa teste',
  vm.runInContext('testeAtual',sandbox)===null &&
  falas.join(' ').includes('Não tem teste interrompido'));
say('ajuda');
check('retomada: ajuda ensina a continuar o teste',
  lastCard().innerHTML.includes('continuar teste'));
vm.runInContext('store.set("testes",[]);store.set("testeEmAndamento",null);busy=false',sandbox);


console.log('\n[frescor dos dados sincronizados]');
// Foto sincronizada velha nao pode passar por dado atual: acima de 2h
// o aviso entra na fala e no cartao do dia, dos e-mails e do fechamento.
vm.runInContext('DADOS.atualizadoEm=new Date(Date.now()-10*60000).toISOString();busy=false',sandbox);
falas.length=0;
say('como tá meu dia');
check('frescor: dado fresco não gera aviso no dia',
  !falas.join(' ').includes('podem ter mudado') &&
  !lastCard().innerHTML.includes('Dados sincronizados há'));
falas.length=0;
say('quando você sincronizou');
check('frescor: comando diz a idade e que está no ritmo',
  falas.join(' ').includes('Sincronizei há 10 min') &&
  falas.join(' ').includes('ritmo normal'));
vm.runInContext('DADOS.atualizadoEm=new Date(Date.now()-5*3600000).toISOString();busy=false',sandbox);
falas.length=0;
say('como tá meu dia');
check('frescor: dado de 5h avisa na fala e no cartão do dia',
  falas.join(' ').includes('sincronizados há 5h') &&
  falas.join(' ').includes('podem ter mudado') &&
  lastCard().innerHTML.includes('Dados sincronizados há 5h'));
falas.length=0;
say('resume meus e-mails');
check('frescor: e-mails velhos avisam também',
  falas.join(' ').includes('podem ter mudado') &&
  lastCard().innerHTML.includes('Dados sincronizados há 5h'));
falas.length=0;
say('fecha meu dia');
check('frescor: fechamento avisa dado velho',
  falas.join(' ').includes('podem ter mudado') &&
  lastCard().innerHTML.includes('Dados sincronizados há 5h'));
falas.length=0;
say('os dados estão atualizados');
check('frescor: comando de frescor alerta acima de 2h e entra no log',
  falas.join(' ').includes('passou de duas horas') &&
  (stored('log')||[]).some(e=>JSON.stringify(e).includes('frescor consultado')));
vm.runInContext('DADOS.atualizadoEm=new Date(Date.now()-50*3600000).toISOString();busy=false',sandbox);
falas.length=0;
say('quando foi a última sincronização');
check('frescor: idade acima de um dia é dita em dias',
  falas.join(' ').includes('há 2 dia(s), 2h'));
vm.runInContext('delete DADOS.atualizadoEm;busy=false',sandbox);
falas.length=0;
say('quando você sincronizou');
check('frescor: sem carimbo diz que são dados de teste, sem inventar idade',
  falas.join(' ').includes('dados de teste'));
say('ajuda');
check('frescor: ajuda ensina o comando',
  lastCard().innerHTML.includes('Quando você sincronizou?'));

// O aviso de dado velho vale pra toda resposta montada da foto
// sincronizada, nao so dia/e-mails/fechamento.
vm.runInContext('DADOS.atualizadoEm=new Date(Date.now()-5*3600000).toISOString();busy=false',sandbox);
for(const [cmd,nome] of [['acha o contrato da casa','achar documento'],
  ['resume o contrato','resumo de documento'],
  ['prepara minha reunião das 14h','preparar reunião'],
  ['procura por marcelo','busca dirigida'],
  ['estou livre amanhã','horários livres']]){
  falas.length=0;say(cmd);
  check('frescor: '+nome+' avisa dado velho na fala e no cartão',
    falas.join(' ').includes('podem ter mudado') &&
    lastCard().innerHTML.includes('Dados sincronizados há 5h'));
}
vm.runInContext('DADOS.atualizadoEm=new Date(Date.now()-10*60000).toISOString();busy=false',sandbox);
falas.length=0;say('acha o contrato da casa');
check('frescor: dado fresco não gera aviso ao achar documento',
  !falas.join(' ').includes('podem ter mudado') &&
  !lastCard().innerHTML.includes('Dados sincronizados há'));

// Janelas dos apps sincronizados e o rascunho tambem avisam: janela ja
// aberta nao redesenha o corpo ao focar, entao o aviso mora numa faixa
// da janela, atualizada ao focar sem apagar o que foi digitado nela.
vm.runInContext('DADOS.atualizadoEm=new Date(Date.now()-5*3600000).toISOString();busy=false',sandbox);
for(const [cmd,id] of [['abre a agenda','agenda'],['abre o e-mail','email'],
    ['abre os arquivos','documentos'],['abre os contatos','contatos']]){
  vm.runInContext('busy=false',sandbox);say(cmd);
  check('frescor: janela de '+id+' avisa dado velho na faixa',
    APPS()[id].el.querySelector('.janela-frescor').innerHTML
      .includes('Dados sincronizados há 5h'));
}
falas.length=0;say('responde que aceito e mando sexta');
check('frescor: rascunho de resposta avisa dado velho na fala e no cartão',
  falas.join(' ').includes('podem ter mudado') &&
  lastCard().innerHTML.includes('Dados sincronizados há 5h'));
vm.runInContext('DADOS.atualizadoEm=new Date(Date.now()-10*60000).toISOString();busy=false',sandbox);
say('abre a agenda');
check('frescor: dado fresco limpa a faixa da janela',
  APPS().agenda.el.querySelector('.janela-frescor').innerHTML==='');

// Repetir a ultima resposta: legendas nascem desligadas, entao quem nao
// ouviu precisa poder pedir de novo — sem reexecutar comando nenhum.
vm.runInContext('ultimaResposta=null;busy=false',sandbox);
falas.length=0;say('repete');
check('repete: sem resposta anterior diz que nao tem o que repetir, sem inventar',
  falas.join(' ').includes('não tenho o que repetir'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('diagnóstico');
const falaDiag=falas.join(' ');
falas.length=0;say('repete');
check('repete: fala a ultima resposta de novo e mostra cartao sem botoes de acao',
  falas.join(' ')===falaDiag && lastCard().innerHTML.includes('Repetindo')
  && lastCard().innerHTML.includes('nenhum comando foi executado de novo')
  && !lastCard().innerHTML.includes('<button'));
check('repete: entra no log auditavel como livre',
  (stored('log')||[]).some(e=>JSON.stringify(e).includes('repetiu a última resposta')));
falas.length=0;say('não ouvi');
check('repete: repetir nao troca a ultima resposta (repete a mesma de novo)',
  falas.join(' ')===falaDiag);
const notasAntes=(stored('notas')||[]).length;
falas.length=0;say('anota nota do teste de repetir');
const falaAnota=falas.join(' ');
const notasDepois=(stored('notas')||[]).length;
falas.length=0;say('fala de novo');
check('repete: nao reexecuta o comando (nota nao duplica)',
  notasDepois===notasAntes+1 && (stored('notas')||[]).length===notasDepois
  && falas.join(' ')===falaAnota);
const velocidadeAntes=vm.runInContext('CFG.velocidadeVoz',sandbox);
const speakAntesRepete=sandbox.speechSynthesis.speak;
let rateRepeticao=null;
sandbox.speechSynthesis.speak=u=>{rateRepeticao=u.rate;falas.push(u.text);
  if(u.onend)u.onend()};
falas.length=0;say('repete mais devagar');
sandbox.speechSynthesis.speak=speakAntesRepete;
check('repete: mais devagar fala mais lento so na repeticao e volta ao normal',
  rateRepeticao!==null && rateRepeticao<velocidadeAntes
  && vm.runInContext('CFG.velocidadeVoz',sandbox)===velocidadeAntes
  && falas.join(' ')===falaAnota,
  'rate='+rateRepeticao+' antes='+velocidadeAntes
  +' depois='+vm.runInContext('CFG.velocidadeVoz',sandbox)
  +' falas='+JSON.stringify(falas)+' anota='+JSON.stringify(falaAnota));
say('ajuda');
check('repete: ajuda ensina o comando',
  lastCard().innerHTML.includes('Repete / fala de novo'));


// Cancelar/remarcar compromisso criado na casca: com confirmacao,
// ambiguo pergunta, sincronizado e so leitura, desfaz volta.
console.log('\n[cancelar/remarcar compromisso]');
const amanhaISO=(h,m)=>{const d=new Date();d.setDate(d.getDate()+1);
  d.setHours(h,m||0,0,0);return d.toISOString()};
vm.runInContext('store.set("eventos",'+JSON.stringify([
  {titulo:'Reunião',hora:'10:00',detalhe:'amanhã',duracaoMin:60,
   quando:null,convidados:['Ana']},
  {titulo:'Visita ao imóvel',hora:'09:00',detalhe:'amanhã',duracaoMin:60,quando:null},
  {titulo:'Visita ao decorado',hora:'16:00',detalhe:'amanhã',duracaoMin:60,quando:null}
]).replace('"quando":null','"quando":"'+amanhaISO(10)+'"',1)
  .replace('"quando":null','"quando":"'+amanhaISO(9)+'"',1)
  .replace('"quando":null','"quando":"'+amanhaISO(16)+'"',1)
  +');busy=false',sandbox);
falas.length=0;say('cancela a visita');
check('cancelar: ambiguo lista e nao escolhe sozinho',
  falas.join(' ').includes('Qual deles') && (stored('eventos')||[]).length===3
  && lastCard().innerHTML.includes('Visita ao imóvel'));
falas.length=0;say('cancela a reunião com a Ana');
check('cancelar: pede confirmacao e nao remove antes',
  lastCard().innerHTML.includes('Confirmar cancelamento')
  && (stored('eventos')||[]).length===3
  && lastCard().innerHTML.includes('não é enviado sozinho'));
lastCard().querySelector('#cxNo').onclick();
check('cancelar: recusar no cartao mantem o compromisso',
  (stored('eventos')||[]).length===3 && falas.join(' ').includes('Nada foi alterado'));
falas.length=0;say('desmarca o compromisso das 10h');
lastCard().querySelector('#cxOk').onclick();
check('cancelar: confirmar remove, loga e avisa do desfaz',
  (stored('eventos')||[]).length===2
  && !(stored('eventos')||[]).some(e=>e.titulo==='Reunião')
  && falas.join(' ').includes('desfaz')
  && (stored('log')||[]).some(e=>JSON.stringify(e).includes('cancelado: Reunião')));
vm.runInContext('busy=false',sandbox);say('desfaz');
check('cancelar: desfaz traz o compromisso de volta',
  (stored('eventos')||[]).length===3
  && (stored('eventos')||[]).some(e=>e.titulo==='Reunião'));
vm.runInContext("DADOS.agenda=[{hora:'14:00',titulo:'Reunião com cliente',detalhe:'pauta pronta'}];busy=false",sandbox);
falas.length=0;say('cancela a reunião com cliente das 14h');
check('cancelar: sincronizado e so leitura, nada alterado',
  falas.join(' ').includes('só leitura') && (stored('eventos')||[]).length===3);
vm.runInContext('DADOS.agenda=[];busy=false',sandbox);
falas.length=0;say('cancela a consulta com o dentista');
check('cancelar: nao achado nao inventa nem altera',
  falas.join(' ').includes('Não achei') && (stored('eventos')||[]).length===3);
falas.length=0;say('remarca a reunião com a Ana');
check('remarcar: sem destino pergunta pra quando e nao altera',
  falas.join(' ').includes('pra quando')
  && (stored('eventos')||[]).find(e=>e.titulo==='Reunião').hora==='10:00');
falas.length=0;say('remarca a reunião com a Ana para amanhã às 15h');
check('remarcar: pede confirmacao com o novo horario, sem aplicar antes',
  lastCard().innerHTML.includes('Confirmar remarcação')
  && lastCard().innerHTML.includes('15:00')
  && (stored('eventos')||[]).find(e=>e.titulo==='Reunião').hora==='10:00');
lastCard().querySelector('#cxOk').onclick();
const reuniaoRemarcada=(stored('eventos')||[]).find(e=>e.titulo==='Reunião');
check('remarcar: confirmar muda hora e data, mantem convidada',
  reuniaoRemarcada.hora==='15:00' && reuniaoRemarcada.detalhe==='amanhã'
  && reuniaoRemarcada.convidados.includes('Ana')
  && falas.join(' ').includes('Remarcado'));
falas.length=0;say('remarca a visita ao imóvel para amanhã às 15h30');
check('remarcar: conflito com outro compromisso avisa no cartao',
  lastCard().innerHTML.includes('Conflito') && lastCard().innerHTML.includes('Reunião')
  && (stored('eventos')||[]).find(e=>e.titulo==='Visita ao imóvel').hora==='09:00');
lastCard().querySelector('#cxNo').onclick();
check('remarcar: recusar mantem o horario original',
  (stored('eventos')||[]).find(e=>e.titulo==='Visita ao imóvel').hora==='09:00');
say('ajuda');
check('cancelar/remarcar: ajuda ensina o comando',
  lastCard().innerHTML.includes('Cancela a reunião com a Ana'));


// Amanha e semana por voz: periodo certo, agrupado, vazio honesto.
console.log('\n[amanha e semana]');
const emDiasISO=(dias,h)=>{const d=new Date();d.setDate(d.getDate()+dias);
  d.setHours(h,0,0,0);return d.toISOString()};
vm.runInContext('store.set("eventos",'+JSON.stringify([
  {titulo:'Reunião de amanhã',hora:'10:00',detalhe:'amanhã',duracaoMin:60,quando:emDiasISO(1,10),convidados:['Ana']},
  {titulo:'Visita em três dias',hora:'09:00',detalhe:'',duracaoMin:60,quando:emDiasISO(3,9)},
  {titulo:'Compromisso longe',hora:'09:00',detalhe:'',duracaoMin:60,quando:emDiasISO(10,9)}
])+');DADOS.agenda=[];store.set("lembretes",'+JSON.stringify([
  {texto:'Pagar boleto',quando:emDiasISO(1,8),feito:false,avisado:false,criado:null},
  {texto:'Lembrete longe',quando:emDiasISO(20,8),feito:false,avisado:false,criado:null}
])+');busy=false',sandbox);
falas.length=0;say('o que tenho amanhã?');
check('amanha: lista so o de amanha, com convidada e lembrete do dia',
  lastCard().innerHTML.includes('Reunião de amanhã')
  && lastCard().innerHTML.includes('com Ana')
  && lastCard().innerHTML.includes('Pagar boleto')
  && !lastCard().innerHTML.includes('Visita em três dias')
  && falas.join(' ').includes('1 compromisso(s) amanhã'));
falas.length=0;say('o que tenho essa semana?');
check('semana: agrupa proximos 7 dias e exclui o de 10 dias',
  lastCard().innerHTML.includes('Sua semana')
  && lastCard().innerHTML.includes('Reunião de amanhã')
  && lastCard().innerHTML.includes('Visita em três dias')
  && !lastCard().innerHTML.includes('Compromisso longe')
  && !lastCard().innerHTML.includes('Lembrete longe')
  && falas.join(' ').includes('2 compromisso(s) nos próximos 7 dias'));
vm.runInContext('store.set("eventos",[]);store.set("lembretes",[]);busy=false',sandbox);
falas.length=0;say('como vai ser meu amanhã?');
check('amanha vazio: diz que nao tem, sem inventar compromisso',
  falas.join(' ').includes('Nenhum compromisso amanhã')
  && lastCard().innerHTML.includes('Nenhum compromisso amanhã'));
falas.length=0;say('agenda reunião com a Ana amanhã às 10h');
check('periodo nao rouba o agendar de amanha',
  lastCard().innerHTML.includes('Confirmar') || falas.join(' ').includes('Confere'));
say('ajuda');
check('amanha/semana: ajuda ensina o comando',
  lastCard().innerHTML.includes('O que tenho amanhã?'));


// Proximo compromisso por voz: futuro, acontecendo, vazio, nao rouba.
console.log('\n[proximo compromisso]');
const emMinISO=min=>new Date(Date.now()+min*60000).toISOString();
vm.runInContext('store.set("eventos",'+JSON.stringify([
  {titulo:'Compromisso passado',hora:'08:00',detalhe:'hoje',duracaoMin:60,quando:emMinISO(-180)},
  {titulo:'Visita daqui a pouco',hora:'',detalhe:'hoje',duracaoMin:60,quando:emMinISO(35),convidados:['Ana']},
  {titulo:'Reunião depois de amanhã',hora:'',detalhe:'',duracaoMin:60,quando:emMinISO(2*24*60)}
])+');DADOS.agenda=[];busy=false',sandbox);
falas.length=0;say('qual é meu próximo compromisso?');
check('proximo: pega o futuro mais perto, com quanto falta e convidada',
  lastCard().innerHTML.includes('Visita daqui a pouco')
  && /faltam 3[45] minutos/.test(falas.join(' '))
  && falas.join(' ').includes('Ana')
  && !lastCard().innerHTML.includes('Compromisso passado'));
falas.length=0;say('quanto tempo falta pro próximo compromisso?');
check('proximo: pergunta de quanto falta responde o mesmo',
  falas.join(' ').includes('Visita daqui a pouco'));
vm.runInContext('store.set("eventos",'+JSON.stringify([
  {titulo:'Reunião acontecendo',hora:'',detalhe:'hoje',duracaoMin:60,quando:emMinISO(-10)},
  {titulo:'Visita mais tarde',hora:'',detalhe:'hoje',duracaoMin:60,quando:emMinISO(120)}
])+');busy=false',sandbox);
falas.length=0;say('quando é meu próximo compromisso?');
check('proximo: acontecendo agora vem primeiro e diz quando termina',
  falas.join(' ').includes('Reunião acontecendo')
  && falas.join(' ').includes('acontecendo agora, termina às'));
falas.length=0;say('prepara minha próxima reunião');
check('proximo: nao rouba o prepara reuniao',
  lastCard().innerHTML.includes('Preparação'));
vm.runInContext('store.set("eventos",[]);DADOS.agenda=[];busy=false',sandbox);
falas.length=0;say('meu próximo compromisso');
check('proximo vazio: diz que nao tem, sem inventar',
  falas.join(' ').includes('não tem próximo compromisso')
  && lastCard().innerHTML.includes('Nenhum compromisso futuro'));
say('ajuda');
check('proximo: ajuda ensina o comando',
  lastCard().innerHTML.includes('Qual é meu próximo compromisso?'));


// Anotacoes por voz: listar, procurar, vazio, nao rouba a ata.
console.log('\n[anotacoes por voz]');
vm.runInContext('store.set("notas",["ligar pro banco sobre o contrato","comprar leite","reunião de preços com a Ana"]);busy=false',sandbox);
falas.length=0;say('minhas anotações');
check('anotacoes: lista todas no cartao e fala as recentes',
  lastCard().innerHTML.includes('Suas anotações (3)')
  && lastCard().innerHTML.includes('comprar leite')
  && falas.join(' ').includes('3 anotação(ões)'));
falas.length=0;say('procura nas anotações precos');
check('anotacoes: procura sem acento e acha so a que casa',
  falas.join(' ').includes('reunião de preços')
  && !lastCard().innerHTML.includes('comprar leite'));
falas.length=0;say('tem anotação sobre o banco?');
check('anotacoes: pergunta direta acha pelo termo',
  falas.join(' ').includes('ligar pro banco'));
falas.length=0;say('procura nas notas passaporte');
check('anotacoes: sem casamento diz que nao achou, sem inventar',
  falas.join(' ').includes('Não achei anotação com "passaporte"'));
vm.runInContext('store.set("notas",[]);busy=false',sandbox);
falas.length=0;say('minhas notas');
check('anotacoes vazias: diz que nao tem e orienta anotar',
  falas.join(' ').includes('ainda não tem anotação guardada'));
vm.runInContext('store.set("notas",["item da ata"]);busy=false',sandbox);
falas.length=0;say('transforma minhas anotações em ata');
check('anotacoes: nao rouba o comando da ata',
  lastCard().innerHTML.includes('Ata') && lastCard().innerHTML.includes('item da ata'));
say('ajuda');
check('anotacoes: ajuda ensina o comando',
  lastCard().innerHTML.includes('Minhas anotações / procura nas anotações contrato'));


// Contato por voz: telefone/e-mail direto, ambiguo, nao achado, log limpo.
console.log('\n[contato por voz]');
vm.runInContext("store.set('contatos',[{nome:'Ana Souza',telefone:'62 99999-0000',email:'ana@exemplo.com'},{nome:'Ana Lima',telefone:'62 98888-1111',email:''},{nome:'Marcelo Prado',telefone:'62 97777-2222',email:'marcelo@exemplo.com'}]);DADOS.contatos=[];busy=false",sandbox);
falas.length=0;say('qual o telefone do Marcelo?');
check('contato: telefone pelo primeiro nome, com botao pronto',
  falas.join(' ').includes('62 97777-2222')
  && lastCard().innerHTML.includes('Marcelo Prado')
  && lastCard().innerHTML.includes('wa.me/62977772222'));
falas.length=0;say('qual o e-mail da Ana Souza?');
check('contato: e-mail pelo nome completo',
  falas.join(' ').includes('ana arroba exemplo ponto com')
  && lastCard().innerHTML.includes('mailto:ana@exemplo.com'));
falas.length=0;say('telefone da Ana');
check('contato: nome repetido pergunta qual, sem escolher',
  falas.join(' ').includes('2 contatos')
  && lastCard().innerHTML.includes('Ana Souza')
  && lastCard().innerHTML.includes('Ana Lima')
  && !lastCard().innerHTML.includes('99999-0000'));
falas.length=0;say('contato do Zé Ninguém');
check('contato: nao achado diz que nao tem, sem inventar',
  falas.join(' ').includes('Não achei contato')
  && lastCard().innerHTML.includes('Contato não encontrado'));
check('contato: log nao guarda telefone nem e-mail',
  !JSON.stringify(vm.runInContext("store.get('log',[])",sandbox)).includes('97777-2222')
  && !JSON.stringify(vm.runInContext("store.get('log',[])",sandbox)).includes('ana@exemplo.com'));
falas.length=0;say('liga para Ana');
check('contato: nao rouba o liga para do telefone',
  !falas.join(' ').includes('Não achei contato'));
say('ajuda');
check('contato: ajuda ensina o comando',
  lastCard().innerHTML.includes('Qual o telefone da Ana?'));


// Lista de compras por voz: ouvir, conferir item, vazia, nao rouba.
console.log('\n[lista de compras por voz]');
vm.runInContext("store.set('compras',['leite','pão de forma','café']);busy=false",sandbox);
falas.length=0;say('minha lista de compras');
check('compras: le a lista inteira falando os itens',
  falas.join(' ').includes('3 item(ns)') && falas.join(' ').includes('leite')
  && lastCard().innerHTML.includes('Lista de compras (3)')
  && lastCard().innerHTML.includes('pão de forma'));
falas.length=0;say('tem pao na lista?');
check('compras: confere item sem acento e parcial',
  falas.join(' ').includes('Tem sim') && falas.join(' ').includes('pão de forma'));
falas.length=0;say('arroz está na lista de compras?');
check('compras: item fora diz que nao tem, sem adicionar sozinho',
  falas.join(' ').includes('Não tem "arroz"')
  && vm.runInContext("store.get('compras',[]).length",sandbox)===3);
vm.runInContext("store.set('compras',[]);busy=false",sandbox);
falas.length=0;say('o que tem na lista?');
check('compras: lista vazia dita como vazia',
  falas.join(' ').includes('está vazia')
  && lastCard().innerHTML.includes('Nenhum item'));
falas.length=0;say('adiciona manteiga na lista de compras');
check('compras: nao rouba o adiciona',
  vm.runInContext("store.get('compras',[]).join(',')",sandbox)==='manteiga');
say('ajuda');
check('compras: ajuda ensina o comando',
  lastCard().innerHTML.includes('minha lista de compras / tem leite na lista?'));

// Proximo lembrete por voz: futuro, atrasado primeiro, hoje/amanha,
// sem horario, vazio, nao rouba "meus lembretes".
console.log('\n[proximo lembrete por voz]');
vm.runInContext('store.set("lembretes",['
  +JSON.stringify({texto:'pagar o boleto',quando:emMinISO(35),feito:false,avisado:false})
  +','+JSON.stringify({texto:'ligar pro banco',quando:emMinISO(180),feito:false,avisado:false})
  +','+JSON.stringify({texto:'comprar pilha',quando:null,feito:false,avisado:false})
  +','+JSON.stringify({texto:'ja feito',quando:emMinISO(-60),feito:true,avisado:true})
  +']);busy=false',sandbox);
falas.length=0;say('qual é meu próximo lembrete?');
check('prox lembrete: o mais perto primeiro, com quanto falta',
  /pagar o boleto/.test(falas.join(' '))
  && /faltam 3[45] minuto/.test(falas.join(' '))
  && !falas.join(' ').includes('ja feito'));
falas.length=0;say('quanto tempo falta pro próximo lembrete?');
check('prox lembrete: pergunta de quanto falta responde o mesmo',
  falas.join(' ').includes('pagar o boleto'));
const hoje2359=new Date();hoje2359.setHours(23,59,0,0);
vm.runInContext('store.set("lembretes",['
  +JSON.stringify({texto:'pagar o boleto',quando:hoje2359.toISOString(),feito:false,avisado:false})
  +']);busy=false',sandbox);
falas.length=0;say('tenho lembrete hoje?');
check('prox lembrete: hoje lista o de hoje sem inventar',
  falas.join(' ').includes('pagar o boleto'));
const amanha9=new Date();amanha9.setDate(amanha9.getDate()+1);amanha9.setHours(9,0,0,0);
vm.runInContext('store.set("lembretes",['
  +JSON.stringify({texto:'revisar a proposta',quando:amanha9.toISOString(),feito:false,avisado:false})
  +']);busy=false',sandbox);
falas.length=0;say('quais lembretes tenho amanhã?');
check('prox lembrete: amanha acha o de amanha as 9h',
  falas.join(' ').includes('revisar a proposta')
  && falas.join(' ').includes('amanhã às 09:00'));
falas.length=0;say('lembretes de hoje');
check('prox lembrete: hoje vazio dito como vazio',
  falas.join(' ').includes('não tem lembrete com horário pra hoje'));
vm.runInContext('store.set("lembretes",['
  +JSON.stringify({texto:'mandar o documento',quando:emMinISO(-20),feito:false,avisado:true})
  +','+JSON.stringify({texto:'pagar o boleto',quando:emMinISO(35),feito:false,avisado:false})
  +']);busy=false',sandbox);
falas.length=0;say('meu próximo lembrete');
check('prox lembrete: atrasado vem primeiro, dito como atrasado',
  falas.join(' ').includes('mandar o documento')
  && /atrasado há 2[01] minuto/.test(falas.join(' ')));
vm.runInContext("store.set('lembretes',[{texto:'trocar a lampada',quando:null,feito:false,avisado:false}]);busy=false",sandbox);
falas.length=0;say('quando é meu próximo lembrete?');
check('prox lembrete: so sem horario nao inventa hora',
  falas.join(' ').includes('não tem lembrete com horário marcado')
  && falas.join(' ').includes('trocar a lampada'));
vm.runInContext("store.set('lembretes',[]);busy=false",sandbox);
falas.length=0;say('qual é meu próximo lembrete?');
check('prox lembrete vazio: diz que nao tem e orienta criar',
  falas.join(' ').includes('não tem lembrete em aberto'));
falas.length=0;say('meus lembretes');
check('prox lembrete: nao rouba o meus lembretes',
  falas.join(' ').includes('Nenhum lembrete em aberto'));
say('ajuda');
check('prox lembrete: ajuda ensina o comando',
  lastCard().innerHTML.includes('Qual é meu próximo lembrete?'));


// Compromissos de hoje/amanha: contagem rapida, vazio, nao rouba.
console.log('\n[compromissos de hoje/amanha]');
vm.runInContext('store.set("eventos",'+JSON.stringify([
  {titulo:'Dentista',hora:'08:00',detalhe:'hoje',duracaoMin:60,quando:emDiasISO(0,8)},
  {titulo:'Reunião com a Ana',hora:'15:00',detalhe:'hoje',duracaoMin:60,quando:emDiasISO(0,15),convidados:['Ana']},
  {titulo:'Visita de amanhã',hora:'10:00',detalhe:'amanhã',duracaoMin:60,quando:emDiasISO(1,10)},
  {titulo:'Compromisso em três dias',hora:'09:00',detalhe:'',duracaoMin:60,quando:emDiasISO(3,9)}
])+');DADOS.agenda=[];busy=false',sandbox);
falas.length=0;say('tenho compromisso hoje?');
check('comp dia: conta os de hoje e lista horarios, sem o de amanha',
  falas.join(' ').includes('2 compromisso(s) hoje')
  && lastCard().innerHTML.includes('Dentista')
  && lastCard().innerHTML.includes('Reunião com a Ana')
  && !lastCard().innerHTML.includes('Visita de amanhã'));
falas.length=0;say('quantos compromissos tenho amanhã?');
check('comp dia: amanha conta so o de amanha',
  falas.join(' ').includes('1 compromisso(s) amanhã')
  && falas.join(' ').includes('Visita de amanhã')
  && !lastCard().innerHTML.includes('Compromisso em três dias'));
falas.length=0;say('compromissos de hoje');
check('comp dia: forma curta tambem responde',
  falas.join(' ').includes('2 compromisso(s) hoje'));
vm.runInContext('store.set("eventos",'+JSON.stringify([
  {titulo:'Compromisso em três dias',hora:'09:00',detalhe:'',duracaoMin:60,quando:emDiasISO(3,9)}
])+');busy=false',sandbox);
falas.length=0;say('tenho compromisso amanhã?');
check('comp dia: dia vazio dito como vazio, sem inventar',
  falas.join(' ').includes('não tem compromisso amanhã')
  && lastCard().innerHTML.includes('Nenhum compromisso amanhã'));
falas.length=0;say('tenho horário livre amanhã?');
check('comp dia: nao rouba o horario livre',
  !falas.join(' ').includes('compromisso(s) amanhã'));
say('ajuda');
check('comp dia: ajuda ensina o comando',
  lastCard().innerHTML.includes('Tenho compromisso hoje?'));


// E-mails: contagem rapida, vazio, nao rouba resume.
console.log('\n[e-mails contagem rapida]');
vm.runInContext('DADOS.emails='+JSON.stringify([
  {de:'Ana Souza',assunto:'Proposta da casa',acao:'responder'},
  {de:'Banco Exemplo',assunto:'Boleto vencendo',acao:'verificar'},
  {de:'Carlos Lima',assunto:'Reuniao de sexta',acao:'responder'},
  {de:'Noticias',assunto:'Resumo da semana',acao:'ler depois'}
])+';busy=false',sandbox);
falas.length=0;say('tenho e-mail pra responder?');
check('emails rapido: conta e lista quem pede resposta',
  falas.join(' ').includes('2 e-mail(s) pra responder')
  && falas.join(' ').includes('Ana Souza')
  && lastCard().innerHTML.includes('Carlos Lima')
  && lastCard().innerHTML.includes('não a caixa inteira'));
falas.length=0;say('quantos e-mails tenho?');
check('emails rapido: total sincronizado com grupos',
  falas.join(' ').includes('4 e-mail(s) sincronizado(s)')
  && falas.join(' ').includes('1 pra verificar'));
falas.length=0;say('quantos e-mails tenho pra responder?');
check('emails rapido: forma quantos pra responder',
  falas.join(' ').includes('2 e-mail(s) pra responder'));
vm.runInContext("DADOS.emails=[{de:'Noticias',assunto:'Resumo',acao:'ler depois'}];busy=false",sandbox);
falas.length=0;say('tenho e-mail pra responder?');
check('emails rapido: nenhum pedindo resposta dito sem inventar',
  falas.join(' ').includes('nenhum e-mail pede resposta'));
vm.runInContext('DADOS.emails=[];busy=false',sandbox);
falas.length=0;say('quantos e-mails tenho?');
check('emails rapido: camada vazia dita como vazia',
  falas.join(' ').includes('Nenhum e-mail na camada sincronizada'));
falas.length=0;say('resume meus e-mails');
check('emails rapido: nao rouba o resume',
  falas.join(' ').includes('Nenhum e-mail na camada sincronizada agora'));
say('ajuda');
check('emails rapido: ajuda ensina o comando',
  lastCard().innerHTML.includes('Tenho e-mail pra responder?'));


// Documentos: contagem rapida, recentes, vazio, nao rouba acha/abre.
console.log('\n[documentos contagem rapida]');
vm.runInContext('DADOS.docs='+JSON.stringify([
  {nome:'Contrato da casa.pdf',tipo:'PDF',detalhe:'atualizado ontem'},
  {nome:'Planilha de gastos.xlsx',tipo:'planilha',detalhe:'atualizada hoje'},
  {nome:'Proposta comercial.pdf',tipo:'PDF',detalhe:'semana passada'}
])+';busy=false',sandbox);
falas.length=0;say('quantos documentos tenho?');
check('docs rapido: conta, agrupa por tipo e diz o mais recente',
  falas.join(' ').includes('3 documento(s) sincronizado(s)')
  && falas.join(' ').includes('2 PDF')
  && falas.join(' ').includes('mais recente é Contrato da casa.')
  && lastCard().innerHTML.includes('Contrato da casa.pdf')
  && lastCard().innerHTML.includes('Planilha de gastos.xlsx')
  && lastCard().innerHTML.includes('não o Drive inteiro'));
falas.length=0;say('meus documentos');
check('docs rapido: forma curta lista os recentes',
  falas.join(' ').includes('3 documento(s) sincronizado(s)')
  && lastCard().innerHTML.includes('Proposta comercial.pdf'));
falas.length=0;say('qual é meu documento mais recente?');
check('docs rapido: mais recente direto, com detalhe',
  falas.join(' ').includes('mais recente nos sincronizados é Contrato da casa, atualizado ontem')
  && falas.join(' ').includes('atualizado ontem'));
falas.length=0;say('acha o contrato');
check('docs rapido: nao rouba o acha documento',
  falas.join(' ').includes('Achei 1 documento(s)'));
vm.runInContext('DADOS.docs=[];busy=false',sandbox);
falas.length=0;say('quantos documentos tenho?');
check('docs rapido: camada vazia dita como vazia, sem afirmar que nao tem',
  falas.join(' ').includes('Nenhum documento na camada sincronizada')
  && falas.join(' ').includes('não quer dizer que você não tem documento'));
say('ajuda');
check('docs rapido: ajuda ensina o comando',
  lastCard().innerHTML.includes('Quantos documentos tenho?'));


// Contatos: contagem rapida, sem telefone/e-mail/canal, vazio,
// privacidade do log/cartao, nao rouba contato direto.
console.log('\n[contatos contagem rapida]');
vm.runInContext("store.set('contatos',[{nome:'Ana Souza',telefone:'62 99999-0000',email:'ana@exemplo.com'},"
  + "{nome:'Carlos Lima',telefone:'62 98888-1111',email:''}]);"
  + "DADOS.contatos=[{nome:'Ana Souza',telefone:'62 99999-0000',email:'ana@exemplo.com'},"
  + "{nome:'Duda Prado',telefone:'',email:'duda@exemplo.com'},"
  + "{nome:'Beto Reis',telefone:'',email:''}];busy=false", sandbox);
falas.length=0;say('quantos contatos tenho?');
check('contatos rapido: conta aparelho+sincronizados sem duplicar, com telefone/e-mail',
  falas.join(' ').includes('4 contato(s)')
  && falas.join(' ').includes('2 guardado(s) neste aparelho e 2 sincronizado(s)')
  && falas.join(' ').includes('2 com telefone e 2 com e-mail')
  && falas.join(' ').includes('1 sem nenhum canal')
  && lastCard().innerHTML.includes('Contatos (4)')
  && !lastCard().innerHTML.includes('99999'));
const entradaContatos = log().filter(e => /contatos: 4/.test(e.resultado)).pop();
check('contatos rapido: log so com contagens, sem telefone nem e-mail',
  !!entradaContatos && !/99999|ana@exemplo/.test(entradaContatos.resultado));
falas.length=0;say('quantos contatos sem telefone?');
check('contatos rapido: sem telefone lista quem esta sem',
  falas.join(' ').includes('2 contato(s) sem telefone')
  && falas.join(' ').includes('Duda Prado')
  && falas.join(' ').includes('Beto Reis'));
falas.length=0;say('quantos contatos tenho sem e-mail?');
check('contatos rapido: sem e-mail lista quem esta sem',
  falas.join(' ').includes('2 contato(s) sem e-mail')
  && falas.join(' ').includes('Carlos Lima')
  && falas.join(' ').includes('Beto Reis'));
falas.length=0;say('tenho quantos contatos sem nenhum canal?');
check('contatos rapido: sem nenhum canal direto',
  falas.join(' ').includes('1 contato(s) sem nenhum canal')
  && falas.join(' ').includes('Beto Reis'));
falas.length=0;say('qual o telefone da Ana?');
check('contatos rapido: nao rouba o contato direto',
  falas.join(' ').includes('99999'));
vm.runInContext("store.set('contatos',[]);DADOS.contatos=[];busy=false", sandbox);
falas.length=0;say('quantos contatos tenho?');
check('contatos rapido: vazio dito como vazio, sem afirmar que nao tem',
  falas.join(' ').includes('Nenhum contato guardado aqui')
  && falas.join(' ').includes('não quer dizer que você não tem contato'));
say('ajuda');
check('contatos rapido: ajuda ensina o comando',
  lastCard().innerHTML.includes('Quantos contatos tenho?'));

// Lembretes: contagem rapida (abertos/atrasados/hoje/sem horario),
// feito fora da conta, vazio, nao rouba meus/proximo lembrete.
console.log('\n[lembretes contagem rapida]');
vm.runInContext('store.set("lembretes",['
  + '{texto:"pagar o boleto",quando:(()=>{const d=new Date();d.setDate(d.getDate()-1);d.setHours(10,0,0,0);return d.toISOString()})(),feito:false,avisado:true},'
  + '{texto:"ligar pro banco",quando:(()=>{const d=new Date();d.setHours(23,59,0,0);return d.toISOString()})(),feito:false,avisado:false},'
  + '{texto:"reuniao com a Ana",quando:(()=>{const d=new Date();d.setDate(d.getDate()+1);d.setHours(9,0,0,0);return d.toISOString()})(),feito:false,avisado:false},'
  + '{texto:"trocar a lampada",quando:null,feito:false,avisado:false},'
  + '{texto:"regar as plantas",quando:null,feito:true,avisado:true}'
  + ']);busy=false', sandbox);
falas.length=0;say('quantos lembretes tenho?');
check('lembretes rapido: conta abertos e separa atrasado/hoje/amanha/sem horario',
  falas.join(' ').includes('4 lembrete(s) em aberto')
  && falas.join(' ').includes('1 atrasado(s), 1 pra hoje, 1 pra amanhã e 1 sem horário')
  && lastCard().innerHTML.includes('Lembretes (4 em aberto)')
  && lastCard().innerHTML.includes('1 feito(s) guardado(s)'));
falas.length=0;say('quantos lembretes atrasados?');
check('lembretes rapido: atrasados lista quem venceu',
  falas.join(' ').includes('1 lembrete(s) atrasado(s)')
  && falas.join(' ').includes('pagar o boleto'));
falas.length=0;say('quantos lembretes tenho sem horário?');
check('lembretes rapido: sem horario sem hora inventada',
  falas.join(' ').includes('1 lembrete(s) sem horário')
  && falas.join(' ').includes('trocar a lampada')
  && lastCard().innerHTML.includes('sem horário'));
falas.length=0;say('quantos lembretes pra amanhã?');
check('lembretes rapido: pra amanha direto',
  falas.join(' ').includes('1 lembrete(s) pra amanhã')
  && falas.join(' ').includes('reuniao com a Ana'));
falas.length=0;say('tenho quantos lembretes em aberto?');
check('lembretes rapido: forma tenho quantos em aberto',
  falas.join(' ').includes('4 lembrete(s) em aberto'));
falas.length=0;say('qual é meu próximo lembrete?');
check('lembretes rapido: nao rouba o proximo lembrete',
  falas.join(' ').includes('atrasado'));
falas.length=0;say('meus lembretes');
check('lembretes rapido: nao rouba o meus lembretes',
  falas.join(' ').includes('4 lembrete(s) em aberto'));
vm.runInContext("store.set('lembretes',[{texto:'feito antigo',quando:null,feito:true,avisado:true}]);busy=false",sandbox);
falas.length=0;say('quantos lembretes tenho?');
check('lembretes rapido: so feito nao conta como aberto',
  falas.join(' ').includes('não tem lembrete em aberto')
  && falas.join(' ').includes('1 feito(s) guardado(s)'));
say('ajuda');
check('lembretes rapido: ajuda ensina o comando',
  lastCard().innerHTML.includes('Quantos lembretes tenho?'));

// Anotacoes: contagem rapida e ultima, vazio, nao rouba lista/ata,
// log so com a contagem (nunca o texto).
console.log('\n[anotacoes contagem rapida]');
vm.runInContext("store.set('notas',['comprar pao','ligar pro banco sobre o contrato','revisar a proposta do Gran Veneza']);busy=false",sandbox);
falas.length=0;say('quantas anotações tenho?');
check('anotacoes rapido: conta e diz a mais recente',
  falas.join(' ').includes('3 anotação(ões) guardada(s)')
  && falas.join(' ').includes('revisar a proposta do Gran Veneza')
  && lastCard().innerHTML.includes('Suas anotações (3)'));
falas.length=0;say('qual foi minha última anotação?');
check('anotacoes rapido: ultima direta',
  falas.join(' ').includes('Sua última anotação')
  && falas.join(' ').includes('revisar a proposta do Gran Veneza'));
falas.length=0;say('tenho quantas notas?');
check('anotacoes rapido: forma tenho quantas notas',
  falas.join(' ').includes('3 anotação(ões) guardada(s)'));
falas.length=0;say('o que eu anotei por último?');
check('anotacoes rapido: anotei por ultimo',
  falas.join(' ').includes('revisar a proposta do Gran Veneza'));
falas.length=0;say('minhas anotações');
check('anotacoes rapido: nao rouba a lista completa',
  lastCard().innerHTML.includes('comprar pao')
  && lastCard().innerHTML.includes('ligar pro banco'));
falas.length=0;say('transforma minhas anotações em ata');
check('anotacoes rapido: nao rouba a ata',
  falas.join(' ').includes('Ata montada'));
check('anotacoes rapido: log so com contagem, sem texto da nota',
  (()=>{const log=vm.runInContext("store.get('log',[])",sandbox);
    const entradas=log.filter(e=>String(e.resultado||'').includes('anotações:'));
    return entradas.length>=4
      && entradas.every(e=>!String(e.resultado).includes('Gran Veneza')
        && !String(e.resultado).includes('comprar pao'));})());
vm.runInContext("store.set('notas',[]);busy=false",sandbox);
falas.length=0;say('quantas anotações tenho?');
check('anotacoes rapido: vazio dito como vazio, sem inventar',
  falas.join(' ').includes('ainda não tem anotação guardada'));
falas.length=0;say('qual foi minha última anotação?');
check('anotacoes rapido: ultima sem nota nao inventa',
  falas.join(' ').includes('ainda não tem anotação guardada'));
say('ajuda');
check('anotacoes rapido: ajuda ensina o comando',
  lastCard().innerHTML.includes('Quantas anotações tenho?'));

// Janelas por voz: abertos (foco x espera), guardar todos, fechar
// todos, vazio, nao rouba fechar um so nem a lista de aplicativos.
console.log('\n[janelas por voz]');
vm.runInContext('Object.keys(APPS).forEach(id=>closeApp(id));busy=false',sandbox);
falas.length=0;say('quais aplicativos estão abertos?');
check('janelas: nenhum aberto dito como nenhum, sem inventar',
  falas.join(' ').includes('Nenhum aplicativo aberto agora')
  && Object.keys(APPS()).length===0);
say('abre o aplicativo calculadora');
say('abre o aplicativo bloco de notas');
falas.length=0;say('quais aplicativos estão abertos?');
check('janelas: lista foco e espera do estado real',
  falas.join(' ').includes('2 aplicativo(s) aberto(s)')
  && falas.join(' ').includes('Bloco de notas em foco')
  && falas.join(' ').includes('em espera: Calculadora')
  && lastCard().innerHTML.includes('Aplicativos abertos (2)'));
falas.length=0;say('quantos apps abertos?');
check('janelas: forma quantos apps abertos',
  falas.join(' ').includes('2 aplicativo(s) aberto(s)'));
falas.length=0;say('guarda todos os aplicativos em espera');
check('janelas: guardar todos tira o foco e preserva as janelas',
  emFoco()===null && !!APPS().calc && !!APPS().notas
  && falas.join(' ').includes('Guardei tudo em espera'));
falas.length=0;say('guarda tudo em espera');
check('janelas: guardar de novo diz que ja estava tudo em espera',
  falas.join(' ').includes('Já está tudo em espera')
  && !!APPS().calc && !!APPS().notas);
falas.length=0;say('quais aplicativos estão em espera?');
check('janelas: em espera sem foco dito certo',
  falas.join(' ').includes('nenhum em foco')
  && falas.join(' ').includes('em espera:'));
falas.length=0;say('fecha todos os aplicativos');
check('janelas: fechar todos fecha todas as janelas',
  Object.keys(APPS()).length===0 && emFoco()===null
  && falas.join(' ').includes('Fechei 2 aplicativo(s)'));
falas.length=0;say('fecha tudo');
check('janelas: fechar tudo sem janela nao inventa fechamento',
  falas.join(' ').includes('Não tem aplicativo aberto pra fechar'));
say('abre o aplicativo calculadora');
falas.length=0;say('fecha o aplicativo');
check('janelas: nao rouba o fechar um so',
  !APPS().calc && falas.join(' ').includes('Calculadora fechado'));
falas.length=0;say('quais aplicativos você tem?');
check('janelas: nao rouba a lista de aplicativos do sistema',
  lastCard().innerHTML.includes('Aplicativos do DOTAR'));
check('janelas: log registra abertos/guardar/fechar todos',
  log().some(e=>String(e.resultado||'').includes('aplicativos abertos: 2'))
  && log().some(e=>String(e.resultado||'').includes('todos os aplicativos em espera'))
  && log().some(e=>String(e.resultado||'').includes('todos os aplicativos fechados')));
say('ajuda');
check('janelas: ajuda ensina o comando',
  lastCard().innerHTML.includes('Quais aplicativos estão abertos?'));
vm.runInContext('Object.keys(APPS).forEach(id=>closeApp(id));busy=false',sandbox);

// Aplicativos instalados por voz: lista separando sistema x loja,
// nome específico (sistema, loja instalado, loja não instalado,
// inexistente), sem roubar instalar/lista/abertos.
console.log('\n[aplicativos instalados por voz]');
vm.runInContext('busy=false',sandbox);
falas.length=0;say('quais aplicativos estão instalados?');
check('instalados: conta do registro real, sistema x loja',
  falas.join(' ').includes(vm.runInContext('REGISTRO_APPS.length',sandbox)+' aplicativo(s) instalado(s)')
  && falas.join(' ').includes('padrão do sistema')
  && lastCard().innerHTML.includes('Aplicativos instalados (')
  && lastCard().innerHTML.includes('Instalados pela loja'));
falas.length=0;say('quantos aplicativos instalados eu tenho?');
check('instalados: forma quantos instalados tenho',
  falas.join(' ').includes('aplicativo(s) instalado(s)'));
falas.length=0;say('o aplicativo calculadora está instalado?');
check('instalados: app do sistema dito como padrão do sistema',
  falas.join(' ').includes('Calculadora está instalado')
  && falas.join(' ').includes('padrão do sistema'));
falas.length=0;say('tenho o aplicativo receitas instalado?');
check('instalados: app da loja instalado dito como da loja',
  falas.join(' ').includes('Receitas está instalado')
  && falas.join(' ').includes('instalado pela loja'));
falas.length=0;say('o Meditação está instalado?');
check('instalados: da loja nao instalado oferece instalar com permissoes',
  falas.join(' ').includes('Meditação ainda não está instalado')
  && falas.join(' ').includes('mostro as permissões')
  && !vm.runInContext("REGISTRO_APPS.some(a=>a.id==='meditacao')",sandbox));
falas.length=0;say('o aplicativo foguete espacial está instalado?');
check('instalados: inexistente nao inventa, nem sistema nem loja',
  falas.join(' ').includes('Não achei nenhum aplicativo chamado foguete espacial'));
falas.length=0;say('instala o aplicativo meditação');
check('instalados: nao rouba o instalar (pede aprovacao das permissoes)',
  lastCard().innerHTML.includes('Aprovar e instalar'));
lastCard().querySelector('#instNo').onclick();
vm.runInContext('busy=false',sandbox);
falas.length=0;say('quais aplicativos você tem?');
check('instalados: nao rouba a lista de aplicativos do sistema',
  lastCard().innerHTML.includes('Aplicativos do DOTAR'));
falas.length=0;say('quais aplicativos estão abertos?');
check('instalados: nao rouba os abertos',
  falas.join(' ').includes('aplicativo aberto')||falas.join(' ').includes('aplicativo(s) aberto(s)'));
check('instalados: log registra lista e consultas especificas',
  log().some(e=>String(e.resultado||'').startsWith('aplicativos instalados:'))
  && log().some(e=>String(e.resultado||'').includes('instalado? sim: Calculadora'))
  && log().some(e=>String(e.resultado||'').includes('instalado? não: Meditação')));
say('ajuda');
check('instalados: ajuda ensina o comando',
  lastCard().innerHTML.includes('Quais aplicativos estão instalados?'));

// Alarmes por voz: listar/contar, próximo com quanto falta, hoje/amanhã,
// já tocou x passou sem disparo, vazio sem inventar, sem roubar
// criar/apagar. Horários relativos ao agora pra valer em qualquer hora.
console.log('\n[alarmes por voz]');
const fmtHoraTeste=d=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
const horaFutura=fmtHoraTeste(new Date(Date.now()+90*60000));
const horaPassada=fmtHoraTeste(new Date(Date.now()-90*60000));
const horaPassada2=fmtHoraTeste(new Date(Date.now()-180*60000));
const hojeTeste=vm.runInContext('hojeISO()',sandbox);
vm.runInContext("store.set('alarmes',["+
  "{hora:'"+horaFutura+"',rotulo:'acordar',avisadoEm:''},"+
  "{hora:'"+horaPassada+"',rotulo:'remédio',avisadoEm:'"+hojeTeste+"'},"+
  "{hora:'"+horaPassada2+"',rotulo:'',avisadoEm:''}]);busy=false",sandbox);
falas.length=0;say('meus alarmes');
check('alarmes: lista conta os guardados e nomeia o próximo',
  falas.join(' ').includes('3 alarme(s)')
  && falas.join(' ').includes('das '+horaFutura)
  && lastCard().innerHTML.includes('Meus alarmes (3)'));
falas.length=0;say('quantos alarmes eu tenho?');
check('alarmes: forma quantos alarmes tenho',
  falas.join(' ').includes('3 alarme(s)'));
falas.length=0;say('qual é meu próximo alarme?');
check('alarmes: próximo é o futuro, com quanto falta e o limite da página aberta',
  falas.join(' ').includes('próximo alarme é o das '+horaFutura)
  && falas.join(' ').includes('faltam')
  && falas.join(' ').includes('com a página aberta'));
check('alarmes: já tocou hoje x passou sem disparo distinguidos no cartão',
  lastCard().innerHTML.includes('já tocou hoje')
  && lastCard().innerHTML.includes('hoje já passou sem disparo registrado'));
falas.length=0;say('tenho alarme pra amanhã?');
check('alarmes: amanhã tocam os diários, dito como todo dia',
  falas.join(' ').includes('amanhã tocam 3 alarmes')
  && falas.join(' ').includes('toca todo dia'));
falas.length=0;say('tenho alarme hoje?');
check('alarmes: hoje responde sem inventar (ainda toca ou próximo amanhã)',
  /Hoje ainda toca|Hoje não toca mais/.test(falas.join(' ')));
vm.runInContext("store.set('alarmes',[]);busy=false",sandbox);
falas.length=0;say('qual é meu próximo alarme?');
check('alarmes: vazio não inventa próximo e orienta criar',
  falas.join(' ').includes('nenhum alarme criado')
  && falas.join(' ').includes('cria alarme'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('cria alarme às 6h15 para treinar');
check('alarmes: não rouba o criar alarme',
  (stored('alarmes')||[]).some(a=>a.hora==='06:15')
  && falas.join(' ').includes('Alarme criado'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('apaga o alarme das 6h15');
check('alarmes: não rouba o apagar reforçado (não apaga direto)',
  (stored('alarmes')||[]).length===1
  && log().some(e=>e.nivel==='reforçada'
    && String(e.resultado||'').includes('aguardando conferência da lista: alarme')));
vm.runInContext("cancelaApagarAlarme();store.set('alarmes',[]);busy=false",sandbox);
check('alarmes: log registra contagem e próximo, sem rótulo',
  log().some(e=>String(e.resultado||'').startsWith('alarmes: 3'))
  && log().some(e=>String(e.resultado||'').startsWith('próximo alarme: '+horaFutura)));
say('ajuda');
check('alarmes: ajuda ensina o comando',
  lastCard().innerHTML.includes('qual é meu próximo alarme?'));

// Finanças por voz: conferir saldo/ganhos/gastos hoje, ontem, semana e
// mês, últimos lançamentos, vazio sem inventar, inválido fora da conta,
// sem roubar lançar nem o pagar reforçado. Datas relativas ao hojeISO.
console.log('\n[finanças por voz]');
const isoMenosDias=n=>new Date(Date.parse(hojeTeste+'T00:00:00Z')-n*86400000)
  .toISOString().slice(0,10);
vm.runInContext("store.set('financas',["+
  "{tipo:'ganho',valor:100,descricao:'corrida teste',data:'"+hojeTeste+"'},"+
  "{tipo:'gasto',valor:30,descricao:'gasolina teste',data:'"+hojeTeste+"'},"+
  "{tipo:'ganho',valor:50,descricao:'corrida ontem',data:'"+isoMenosDias(1)+"'},"+
  "{tipo:'gasto',valor:20,descricao:'lanche ontem',data:'"+isoMenosDias(1)+"'},"+
  "{tipo:'gasto',valor:'abc',descricao:'quebrado',data:'"+hojeTeste+"'}"+
  "]);busy=false",sandbox);
falas.length=0;say('qual é meu saldo hoje?');
check('finanças: saldo de hoje é ganhos menos gastos, com cartão',
  falas.join(' ').includes('saldo hoje é R$ 70,00')
  && lastCard().innerHTML.includes('Finanças — hoje (2 lançamento(s))')
  && lastCard().innerHTML.includes('Saldo dos lançamentos'));
check('finanças: inválido fica fora da conta e é dito',
  lastCard().innerHTML.includes('fora da conta'));
falas.length=0;say('quanto ganhei hoje?');
check('finanças: ganhos de hoje separados dos gastos',
  falas.join(' ').includes('ganhou R$ 100,00 hoje')
  && falas.join(' ').includes('Gastos no mesmo período: R$ 30,00'));
falas.length=0;say('quanto gastei ontem?');
check('finanças: gastos de ontem sem misturar hoje',
  falas.join(' ').includes('gastou R$ 20,00 ontem')
  && falas.join(' ').includes('saldo: R$ 30,00'));
falas.length=0;say('quanto ganhei essa semana?');
check('finanças: semana soma últimos 7 dias',
  falas.join(' ').includes('ganhou R$ 150,00 nos últimos 7 dias'));
falas.length=0;say('qual é meu saldo do mês?');
check('finanças: mês responde com limite honesto no cartão',
  /saldo neste mês é R\$/.test(falas.join(' '))
  && lastCard().innerHTML.includes('não leio banco nem aplicativo de corrida'));
falas.length=0;say('últimos lançamentos');
check('finanças: últimos lançamentos lista no cartão sem período dito',
  falas.join(' ').includes('últimos lançamentos nos últimos 7 dias')
  && lastCard().innerHTML.includes('gasolina teste'));
check('finanças: log registra período/foco/contagem, sem descrição',
  log().some(e=>String(e.resultado||'').startsWith('finanças consulta: hoje/saldo'))
  && !log().some(e=>String(e.resultado||'').startsWith('finanças consulta')
    && String(e.resultado||'').includes('gasolina')));
vm.runInContext("store.set('financas',[]);busy=false",sandbox);
falas.length=0;say('qual é meu saldo hoje?');
check('finanças: vazio não inventa saldo e orienta lançar',
  falas.join(' ').includes('nenhum lançamento hoje')
  && falas.join(' ').includes('não invento saldo'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('lança gasto de 30 reais de gasolina');
check('finanças: não rouba o lançar gasto',
  (stored('financas')||[]).length===1
  && falas.join(' ').includes('lançado'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('paga o boleto de 100 reais');
check('finanças: não rouba o pagar reforçado (não movimenta)',
  (stored('financas')||[]).length===1
  && log().some(e=>e.nivel==='reforçada'));
say('ajuda');
check('finanças: ajuda ensina o comando',
  lastCard().innerHTML.includes('Qual é meu saldo hoje?'));
vm.runInContext("store.set('financas',[]);busy=false",sandbox);


// Saúde por voz: conferir água/peso/passos, resumo, registrar peso e
// passos por voz, vazio sem inventar, faixa inválida não grava, sem
// roubar "bebi um copo de água" e sem valor de saúde no log.
console.log('\n[saúde por voz]');
vm.runInContext("store.set('saude',{agua:{},pesos:[],passos:{}});busy=false",sandbox);
falas.length=0;say('quantos copos de água bebi hoje?');
check('saúde: água vazia dita como nenhum registro, sem inventar',
  falas.join(' ').includes('Nenhum copo de água registrado hoje'));
falas.length=0;say('quantos passos dei hoje?');
check('saúde: passos sem registro não vira zero inventado',
  falas.join(' ').includes('ainda não registrou passos hoje')
  && falas.join(' ').includes('não invento número'));
falas.length=0;say('qual é meu último peso?');
check('saúde: peso sem registro orienta registrar',
  falas.join(' ').includes('ainda não registrou peso'));
vm.runInContext("busy=false",sandbox);
falas.length=0;say('bebi um copo de água');
check('saúde: não rouba o registrar água que já existia',
  (stored('saude').agua[hojeTeste]||0)===1
  && falas.join(' ').includes('1 copo(s) de água hoje'));
falas.length=0;say('quantos copos bebi hoje?');
check('saúde: confere copos de hoje com cartão e limite honesto',
  falas.join(' ').includes('registrou 1 copo(s) de água hoje')
  && lastCard().innerHTML.includes('Saúde — hoje')
  && lastCard().innerHTML.includes('não é conselho médico'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('registra meu peso 82,5 quilos');
check('saúde: registra peso por voz com vírgula decimal',
  stored('saude').pesos.length===1
  && Number(stored('saude').pesos[0].valor)===82.5
  && falas.join(' ').includes('82,5 quilos'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('registra meu peso 80 quilos');
falas.length=0;say('qual é meu último peso?');
check('saúde: último peso com diferença factual pro anterior',
  falas.join(' ').includes('último peso registrado é 80 quilos')
  && falas.join(' ').includes('2,5 quilos a menos'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('registra 8.000 passos');
check('saúde: registra passos por voz com ponto de milhar',
  stored('saude').passos[hojeTeste]===8000
  && falas.join(' ').includes('8000 passo(s) registrados hoje'));
falas.length=0;say('como tá minha saúde hoje?');
check('saúde: resumo junta água, passos e peso registrados',
  falas.join(' ').includes('1 copo(s) de água')
  && falas.join(' ').includes('8000 passo(s)')
  && falas.join(' ').includes('último peso de 80 quilos'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('registra meu peso 999 quilos');
check('saúde: peso fora da faixa não grava',
  stored('saude').pesos.length===2
  && falas.join(' ').includes('não registrei nada'));
check('saúde: log registra tipo, nunca o valor de saúde',
  log().some(e=>String(e.resultado||'').startsWith('saúde consulta: peso'))
  && log().some(e=>String(e.resultado||'').startsWith('saúde registro: peso'))
  && !log().some(e=>String(e.resultado||'').startsWith('saúde')
    && /82|8000/.test(String(e.comando||'')+String(e.resultado||''))));
say('ajuda');
check('saúde: ajuda ensina os comandos',
  lastCard().innerHTML.includes('quantos passos dei hoje?'));
vm.runInContext("store.set('saude',{agua:{},pesos:[],passos:{}});busy=false",sandbox);


// Segurança (nova ordem do Pedro, 02/01/2027): tela de bloqueio passo 1.
// Sem WebAuthn no ambiente falso: status declara o limite, bloquear sem
// digital cadastrada não bloqueia nem finge, bloqueado recusa comando sem
// registrar o conteúdo, desbloquear sem digital utilizável continua
// bloqueado. Nada de biometria fingida.
console.log('\n[segurança — tela de bloqueio]');
vm.runInContext("store.set('seguranca',{});busy=false",sandbox);
falas.length=0;say('status da segurança');
check('segurança: status mostra desbloqueado e digital indisponível sem fingir',
  falas.join(' ').includes('tela desbloqueada')
  && falas.join(' ').includes('indisponível neste aparelho')
  && lastCard().innerHTML.includes('Status da segurança')
  && lastCard().innerHTML.includes('não vou fingir leitura de digital'));
check('segurança: status declara voz local, digital como trava',
  falas.join(' ').includes('sem enviar sua voz pra servidor')
  && lastCard().innerHTML.includes('Voz é conveniência, não cofre'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('bloqueia o Dot');
check('segurança: sem digital cadastrada não bloqueia nem tranca o dono',
  !(stored('seguranca')||{}).bloqueado
  && falas.join(' ').includes('Ainda não bloqueio')
  && log().some(e=>String(e.resultado||'').includes('não bloqueou: segunda etapa')));
vm.runInContext("store.set('seguranca',{bloqueado:true,digitalCadastrada:false,credencialId:null});busy=false",sandbox);
falas.length=0;say('como tá meu dia');
check('segurança: bloqueado recusa comando sem executar',
  falas.join(' ').includes('Estou bloqueado')
  && falas.join(' ').includes('Não executo comando nenhum'));
check('segurança: log da recusa é genérico, sem o conteúdo do comando',
  log().some(e=>e.comando==='comando com tela bloqueada'
    && String(e.resultado||'').includes('conteúdo não registrado'))
  && !log().some(e=>e.comando==='comando com tela bloqueada'
    && String(e.resultado||'').includes('meu dia')));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('desbloqueia');
check('segurança: desbloquear sem digital utilizável continua bloqueado',
  (stored('seguranca')||{}).bloqueado===true
  && falas.join(' ').includes('Continuo bloqueado')
  && falas.join(' ').includes('não vou fingir desbloqueio'));
vm.runInContext("store.set('seguranca',{bloqueado:false,digitalCadastrada:true,credencialId:'credencial-de-teste'});busy=false",sandbox);
falas.length=0;say('bloqueia o Dot');
check('segurança: com digital cadastrada, bloqueia de verdade',
  (stored('seguranca')||{}).bloqueado===true
  && falas.join(' ').includes('Bloqueado'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('status da segurança');
check('segurança: status funciona mesmo bloqueado',
  falas.join(' ').includes('tela bloqueada')
  && falas.join(' ').includes('digital cadastrada'));
vm.runInContext('busy=false',sandbox);
falas.length=0;say('paga o boleto de 100 reais');
check('segurança: bloqueado não abre nem a confirmação reforçada',
  falas.join(' ').includes('Estou bloqueado')
  && !lastCard().innerHTML.includes('Etapa 1 de 2'));
vm.runInContext("store.set('seguranca',{});busy=false",sandbox);
say('ajuda');
check('segurança: ajuda ensina bloquear/desbloquear/status',
  lastCard().innerHTML.includes('Bloqueia o Dot / desbloqueia / status da segurança'));
vm.runInContext("store.set('seguranca',{});busy=false",sandbox);


// Segurança — backup cifrado: AES-GCM + PBKDF2 com senha digitada.
// O arquivo não pode conter o conteúdo legível, senha errada não abre
// nem restaura, a certa entra no fluxo de confirmação em duas etapas,
// e a senha nunca aparece no log nem nas falas.
console.log('\n[segurança — backup cifrado]');
(async () => {
  try {
    vm.runInContext("store.set('seguranca',{});store.set('notas',['nota secreta do backup cifrado']);busy=false", sandbox);
    const senhaTeste = 'frase-senha-de-teste-123';
    const envelope = await vm.runInContext(
      'cifraBackup(' + JSON.stringify(senhaTeste) + ')', sandbox);
    const envelopeTexto = JSON.stringify(envelope);
    check('backup cifrado: envelope AES-GCM/PBKDF2 sem conteúdo legível',
      envelope.tipo === 'backup-cifrado'
      && envelope.cifra.nome === 'AES-GCM'
      && envelope.kdf.nome === 'PBKDF2'
      && envelope.kdf.iteracoes >= 100000
      && !envelopeTexto.includes('nota secreta do backup cifrado')
      && !envelopeTexto.includes(senhaTeste));
    const aberto = await vm.runInContext(
      'decifraBackup(' + envelopeTexto + ',' + JSON.stringify(senhaTeste) + ')', sandbox);
    check('backup cifrado: senha certa decifra o backup original',
      aberto.tipo === 'backup'
      && aberto.dados.notas.includes('nota secreta do backup cifrado'));
    let senhaErradaAbriu = false;
    try {
      await vm.runInContext(
        'decifraBackup(' + envelopeTexto + ',"senha-errada-456")', sandbox);
      senhaErradaAbriu = true;
    } catch (e) {}
    check('backup cifrado: senha errada não abre', !senhaErradaAbriu);

    falas.length = 0;
    vm.runInContext('busy=false', sandbox);
    say('faz backup cifrado');
    check('backup cifrado: comando pede senha digitada, nunca falada',
      lastCard().innerHTML.includes('Backup cifrado com senha')
      && lastCard().innerHTML.includes('type="password"')
      && falas.join(' ').includes('Não fala a senha em voz alta')
      && falas.join(' ').includes('nem eu consigo recuperar'));
    vm.runInContext("document.getElementById('bkSenha').value='curta';"
      + "document.getElementById('bkSenha2').value='curta';busy=false", sandbox);
    falas.length = 0;
    await vm.runInContext('confirmaBackupCifrado()', sandbox);
    check('backup cifrado: senha curta recusada sem gerar arquivo',
      falas.join(' ').includes('Senha curta demais')
      && log().some(e => String(e.resultado || '').includes('senha curta recusada')));
    vm.runInContext("document.getElementById('bkSenha').value=" + JSON.stringify(senhaTeste) + ';'
      + "document.getElementById('bkSenha2').value='outra-frase-789';busy=false", sandbox);
    falas.length = 0;
    await vm.runInContext('confirmaBackupCifrado()', sandbox);
    check('backup cifrado: senhas que não conferem não geram arquivo',
      falas.join(' ').includes('As senhas não conferem'));

    // Restaurar: arquivo cifrado pede senha; errada não restaura,
    // certa cai na conferência item a item (etapa 1), sem restaurar ainda.
    vm.runInContext("store.set('notas',['nota atual']);busy=false", sandbox);
    falas.length = 0;
    vm.runInContext('processaTextoBackup(' + JSON.stringify(envelopeTexto)
      + ",'restaura o backup');busy=false", sandbox);
    check('backup cifrado: restaurar pede a senha digitada antes de qualquer mudança',
      lastCard().innerHTML.includes('Backup cifrado — digita a senha')
      && stored('notas').includes('nota atual'));
    vm.runInContext("document.getElementById('bkSenhaRestaurar').value='senha-errada-456';busy=false", sandbox);
    falas.length = 0;
    await vm.runInContext('confirmaSenhaBackupCifrado()', sandbox);
    check('backup cifrado: senha errada na restauração não muda nada',
      falas.join(' ').includes('Essa senha não abriu o backup')
      && stored('notas').includes('nota atual')
      && !stored('notas').includes('nota secreta do backup cifrado'));
    vm.runInContext("document.getElementById('bkSenhaRestaurar').value="
      + JSON.stringify(senhaTeste) + ';busy=false', sandbox);
    falas.length = 0;
    await vm.runInContext('confirmaSenhaBackupCifrado()', sandbox);
    check('backup cifrado: senha certa abre e pede conferência, ainda sem restaurar',
      lastCard().innerHTML.includes('Restaurar backup — etapa 1 de 2')
      && stored('notas').includes('nota atual'));
    vm.runInContext('bkCancelar(1);busy=false', sandbox);
    check('backup cifrado: cancelar mantém os dados atuais',
      stored('notas').includes('nota atual'));
    check('backup cifrado: senha nunca vai pro log nem pras falas',
      !JSON.stringify(log()).includes(senhaTeste)
      && !falas.join(' ').includes(senhaTeste));
    say('ajuda');
    check('backup cifrado: ajuda ensina o comando',
      lastCard().innerHTML.includes('Faz backup cifrado / restaura o backup'));
    vm.runInContext("store.set('seguranca',{bloqueado:true,digitalCadastrada:true,credencialId:'credencial-de-teste'});busy=false", sandbox);
    falas.length = 0;
    say('faz backup cifrado');
    check('backup cifrado: tela bloqueada recusa também o backup cifrado',
      falas.join(' ').includes('Estou bloqueado')
      && !lastCard().innerHTML.includes('Backup cifrado com senha'));
    vm.runInContext("store.set('seguranca',{});busy=false", sandbox);
  } catch (e) {
    failed++;
    console.log('FALHA backup cifrado: exceção inesperada — ' + (e && e.stack || e));
  }

  // Segurança — reconhecimento de voz local (CAM++ embutido): cadastro
  // com assinatura, verificação aceita/recusa, tentativas limitadas,
  // áudio nunca guardado, sem modelo/cadastro nunca aceita.
  console.log('\n[segurança — voz do dono (CAM++ local)]');
  try {
    vm.runInContext("store.set('seguranca',{});busy=false", sandbox);
    // Matemática de comparação
    check('voz: cosseno de vetores iguais é 1',
      vm.runInContext('similaridadeCosseno([1,0,0],[1,0,0])', sandbox) === 1);
    check('voz: cosseno de vetores opostos é -1',
      vm.runInContext('similaridadeCosseno([1,0],[-1,0])', sandbox) === -1);
    check('voz: cosseno sem vetor válido é nulo, não placar inventado',
      vm.runInContext('similaridadeCosseno(null,[1])===null&&similaridadeCosseno([0,0],[1,0])===null', sandbox));
    check('voz: sem placar a decisão é sem-modelo, nunca aceita',
      vm.runInContext("decideVozDono(null)==='sem-modelo'&&decideVozDono(undefined)==='sem-modelo'", sandbox));
    check('voz: limiar provisório aceita acima e recusa abaixo',
      vm.runInContext("decideVozDono(0.9)==='aceita'&&decideVozDono(0.2)==='recusa'", sandbox));
    // Verificação com embeddings de teste: aceita o dono, recusa impostor,
    // e só a decisão sai (placar não é exposto)
    check('voz: verificação aceita embedding igual ao cadastro',
      vm.runInContext("avaliaVerificacaoVoz([1,0,0],[1,0,0]).decisao==='aceita'", sandbox));
    check('voz: verificação recusa embedding de outra pessoa',
      vm.runInContext("avaliaVerificacaoVoz([0,1,0],[1,0,0]).decisao==='recusa'", sandbox));
    check('voz: verificação sem embedding nunca aceita',
      vm.runInContext("avaliaVerificacaoVoz(null,[1,0,0]).decisao==='sem-modelo'", sandbox));
    check('voz: verificação não expõe placar',
      vm.runInContext("!('placar' in avaliaVerificacaoVoz([1,0,0],[1,0,0]))", sandbox));
    // Média de embeddings normalizada (assinatura do cadastro)
    check('voz: média de embeddings sai normalizada',
      vm.runInContext("(()=>{const m=mediaEmbeddingsVoz([[3,0],[0,4]]);return Math.abs(Math.hypot(m[0],m[1])-1)<1e-9})()", sandbox));
    // Front-end fbank: forma certa, valores finitos, média removida
    check('voz: fbank gera quadros x 80 finitos com média ~0 por bin',
      vm.runInContext(`(()=>{const sr=16000,x=new Float32Array(sr*2);
        for(let i=0;i<x.length;i++)x[i]=0.3*Math.sin(2*Math.PI*150*i/sr)+0.15*Math.sin(2*Math.PI*450*i/sr);
        const fb=fbankVoz(x);let finito=true,media0=0;
        for(let i=0;i<fb.dados.length;i++)if(!isFinite(fb.dados[i]))finito=false;
        for(let q=0;q<fb.quadros;q++)media0+=fb.dados[q*80];
        return fb.dim===80&&fb.quadros>150&&finito&&Math.abs(media0/fb.quadros)<1e-4})()`, sandbox));
    check('voz: fbank de áudio curto demais não inventa quadro',
      vm.runInContext('fbankVoz(new Float32Array(100)).quadros===0', sandbox));
    // Frase-desafio sai da lista
    check('voz: frase-desafio é sorteada da lista',
      vm.runInContext('FRASES_DESAFIO_VOZ.includes(escolheFraseDesafioVoz(0.99))', sandbox));
    // Tentativas limitadas: 3 falhas pausam por 5 min
    check('voz: 3 falhas seguidas pausam a verificação por voz',
      vm.runInContext(`(()=>{let tent={falhas:0,bloqueadoAte:0};const agora=1000000;
        tent=registraFalhaVoz(tent,agora);tent=registraFalhaVoz(tent,agora);
        if(!podeVerificarVoz(tent,agora).ok)return false;
        tent=registraFalhaVoz(tent,agora);
        return !podeVerificarVoz(tent,agora).ok
          && podeVerificarVoz(tent,agora+5*60*1000+1).ok})()`, sandbox));
    // Avaliação da amostra de cadastro
    check('voz: amostra curta demais é recusada',
      vm.runInContext("avaliaAmostraVoz([0.1,0.1,0.1],800).ok===false", sandbox));
    check('voz: amostra só de silêncio é recusada',
      vm.runInContext("avaliaAmostraVoz(Array(40).fill(0.001),4000).ok===false", sandbox));
    check('voz: amostra com voz de verdade passa',
      vm.runInContext("avaliaAmostraVoz(Array(40).fill(0.08),4000).ok===true", sandbox));
    // Sem microfone no harness: declara o limite, nada cadastrado
    falas.length = 0;
    say('cadastra minha voz');
    check('voz: sem microfone declara o limite e não cadastra nada',
      falas.join(' ').includes('não me dá o microfone')
      && !(stored('seguranca') || {}).vozDono);
    // Verificar sem cadastro: nunca aceita fingindo
    falas.length = 0;
    say('verifica minha voz');
    check('voz: verificar sem cadastro declara e não aceita ninguém',
      falas.join(' ').includes('ainda não está cadastrada')
      && falas.join(' ').includes('não vou fingir'));
    // Amostra sem assinatura do modelo não conta (sem fingir cadastro)
    vm.runInContext('registraAmostraVoz(Array(40).fill(0.08),4000,null);busy=false', sandbox);
    check('voz: amostra sem assinatura do modelo não entra no cadastro',
      !((stored('seguranca') || {}).vozDono || {}).amostras);
    // Cadastro com embeddings: guarda só a assinatura média, nenhum áudio
    const emb = "(()=>{const v=new Array(192).fill(0);v[0]=1;return v})()";
    vm.runInContext(`registraAmostraVoz(Array(40).fill(0.08),4000,${emb});busy=false`, sandbox);
    vm.runInContext(`registraAmostraVoz(Array(40).fill(0.08),4100,${emb});busy=false`, sandbox);
    falas.length = 0;
    vm.runInContext(`registraAmostraVoz(Array(40).fill(0.08),3900,${emb});busy=false`, sandbox);
    const vozCad = (stored('seguranca') || {}).vozDono || {};
    check('voz: 3 amostras com assinatura completam o cadastro',
      vozCad.amostras === 3 && !!vozCad.cadastradaEm
      && Array.isArray(vozCad.embedding) && vozCad.embedding.length === 192
      && falas.join(' ').includes('Voz cadastrada'));
    check('voz: cadastro guarda assinatura, nenhum áudio nem embeddings soltos',
      vozCad.modeloInstalado === true
      && !('audio' in vozCad) && !('amostra' in vozCad) && !('embeddings' in vozCad));
    check('voz: cadastro completo é reconhecido como cadastrado',
      vm.runInContext('vozCadastradaComEmbedding()===true', sandbox));
    // Status declara modelo local e digital como trava
    falas.length = 0;
    say('status da segurança');
    check('voz: status declara modelo local e voz sozinha não destrava',
      lastCard().innerHTML.includes('modelo CAM++ local')
      && falas.join(' ').includes('voz sozinha nunca destrava'));
    // Amostra ruim não conta
    vm.runInContext("store.set('seguranca',{});busy=false", sandbox);
    vm.runInContext(`registraAmostraVoz(Array(40).fill(0.001),4000,${emb});busy=false`, sandbox);
    check('voz: amostra de silêncio não entra no cadastro',
      !((stored('seguranca') || {}).vozDono || {}).amostras);
    // Apagar cadastro: confirmação reforçada em duas etapas
    vm.runInContext(`store.set('seguranca',{vozDono:{amostras:3,duracoesMs:[4000,4100,3900],modeloInstalado:true,embedding:${emb}}});busy=false`, sandbox);
    say('apaga minha voz');
    check('voz: apagar pede conferência etapa 1 sem apagar ainda',
      lastCard().innerHTML.includes('etapa 1 de 2')
      && !!((stored('seguranca') || {}).vozDono || {}).amostras);
    vm.runInContext('confirmaApagaVoz();busy=false', sandbox);
    check('voz: etapa 2 pede confirmar mesmo assim, ainda sem apagar',
      lastCard().innerHTML.includes('etapa 2 de 2')
      && !!((stored('seguranca') || {}).vozDono || {}).amostras);
    vm.runInContext('apagaVozMesmo();busy=false', sandbox);
    check('voz: confirmar mesmo assim apaga o cadastro',
      !(stored('seguranca') || {}).vozDono);
    // Tela bloqueada: cadastrar voz recusado; desbloquear sem voz
    // cadastrada cai direto na digital (sem digital utilizável aqui,
    // continua bloqueado sem fingir)
    vm.runInContext("store.set('seguranca',{bloqueado:true,digitalCadastrada:true,credencialId:'credencial-de-teste'});busy=false", sandbox);
    falas.length = 0;
    say('cadastra minha voz');
    check('voz: tela bloqueada recusa cadastrar voz',
      falas.join(' ').includes('Estou bloqueado')
      && !(stored('seguranca') || {}).vozDono);
    falas.length = 0;
    say('desbloqueia');
    check('voz: bloqueado sem voz cadastrada vai pra digital e não finge',
      falas.join(' ').includes('Continuo bloqueado')
      && (stored('seguranca') || {}).bloqueado === true);
    vm.runInContext("store.set('seguranca',{});busy=false", sandbox);
    say('ajuda');
    check('voz: ajuda ensina o comando com o limite declarado',
      lastCard().innerHTML.includes('Cadastra minha voz / verifica minha voz')
      && lastCard().innerHTML.includes('voz sozinha nunca destrava'));
  } catch (e) {
    failed++;
    console.log('FALHA voz do dono: exceção inesperada — ' + (e && e.stack || e));
  }

  // Segurança — cofre local: dados criados no aparelho cifrados no
  // armazenamento (AES-GCM + PBKDF2, senha digitada), trancado recusa
  // comando e não sobrescreve o cifrado, senha errada não abre, backup
  // trancado não sai incompleto, desativar devolve o legível em 2 etapas.
  console.log('\n[segurança — cofre local]');
  try {
    const senhaCofre = 'frase-senha-do-cofre-789';
    vm.runInContext("store.set('seguranca',{});"
      + "store.set('notas',['nota secreta do cofre']);busy=false", sandbox);
    falas.length = 0;
    say('ativa o cofre local');
    check('cofre: ativar pede senha digitada, nunca falada, sem recuperação',
      lastCard().innerHTML.includes('Ativar o cofre local')
      && lastCard().innerHTML.includes('type="password"')
      && falas.join(' ').includes('Não fala a senha em voz alta')
      && falas.join(' ').includes('nem eu consigo recuperar'));
    vm.runInContext("document.getElementById('cofreSenha').value='curta';"
      + "document.getElementById('cofreSenha2').value='curta';busy=false", sandbox);
    falas.length = 0;
    await vm.runInContext('confirmaAtivaCofre()', sandbox);
    check('cofre: senha curta não ativa nem apaga o legível',
      falas.join(' ').includes('Senha curta demais')
      && !storage.has('dotar-cofreMeta')
      && stored('notas').includes('nota secreta do cofre'));
    vm.runInContext("document.getElementById('cofreSenha').value="
      + JSON.stringify(senhaCofre) + ';'
      + "document.getElementById('cofreSenha2').value='outra-frase-123';busy=false", sandbox);
    falas.length = 0;
    await vm.runInContext('confirmaAtivaCofre()', sandbox);
    check('cofre: senhas que não conferem não ativam',
      falas.join(' ').includes('As senhas não conferem')
      && !storage.has('dotar-cofreMeta'));
    vm.runInContext("document.getElementById('cofreSenha').value="
      + JSON.stringify(senhaCofre) + ';'
      + "document.getElementById('cofreSenha2').value="
      + JSON.stringify(senhaCofre) + ';busy=false', sandbox);
    falas.length = 0;
    await vm.runInContext('confirmaAtivaCofre()', sandbox);
    const envelopeNotas = storage.get('dotar-cofre:notas') || '';
    check('cofre: ativar cifra e apaga a cópia legível do armazenamento',
      falas.join(' ').includes('Cofre local ativado')
      && storage.has('dotar-cofreMeta')
      && !storage.has('dotar-notas')
      && envelopeNotas.length > 20
      && !envelopeNotas.includes('nota secreta do cofre')
      && !envelopeNotas.includes(senhaCofre));
    check('cofre: aberto, a casca lê o dado decifrado da memória',
      vm.runInContext("store.get('notas',[]).includes('nota secreta do cofre')", sandbox) === true);
    vm.runInContext('busy=false', sandbox);
    say('anota segredo novo do cofre');
    await vm.runInContext('aguardaCofre()', sandbox);
    check('cofre: gravação nova recifra e a pilha de desfazer também é cifrada',
      !(storage.get('dotar-cofre:notas') || '').includes('segredo novo do cofre')
      && !storage.has('dotar-notas')
      && !storage.has('dotar-desfazer')
      && (storage.get('dotar-cofre:desfazer') || '').length > 20);
    vm.runInContext('busy=false', sandbox);
    say('status da segurança');
    check('cofre: status declara cofre aberto e o que fica fora',
      lastCard().innerHTML.includes('Cofre local')
      && lastCard().innerHTML.includes('ativado e aberto')
      && lastCard().innerHTML.includes('Fora do cofre'));
    vm.runInContext('busy=false', sandbox);
    falas.length = 0;
    say('tranca o cofre');
    check('cofre: trancar fecha e apaga o decifrado da memória',
      falas.join(' ').includes('Cofre trancado')
      && vm.runInContext("store.get('notas',[]).length", sandbox) === 0);
    const envelopeAntes = storage.get('dotar-cofre:notas');
    check('cofre: trancado, gravação não sobrescreve o cifrado',
      vm.runInContext("store.set('notas',['tentativa'])", sandbox) === false
      && storage.get('dotar-cofre:notas') === envelopeAntes);
    vm.runInContext('busy=false', sandbox);
    falas.length = 0;
    say('minhas anotações');
    check('cofre: trancado recusa comando sem executar e pede a senha digitada',
      falas.join(' ').includes('cofre local está trancado')
      && lastCard().innerHTML.includes('type="password"')
      && !lastCard().innerHTML.includes('nota secreta do cofre')
      && log().some(e => String(e.comando || '').includes('comando com cofre trancado')));
    vm.runInContext('busy=false', sandbox);
    falas.length = 0;
    say('faz backup');
    check('cofre: backup trancado é recusado no portão, não sai incompleto',
      falas.join(' ').includes('cofre local está trancado')
      && !lastCard().innerHTML.includes('Backup do Dot AR'));
    vm.runInContext("document.getElementById('cofreSenhaAbrir').value='senha-errada-456';busy=false", sandbox);
    falas.length = 0;
    await vm.runInContext('confirmaAbreCofre()', sandbox);
    check('cofre: senha errada não abre nem decifra nada',
      falas.join(' ').includes('não abriu o cofre')
      && vm.runInContext("store.get('notas',[]).length", sandbox) === 0);
    vm.runInContext("document.getElementById('cofreSenhaAbrir').value="
      + JSON.stringify(senhaCofre) + ';busy=false', sandbox);
    falas.length = 0;
    await vm.runInContext('confirmaAbreCofre()', sandbox);
    check('cofre: senha certa abre e devolve os dados',
      falas.join(' ').includes('Cofre aberto')
      && vm.runInContext("store.get('notas',[]).includes('nota secreta do cofre')", sandbox) === true
      && vm.runInContext("store.get('notas',[]).includes('segredo novo do cofre')", sandbox) === true);
    check('cofre: senha nunca vai pro log nem pras falas',
      !JSON.stringify(log()).includes(senhaCofre)
      && !falas.join(' ').includes(senhaCofre));
    vm.runInContext('busy=false', sandbox);
    falas.length = 0;
    say('desativa o cofre');
    check('cofre: desativar pede conferência etapa 1 sem decifrar ainda',
      lastCard().innerHTML.includes('Desativar o cofre local — etapa 1 de 2')
      && storage.has('dotar-cofreMeta')
      && !storage.has('dotar-notas'));
    vm.runInContext('confirmaDesativaCofre();busy=false', sandbox);
    check('cofre: etapa 2 pede confirmar mesmo assim, ainda cifrado',
      lastCard().innerHTML.includes('etapa 2 de 2')
      && storage.has('dotar-cofreMeta'));
    await vm.runInContext('desativaCofreMesmo()', sandbox);
    check('cofre: confirmar mesmo assim devolve o legível e apaga os envelopes',
      !storage.has('dotar-cofreMeta')
      && !storage.has('dotar-cofre:notas')
      && stored('notas').includes('nota secreta do cofre'));
    vm.runInContext("store.set('notas',['nota atual']);busy=false", sandbox);
    say('ajuda');
    check('cofre: ajuda ensina o comando com o limite declarado',
      lastCard().innerHTML.includes('Ativa o cofre local / abre o cofre / tranca o cofre')
      && lastCard().innerHTML.includes('nem eu abro'));
  } catch (e) {
    failed++;
    console.log('FALHA cofre local: exceção inesperada — ' + (e && e.stack || e));
  }


  // Segurança — bloqueio automático por inatividade: padrão 5 min,
  // ajustável por voz (1–120 ou desligado), tranca tela só com digital
  // cadastrada e cofre aberto; sem digital nem cofre não finge proteção;
  // bloqueado não muda o ajuste; não tranca antes do prazo.
  console.log('\n[segurança — bloqueio automático]');
  try {
    vm.runInContext("store.set('seguranca',{});busy=false;speakingNow=false", sandbox);
    falas.length = 0;
    say('status da segurança');
    check('auto-bloqueio: padrão de 5 min aparece no status com o limite honesto',
      lastCard().innerHTML.includes('Bloqueio automático')
      && lastCard().innerHTML.includes('configurado pra 5 min sem uso')
      && lastCard().innerHTML.includes('não há o que trancar sozinho')
      && falas.join(' ').includes('Bloqueio automático em 5 minutos'));
    vm.runInContext('busy=false', sandbox);
    falas.length = 0;
    say('bloqueio automático de 10 minutos');
    check('auto-bloqueio: definir por voz grava e declara que sem digital/cofre não tranca',
      (stored('seguranca') || {}).autoBloqueioMinutos === 10
      && falas.join(' ').includes('Bloqueio automático em 10 minutos')
      && falas.join(' ').includes('não há o que trancar sozinho'));
    vm.runInContext('busy=false', sandbox);
    falas.length = 0;
    say('bloqueio automático de 200 minutos');
    check('auto-bloqueio: fora da faixa (1–120) recusa e mantém o ajuste',
      (stored('seguranca') || {}).autoBloqueioMinutos === 10
      && falas.join(' ').includes('de 1 a 120 minutos'));
    vm.runInContext('busy=false', sandbox);
    falas.length = 0;
    say('bloqueia sozinho depois de cinco minutos');
    check('auto-bloqueio: número por extenso também ajusta',
      (stored('seguranca') || {}).autoBloqueioMinutos === 5
      && falas.join(' ').includes('em 5 minutos'));
    vm.runInContext('busy=false', sandbox);
    falas.length = 0;
    say('em quanto tempo você bloqueia sozinho?');
    check('auto-bloqueio: consulta de estado responde o prazo',
      falas.join(' ').includes('Bloqueio automático em 5 minutos'));
    // Sem digital nem cofre: prazo vencido não bloqueia nem gera log repetido
    const logsAutoAntes = log().filter(e => e.comando === 'bloqueio automático').length;
    vm.runInContext('registraAtividadeDot(1000000);busy=false;speakingNow=false', sandbox);
    check('auto-bloqueio: sem digital nem cofre, vencido não finge trava',
      vm.runInContext('verificaAutoBloqueio(1000000 + 10*60000)', sandbox) === false
      && !(stored('seguranca') || {}).bloqueado
      && log().filter(e => e.comando === 'bloqueio automático').length === logsAutoAntes);
    // Com digital cadastrada: antes do prazo não tranca, no prazo tranca
    vm.runInContext("store.set('seguranca',{bloqueado:false,digitalCadastrada:true,"
      + "credencialId:'credencial-de-teste',autoBloqueioMinutos:5});"
      + 'registraAtividadeDot(2000000);busy=false;speakingNow=false', sandbox);
    check('auto-bloqueio: antes do prazo não tranca',
      vm.runInContext('verificaAutoBloqueio(2000000 + 4*60000)', sandbox) === false
      && !(stored('seguranca') || {}).bloqueado);
    falas.length = 0;
    check('auto-bloqueio: no prazo, tela bloqueia com cartão e log do motivo',
      vm.runInContext('verificaAutoBloqueio(2000000 + 5*60000)', sandbox) === true
      && (stored('seguranca') || {}).bloqueado === true
      && lastCard().innerHTML.includes('Tela bloqueada por inatividade')
      && log().some(e => e.comando === 'bloqueio automático'
        && String(e.resultado || '').includes('inatividade de 5 min'))
      && falas.length === 0);
    // Bloqueado não muda o ajuste
    vm.runInContext('busy=false', sandbox);
    falas.length = 0;
    say('bloqueio automático de 15 minutos');
    check('auto-bloqueio: com a tela bloqueada, mudar o ajuste é recusado',
      (stored('seguranca') || {}).autoBloqueioMinutos === 5
      && falas.join(' ').includes('Estou bloqueado'));
    // Desligado nunca tranca, mesmo com digital
    vm.runInContext("store.set('seguranca',{bloqueado:false,digitalCadastrada:true,"
      + "credencialId:'credencial-de-teste',autoBloqueioMinutos:5});busy=false", sandbox);
    falas.length = 0;
    say('desliga o bloqueio automático');
    vm.runInContext('registraAtividadeDot(3000000);busy=false;speakingNow=false', sandbox);
    check('auto-bloqueio: desligar grava 0, avisa o risco e nunca tranca sozinho',
      (stored('seguranca') || {}).autoBloqueioMinutos === 0
      && falas.join(' ').includes('fica aberto até você')
      && vm.runInContext('verificaAutoBloqueio(3000000 + 120*60000)', sandbox) === false
      && !(stored('seguranca') || {}).bloqueado);
    // Cofre aberto tranca sozinho no prazo (sem digital: só o cofre)
    vm.runInContext("store.set('seguranca',{autoBloqueioMinutos:5});"
      + "store.set('notas',['nota do auto-bloqueio']);busy=false", sandbox);
    say('ativa o cofre local');
    vm.runInContext("document.getElementById('cofreSenha').value='frase-auto-123';"
      + "document.getElementById('cofreSenha2').value='frase-auto-123';busy=false", sandbox);
    await vm.runInContext('confirmaAtivaCofre()', sandbox);
    vm.runInContext('registraAtividadeDot(4000000);busy=false;speakingNow=false', sandbox);
    check('auto-bloqueio: cofre aberto tranca sozinho e pede a senha digitada',
      vm.runInContext('verificaAutoBloqueio(4000000 + 6*60000)', sandbox) === true
      && vm.runInContext("store.get('notas',[]).length", sandbox) === 0
      && lastCard().innerHTML.includes('Cofre trancado por inatividade')
      && lastCard().innerHTML.includes('type="password"'));
    // Limpeza: abre e desativa o cofre, zera a segurança
    vm.runInContext("document.getElementById('cofreSenhaAbrir').value='frase-auto-123';busy=false", sandbox);
    await vm.runInContext('confirmaAbreCofre()', sandbox);
    vm.runInContext('busy=false', sandbox);
    say('desativa o cofre');
    vm.runInContext('confirmaDesativaCofre();busy=false', sandbox);
    await vm.runInContext('desativaCofreMesmo()', sandbox);
    vm.runInContext("store.set('seguranca',{});busy=false", sandbox);
    say('ajuda');
    check('auto-bloqueio: ajuda ensina ajustar e desligar com o limite',
      lastCard().innerHTML.includes('Bloqueio automático de 5 minutos / desliga o bloqueio automático')
      && lastCard().innerHTML.includes('não há o que trancar'));
    vm.runInContext("store.set('seguranca',{});busy=false", sandbox);
  } catch (e) {
    failed++;
    console.log('FALHA bloqueio automático: exceção inesperada — ' + (e && e.stack || e));
  }


  // Segurança — abrir o cofre com a digital (WebAuthn PRF): chave-mestra
  // embrulhada pela senha e pela digital; senha sempre vale; sem PRF
  // declara o limite; cofre antigo migra confirmando a senha.
  console.log('\n[segurança — cofre com digital (PRF)]');
  try {
    const espera = () => new Promise(r => setTimeout(r, 60));
    let prfDisponivel = true, prfErrado = false;
    const prfDe = sal => { // PRF falso determinístico: mesmo sal, mesma saída
      const out = new Uint8Array(32); let h = 2166136261;
      for (let i = 0; i < 32; i++) {
        h ^= sal[i % sal.length] + i; h = Math.imul(h, 16777619);
        out[i] = (h >>> 8) & 255;
      }
      if (prfErrado) out[0] ^= 255;
      return out.buffer;
    };
    sandbox.PublicKeyCredential = class {};
    sandbox.navigator = { credentials: {
      create: async opts => {
        if (!opts.publicKey.extensions || !opts.publicKey.extensions.prf)
          throw new Error('cadastro sem extensão prf');
        return { rawId: new Uint8Array([1, 2, 3]).buffer,
          getClientExtensionResults: () => ({ prf: { enabled: true } }) };
      },
      get: async opts => {
        const sal = opts.publicKey.extensions.prf.eval.first;
        return { getClientExtensionResults: () => prfDisponivel
          ? { prf: { results: { first: prfDe(new Uint8Array(sal)) } } }
          : {} };
      }
    } };
    vm.runInContext("store.set('seguranca',{});busy=false", sandbox);
    falas.length = 0;
    say('cadastra minha digital');
    await espera();
    check('cofre-digital: cadastro pede PRF e registra suporte do aparelho',
      (stored('seguranca') || {}).digitalCadastrada === true
      && (stored('seguranca') || {}).prfSuportado === true
      && falas.join(' ').includes('abrir o cofre com a digital'));
    // Cofre novo já nasce com chave-mestra embrulhada pela senha
    vm.runInContext("store.set('notas',['nota do cofre digital']);busy=false", sandbox);
    say('ativa o cofre local');
    vm.runInContext("document.getElementById('cofreSenha').value='frase-digital-123';"
      + "document.getElementById('cofreSenha2').value='frase-digital-123';busy=false", sandbox);
    await vm.runInContext('confirmaAtivaCofre()', sandbox);
    const metaNovo = JSON.parse(storage.get('dotar-cofreMeta') || 'null');
    check('cofre-digital: cofre novo tem chave-mestra embrulhada, sem dado legível',
      metaNovo && metaNovo.versao === 2 && !!metaNovo.chaveMestraSenha
      && !(storage.get('dotar-cofreMeta') || '').includes('nota do cofre digital'));
    // Sem PRF no aparelho: recusa honesta, nada muda
    prfDisponivel = false;
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('ativa abrir o cofre com digital');
    await espera();
    check('cofre-digital: sem PRF, ativar recusa sem fingir e nada muda',
      falas.join(' ').includes('não entregou a chave da digital')
      && !JSON.parse(storage.get('dotar-cofreMeta')).digitalPrf
      && vm.runInContext("store.get('notas',[]).includes('nota do cofre digital')", sandbox) === true);
    // Com PRF: ativa, tranca e abre só com a digital
    prfDisponivel = true;
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('ativa abrir o cofre com digital');
    await espera();
    check('cofre-digital: ativar embrulha a chave-mestra pra digital',
      !!JSON.parse(storage.get('dotar-cofreMeta')).digitalPrf
      && falas.join(' ').includes('abre o cofre com digital')
      && log().some(e => String(e.resultado || '').includes('abertura com a digital ativada')));
    vm.runInContext('busy=false', sandbox);
    say('tranca o cofre');
    check('cofre-digital: trancado, cartão oferece abrir com a digital',
      vm.runInContext('cofreTrancado()', sandbox) === true
      && lastCard().innerHTML.includes('Abrir com a digital'));
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('abre o cofre com digital');
    await espera();
    check('cofre-digital: digital abre e devolve os dados sem senha',
      falas.join(' ').includes('Cofre aberto com a digital')
      && vm.runInContext("store.get('notas',[]).includes('nota do cofre digital')", sandbox) === true);
    // Digital errada (PRF diferente) não abre; senha continua valendo
    vm.runInContext('busy=false', sandbox);
    say('tranca o cofre');
    prfErrado = true;
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('abre o cofre com digital');
    await espera();
    check('cofre-digital: PRF errado não abre nem decifra nada',
      falas.join(' ').includes('não abriu o cofre')
      && vm.runInContext('cofreTrancado()', sandbox) === true
      && vm.runInContext("store.get('notas',[]).length", sandbox) === 0);
    prfErrado = false;
    vm.runInContext("document.getElementById('cofreSenhaAbrir').value='frase-digital-123';busy=false", sandbox);
    await vm.runInContext('confirmaAbreCofre()', sandbox);
    check('cofre-digital: senha continua abrindo depois da digital ativa',
      vm.runInContext("store.get('notas',[]).includes('nota do cofre digital')", sandbox) === true);
    // Desligar volta a ser só senha
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('desativa abrir o cofre com digital');
    check('cofre-digital: desligar remove o embrulho da digital',
      !JSON.parse(storage.get('dotar-cofreMeta')).digitalPrf
      && falas.join(' ').includes('só abre com a senha digitada'));
    vm.runInContext('busy=false', sandbox);
    say('tranca o cofre');
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('abre o cofre com digital');
    await espera();
    check('cofre-digital: desligado, abrir com digital recusa e pede senha',
      falas.join(' ').includes('ainda não está ativado')
      && vm.runInContext('cofreTrancado()', sandbox) === true);
    vm.runInContext("document.getElementById('cofreSenhaAbrir').value='frase-digital-123';busy=false", sandbox);
    await vm.runInContext('confirmaAbreCofre()', sandbox);
    vm.runInContext('busy=false', sandbox);
    say('desativa o cofre');
    vm.runInContext('confirmaDesativaCofre();busy=false', sandbox);
    await vm.runInContext('desativaCofreMesmo()', sandbox);
    // Cofre antigo (versão 1, chave direto da senha) migra ao ativar
    await vm.runInContext(`(async()=>{
      const salt=new Uint8Array(16);crypto.getRandomValues(salt);
      const chave=await derivaChaveBackup('frase-legado-123',salt,600000);
      const ver=await cifraCategoriaCofre(chave,'__verificador','Dot AR cofre local v1');
      const env=await cifraCategoriaCofre(chave,'notas',['nota legada do cofre']);
      localStorage.setItem('dotar-cofre:notas',JSON.stringify(env));
      store.set('cofreMeta',{versao:1,criadoEm:new Date().toISOString(),
        kdf:{nome:'PBKDF2',hash:'SHA-256',iteracoes:600000,salt:bytesParaB64(salt)},
        verificador:ver});
      _cofreMeta=store.get('cofreMeta',null);
      _cofreChave=null;_cofreChaveBruta=null;_cofreCache=null;busy=false;
    })()`, sandbox);
    vm.runInContext("document.getElementById('cofreSenhaAbrir').value='frase-legado-123';busy=false", sandbox);
    // cartão de abertura não existe aqui; confirmaAbreCofre lê o campo direto
    await vm.runInContext('confirmaAbreCofre()', sandbox);
    check('cofre-digital: cofre antigo abre com a senha como antes',
      vm.runInContext("store.get('notas',[]).includes('nota legada do cofre')", sandbox) === true);
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('ativa abrir o cofre com digital');
    check('cofre-digital: cofre antigo pede a senha digitada pra migrar',
      lastCard().innerHTML.includes('cofreSenhaDigital')
      && falas.join(' ').includes('digita a senha do cofre'));
    vm.runInContext("document.getElementById('cofreSenhaDigital').value='senha-errada-999';busy=false", sandbox);
    await vm.runInContext('confirmaAtivaDigitalCofreSenha()', sandbox);
    check('cofre-digital: senha errada na migração não muda nada',
      JSON.parse(storage.get('dotar-cofreMeta')).versao === 1
      && !JSON.parse(storage.get('dotar-cofreMeta')).digitalPrf
      && vm.runInContext("store.get('notas',[]).includes('nota legada do cofre')", sandbox) === true);
    vm.runInContext('busy=false', sandbox);
    say('ativa abrir o cofre com digital');
    vm.runInContext("document.getElementById('cofreSenhaDigital').value='frase-legado-123';busy=false", sandbox);
    await vm.runInContext('confirmaAtivaDigitalCofreSenha()', sandbox);
    const metaMig = JSON.parse(storage.get('dotar-cofreMeta'));
    check('cofre-digital: migração vira chave-mestra e apaga envelope antigo',
      metaMig.versao === 2 && metaMig.prefixo === 'dotar-cofre2:'
      && !!metaMig.chaveMestraSenha && !!metaMig.digitalPrf
      && storage.has('dotar-cofre2:notas') && !storage.has('dotar-cofre:notas')
      && !(storage.get('dotar-cofre2:notas') || '').includes('nota legada'));
    vm.runInContext('busy=false', sandbox);
    say('tranca o cofre');
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('abre o cofre com digital');
    await espera();
    check('cofre-digital: depois da migração, digital abre o dado antigo',
      falas.join(' ').includes('Cofre aberto com a digital')
      && vm.runInContext("store.get('notas',[]).includes('nota legada do cofre')", sandbox) === true);
    vm.runInContext('busy=false', sandbox);
    say('tranca o cofre');
    vm.runInContext("document.getElementById('cofreSenhaAbrir').value='frase-legado-123';busy=false", sandbox);
    await vm.runInContext('confirmaAbreCofre()', sandbox);
    check('cofre-digital: senha antiga continua abrindo depois da migração',
      vm.runInContext("store.get('notas',[]).includes('nota legada do cofre')", sandbox) === true
      && !log().some(e => JSON.stringify(e).includes('frase-legado-123')));
    // Limpeza
    vm.runInContext('busy=false', sandbox);
    say('desativa o cofre');
    vm.runInContext('confirmaDesativaCofre();busy=false', sandbox);
    await vm.runInContext('desativaCofreMesmo()', sandbox);
    check('cofre-digital: desativar limpa os dois prefixos de envelopes',
      !storage.has('dotar-cofreMeta') && !storage.has('dotar-cofre:notas')
      && !storage.has('dotar-cofre2:notas'));
    vm.runInContext("store.set('seguranca',{});busy=false", sandbox);
    say('ajuda');
    check('cofre-digital: ajuda ensina ativar com o limite declarado',
      lastCard().innerHTML.includes('Ativa abrir o cofre com digital / abre o cofre com digital')
      && lastCard().innerHTML.includes('senha continua valendo sempre'));
    vm.runInContext("store.set('seguranca',{});busy=false", sandbox);
    delete sandbox.navigator; delete sandbox.PublicKeyCredential;
  } catch (e) {
    failed++;
    console.log('FALHA cofre com digital: exceção inesperada — ' + (e && e.stack || e));
  }

  // ===== Log auditável com cadeia de hashes (02/01/2027) =====
  console.log('\n[log com cadeia de hashes]');
  try {
    vm.runInContext("store.set('seguranca',{});busy=false", sandbox);
    const cryptoNode = require('crypto');
    check('log-cadeia: SHA-256 síncrono bate com o vetor conhecido e com o Node',
      vm.runInContext("sha256Hex('abc')", sandbox) ===
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
      && vm.runInContext("sha256Hex('')", sandbox) ===
        'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
      && vm.runInContext("sha256Hex('ação íntegra çãõ')", sandbox) ===
        cryptoNode.createHash('sha256').update('ação íntegra çãõ', 'utf8').digest('hex'));
    check('log-cadeia: todo registro guardado tem seq, prev e hash',
      log().length > 0 && log().every(e => Number.isInteger(e.seq)
        && /^[0-9a-f]{64}$/.test(e.prev) && /^[0-9a-f]{64}$/.test(e.hash)));
    falas.length = 0;
    say('verifica o log');
    check('log-cadeia: "verifica o log" confirma a cadeia íntegra e registra a verificação',
      falas.join(' ').includes('Log íntegro')
      && lastCard().innerHTML.includes('cadeia íntegra')
      && log().some(e => e.comando === 'verifica o log' && /íntegra/.test(e.resultado)));
    const restauraLog = () => {
      storage.set('dotar-log', copiaLog); storage.set('dotar-logCabeca', copiaCabeca);
      vm.runInContext('busy=false', sandbox); falas.length = 0;
    };
    let copiaLog = storage.get('dotar-log'), copiaCabeca = storage.get('dotar-logCabeca');
    // Editar um registro no armazenamento quebra a cadeia e aponta o seq
    const adulterado = JSON.parse(copiaLog);
    const alvo = adulterado[adulterado.length - 2];
    alvo.resultado = 'resultado trocado por fora';
    storage.set('dotar-log', JSON.stringify(adulterado));
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('verifica o log');
    check('log-cadeia: registro editado por fora é detectado com o número dele',
      falas.join(' ').includes('cadeia do log está quebrada')
      && lastCard().innerHTML.includes('nº ' + alvo.seq)
      && lastCard().innerHTML.includes('foi alterado'));
    restauraLog();
    // Apagar um registro do meio quebra a sequência (e gravar não sara)
    copiaLog = storage.get('dotar-log'); copiaCabeca = storage.get('dotar-logCabeca');
    const semMeio = JSON.parse(copiaLog);
    semMeio.splice(semMeio.length - 3, 1);
    storage.set('dotar-log', JSON.stringify(semMeio));
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('verifica o log');
    check('log-cadeia: apagar um registro do meio é detectado',
      falas.join(' ').includes('cadeia do log está quebrada')
      && lastCard().innerHTML.includes('falta registro na sequência'));
    restauraLog();
    // Truncar o fim não bate com a cabeça guardada à parte
    copiaLog = storage.get('dotar-log'); copiaCabeca = storage.get('dotar-logCabeca');
    const truncado = JSON.parse(copiaLog).slice(0, -3);
    storage.set('dotar-log', JSON.stringify(truncado));
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('verifica o log');
    check('log-cadeia: truncar o fim é detectado pela cabeça guardada',
      falas.join(' ').includes('cadeia do log está quebrada')
      && lastCard().innerHTML.includes('cabeça guardada'));
    restauraLog();
    say('verifica o log');
    check('log-cadeia: restaurado o original, a cadeia volta a conferir',
      falas.join(' ').includes('Log íntegro'));
    say('ajuda');
    check('log-cadeia: ajuda ensina verificar com o limite declarado',
      lastCard().innerHTML.includes('Mostra o log / verifica o log')
      && lastCard().innerHTML.includes('quebra a cadeia'));
  } catch (e) {
    failed++;
    console.log('FALHA log com cadeia: exceção inesperada — ' + (e && e.stack || e));
  }


  // Segurança — espera progressiva na senha do cofre: 2 falhas livres,
  // da 3ª a espera dobra até o teto de 5 min, durante a espera a senha
  // nem é testada (e tentar não estende), contador persiste no aparelho,
  // senha certa zera, campo vazio não conta como falha.
  console.log('\n[segurança — espera progressiva do cofre]');
  try {
    check('cofre-espera: tabela dobra da 3ª falha e tem teto de 5 min',
      vm.runInContext('[esperaCofreMs(0),esperaCofreMs(2),esperaCofreMs(3),'
        + 'esperaCofreMs(4),esperaCofreMs(5),esperaCofreMs(6),esperaCofreMs(7),'
        + 'esperaCofreMs(20)].join(",")', sandbox)
        === '0,0,30000,60000,120000,240000,300000,300000');
    const senhaEspera = 'frase-da-espera-321';
    vm.runInContext("store.set('seguranca',{});"
      + "store.set('notas',['nota da espera']);busy=false", sandbox);
    falas.length = 0;
    say('ativa o cofre local');
    vm.runInContext("document.getElementById('cofreSenha').value="
      + JSON.stringify(senhaEspera) + ';'
      + "document.getElementById('cofreSenha2').value="
      + JSON.stringify(senhaEspera) + ';busy=false', sandbox);
    await vm.runInContext('confirmaAtivaCofre()', sandbox);
    vm.runInContext('busy=false', sandbox);
    say('tranca o cofre');
    const tentaSenha = async (valor) => {
      vm.runInContext("document.getElementById('cofreSenhaAbrir').value="
        + JSON.stringify(valor) + ';busy=false', sandbox);
      falas.length = 0;
      await vm.runInContext('confirmaAbreCofre()', sandbox);
    };
    await tentaSenha('');
    check('cofre-espera: campo vazio não testa nem conta como falha',
      falas.join(' ').includes('Digita a senha')
      && vm.runInContext('tentativasCofre().falhas', sandbox) === 0);
    await tentaSenha('errada-um-111');
    await tentaSenha('errada-dois-222');
    check('cofre-espera: 2 falhas livres, sem espera, contador no aparelho',
      vm.runInContext('tentativasCofre().falhas', sandbox) === 2
      && vm.runInContext('esperaRestanteCofreMs()', sandbox) === 0
      && storage.has('dotar-cofreTentativas')
      && !falas.join(' ').includes('espera'));
    await tentaSenha('errada-tres-333');
    const espera3 = vm.runInContext('esperaRestanteCofreMs()', sandbox);
    check('cofre-espera: 3ª falha gera espera de 30 segundos dita na resposta',
      espera3 > 20000 && espera3 <= 30000
      && falas.join(' ').includes('espera 30 segundos')
      && vm.runInContext('cofreTrancado()', sandbox) === true);
    const bloqueadoAte3 = JSON.parse(storage.get('dotar-cofreTentativas')).bloqueadoAte;
    await tentaSenha(senhaEspera);
    check('cofre-espera: durante a espera nem a senha certa é testada, sem estender',
      falas.join(' ').includes('Não testei a senha')
      && vm.runInContext('cofreTrancado()', sandbox) === true
      && vm.runInContext('tentativasCofre().falhas', sandbox) === 3
      && JSON.parse(storage.get('dotar-cofreTentativas')).bloqueadoAte === bloqueadoAte3);
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('status da segurança');
    check('cofre-espera: status declara a espera e as falhas seguidas',
      lastCard().innerHTML.includes('senha em espera de')
      && lastCard().innerHTML.includes('3 falhas seguidas'));
    vm.runInContext('busy=false', sandbox); falas.length = 0;
    say('abre o cofre');
    check('cofre-espera: pedir pra abrir durante a espera avisa o tempo',
      falas.join(' ').includes('a senha espera')
      && lastCard().innerHTML.includes('Espera de'));
    // Tempo passa (contador continua no aparelho): 4ª falha dobra pra 1 min
    storage.set('dotar-cofreTentativas',
      JSON.stringify({ falhas: 3, bloqueadoAte: Date.now() - 1000 }));
    await tentaSenha('errada-quatro-444');
    const espera4 = vm.runInContext('esperaRestanteCofreMs()', sandbox);
    check('cofre-espera: passada a espera, 4ª falha dobra pra 1 minuto',
      espera4 > 50000 && espera4 <= 60000
      && falas.join(' ').includes('espera 1 minuto'));
    storage.set('dotar-cofreTentativas',
      JSON.stringify({ falhas: 4, bloqueadoAte: Date.now() - 1000 }));
    await tentaSenha(senhaEspera);
    check('cofre-espera: senha certa depois da espera abre e zera o contador',
      falas.join(' ').includes('Cofre aberto')
      && vm.runInContext("store.get('notas',[]).includes('nota da espera')", sandbox) === true
      && vm.runInContext('tentativasCofre().falhas', sandbox) === 0
      && !JSON.stringify(log()).includes(senhaEspera));
    vm.runInContext('busy=false', sandbox);
    say('desativa o cofre');
    vm.runInContext('confirmaDesativaCofre();busy=false', sandbox);
    await vm.runInContext('desativaCofreMesmo()', sandbox);
    check('cofre-espera: desativar o cofre limpa também o contador',
      !storage.has('dotar-cofreMeta') && !storage.has('dotar-cofreTentativas'));
    vm.runInContext("store.set('notas',['nota atual']);busy=false", sandbox);
    say('ajuda');
    check('cofre-espera: ajuda declara a espera e o limite fora do aparelho',
      lastCard().innerHTML.includes('espera progressiva')
      && lastCard().innerHTML.includes('fora do aparelho não passa por essa espera'));
  } catch (e) {
    failed++;
    console.log('FALHA espera progressiva do cofre: exceção inesperada — ' + (e && e.stack || e));
  }

  console.log(`\n${passed} passaram, ${failed} falharam`);
  process.exit(failed ? 1 : 0);
})();

