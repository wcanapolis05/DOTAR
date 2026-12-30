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
  document: {
    getElementById: id => byId[id] || (byId[id] = new El('div')),
    createElement: tag => new El(tag)
  },
  localStorage: {
    getItem: k => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v))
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
check('4b. envio registrado no log', log().some(e => /enviar resposta/.test(e.comando) && /enviado/.test(e.resultado)));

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
check('9. prepara a reunião', lastCard().innerHTML.includes('Reunião das 14h'));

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
check('confirmar mesmo assim executa e registra',
  log().some(e => e.comando.includes('paga o boleto') && /confirmado e executado/.test(e.resultado)));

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
check('abre app novo (bloco de notas) em foco',
  emFoco() === 'notas' &&
  cards.children.some(c => c.innerHTML.includes('Bloco de notas') && c.classList.contains('active')));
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
    /aguardando o Pedro conferir/.test(e.resultado)) &&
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
  log().some(e => /descartada pelo Pedro, nada enviado/.test(e.resultado)));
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
const corpoIg = cards.children.find(c => c.classList.contains('active')).querySelector('.app-body').innerHTML;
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
    /aguardando o Pedro copiar e postar/.test(e.resultado)) &&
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
const corpoIg2 = cards.children.find(c => c.classList.contains('active')).querySelector('.app-body').innerHTML;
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
  vm.runInContext("classify('instala o aplicativo clima')", sandbox) === 'confirmação' &&
  vm.runInContext("classify('desinstala o aplicativo clima')", sandbox) === 'confirmação' &&
  vm.runInContext("classify('abre a loja')", sandbox) === 'livre');
vm.runInContext('busy=false', sandbox);
say('abre a loja');
check('abre a loja por voz, em foco', emFoco() === 'loja');
const corpoLoja = APPS().loja.el.querySelector('.app-body').innerHTML;
check('catálogo mostra apps com tamanho, avaliação e permissões',
  corpoLoja.includes('Loja de aplicativos do DOTAR') &&
  corpoLoja.includes('Clima') && corpoLoja.includes('2,4 MB') &&
  corpoLoja.includes('★ 4,8') && corpoLoja.includes('permissões:'));
check('catálogo marca os já instalados e avisa que é simulação local',
  corpoLoja.includes('Já instalados no sistema') &&
  corpoLoja.includes('WhatsApp') && corpoLoja.includes('instalado') &&
  corpoLoja.includes('Simulação da loja') &&
  corpoLoja.includes('etapa com servidor'));
vm.runInContext('busy=false', sandbox);
say('abre o aplicativo clima');
check('abrir app da loja sem instalar oferece a instalação',
  !registroIds().includes('clima') &&
  log().some(e => /ainda não instalado/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('instala o aplicativo clima');
check('instalar mostra as permissões para aprovar antes',
  lastCard().innerHTML.includes('Instalar Clima?') &&
  lastCard().innerHTML.includes('Permissões que o app pede') &&
  lastCard().innerHTML.includes('Aprovar e instalar'));
check('nada instalado antes de aprovar', !registroIds().includes('clima'));
lastCard().querySelector('#instNo').onclick();
check('recusar as permissões não instala e fica no log',
  !registroIds().includes('clima') &&
  log().some(e => /permissões recusadas/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('instala o aplicativo clima');
const cardInst = lastCard();
cardInst.querySelector('#instOk').onclick();
check('aprovar instala: progresso até 100% e app no registro',
  cardInst.innerHTML.includes('Clima instalado') &&
  cardInst.innerHTML.includes('100%') &&
  registroIds().includes('clima'));
check('instalação lembrada no aparelho e registrada no log',
  (stored('appsInstalados') || []).includes('clima') &&
  log().some(e => e.nivel === 'confirmação' && /instalado e registrado/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('abre o aplicativo clima');
check('app instalado abre por voz, em foco, com tela funcional',
  emFoco() === 'clima' &&
  APPS().clima.el.querySelector('.app-body').innerHTML.includes('Anápolis'));
vm.runInContext('busy=false', sandbox);
say('desinstala o aplicativo clima');
check('desinstalar pede confirmação antes',
  lastCard().innerHTML.includes('Desinstalar Clima?') &&
  registroIds().includes('clima'));
lastCard().querySelector('#desNo').onclick();
check('cancelar a desinstalação mantém o app',
  registroIds().includes('clima') &&
  log().some(e => /cancelado pelo Pedro/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('desinstala o aplicativo clima');
lastCard().querySelector('#desOk').onclick();
check('confirmar desinstala: sai do registro, do aparelho e fecha',
  !registroIds().includes('clima') &&
  !(stored('appsInstalados') || []).includes('clima') &&
  !APPS().clima &&
  log().some(e => /desinstalado e removido/.test(e.resultado)));
vm.runInContext('busy=false', sandbox);
say('desinstala o aplicativo whatsapp');
check('app do sistema não desinstala',
  registroIds().includes('whatsapp') &&
  log().some(e => /aplicativo do sistema/.test(e.resultado)));

console.log('\n[palavra de ativação]');
// Primeiro toque libera o microfone; depois ele espera chamarem "Dot"
// (chamada principal, decisão do Pedro; nome completo DOTAR = "Dot AR",
// dót-ár, nunca do-TÁR, continua aceito como alternativa).
const estadoEscuta = () => vm.runInContext('escutaEstado', sandbox);
const ativacoes = () => log().filter(e => e.comando === 'palavra de ativação').length;
function falaFinal(texto) {
  const r = recognitions[recognitions.length - 1];
  const res = [{ transcript: texto }]; res.isFinal = true;
  r.onresult({ results: [res] });
}
check('"Dot" é a chamada principal: sozinho e com comando',
  vm.runInContext("extraiAtivacao('Dot').comando", sandbox) === '' &&
  vm.runInContext("extraiAtivacao('Dot, como tá meu dia').comando", sandbox) === 'como tá meu dia' &&
  vm.runInContext("extraiAtivacao('oi Dot resume meus e-mails').comando", sandbox) === 'resume meus e-mails');
check('"dot" no meio da frase ou dentro de outra palavra não acorda',
  vm.runInContext("extraiAtivacao('fala pro dot que eu chego já')", sandbox) === null &&
  vm.runInContext("extraiAtivacao('o doutor chegou')", sandbox) === null &&
  vm.runInContext("extraiAtivacao('dotação orçamentária')", sandbox) === null);
check('alternativas do nome completo seguem reconhecidas (dot ar/dótar/dotar/dotá/doutar)',
  vm.runInContext("extraiAtivacao('Dot AR').comando", sandbox) === '' &&
  vm.runInContext("extraiAtivacao('dot ar, como tá meu dia').comando", sandbox) === 'como tá meu dia' &&
  vm.runInContext("extraiAtivacao('Dótar resume meus e-mails').comando", sandbox) === 'resume meus e-mails' &&
  vm.runInContext("extraiAtivacao('Dotar').comando", sandbox) === '' &&
  vm.runInContext("extraiAtivacao('dotá, como tá meu dia').comando", sandbox) === 'como tá meu dia' &&
  vm.runInContext("extraiAtivacao('Doutar resume meus e-mails').comando", sandbox) === 'resume meus e-mails' &&
  vm.runInContext("extraiAtivacao('conversa qualquer')", sandbox) === null);
check('nome falado: completo Dot AR (dót-ár) e chamada Dot (dót)',
  vm.runInContext("textoFalado('Chama o DOTAR, ou Dot AR, quando precisar.')", sandbox) ===
    'Chama o Dót Ár, ou Dót Ár, quando precisar.' &&
  vm.runInContext("textoFalado('É só chamar por Dot.')", sandbox) === 'É só chamar por Dót.');
byId.cv.click();
check('primeiro toque libera o microfone e entra em espera pelo nome',
  recognitions.length >= 1 && recognitions[recognitions.length - 1].started &&
  estadoEscuta() === 'esperando' &&
  byId.state.textContent === 'Esperando você chamar');
check('aviso honesto: primeiro toque do navegador e escuta para ao fechar a página',
  byId.voiceHint.textContent.includes('primeiro toque') &&
  byId.voiceHint.textContent.includes('fechar a página'));
const logAntes = log().length, transcriptAntes = byId.transcript.textContent;
falaFinal('conversa qualquer sem chamar o sistema');
check('sem o nome, ignora: sem transcrever e sem registrar no log',
  log().length === logAntes &&
  byId.transcript.textContent === transcriptAntes &&
  estadoEscuta() === 'esperando' &&
  byId.state.textContent === 'Esperando você chamar');
falaFinal('Dotá');
check('"Dot AR" sozinho acorda com "Pois não?" e registra só a ativação',
  falas.includes('Pois não?') &&
  estadoEscuta() === 'acordado' &&
  byId.state.textContent === 'Ouvindo você' &&
  ativacoes() === 1);
falaFinal('como tá meu dia');
check('acordado, ouve comando sem precisar repetir o nome',
  lastCard().innerHTML.includes('Seu dia') && estadoEscuta() === 'acordado');
falaFinal('dorme');
check('"dorme" volta a esperar o nome, sem desligar a escuta',
  estadoEscuta() === 'esperando' &&
  byId.state.textContent === 'Esperando você chamar' &&
  falas.some(f => f.includes('chamar por Dót')) &&
  log().some(e => e.comando === 'dorme' && /esperar a palavra de ativação/.test(e.resultado)),
  JSON.stringify({ estado: estadoEscuta(), label: byId.state.textContent, falas: falas.slice(-3) }));
const logAntes2 = log().length;
falaFinal('outra conversa sem o nome aqui');
check('dormindo, conversa sem o nome continua fora do log',
  log().length === logAntes2 && estadoEscuta() === 'esperando');
falaFinal('Doutar, resume meus e-mails');
check('"Dot AR, <comando>" executa direto, sem precisar do "Pois não?"',
  lastCard().innerHTML.includes('Seus e-mails') &&
  estadoEscuta() === 'acordado' &&
  ativacoes() === 2);
falaFinal('para de ouvir');
check('"para de ouvir" também volta a esperar o nome',
  estadoEscuta() === 'esperando' &&
  byId.state.textContent === 'Esperando você chamar');
const poisNaoAntes = falas.filter(f => f === 'Pois não?').length;
falaFinal('Dot');
check('"Dot" sozinho acorda com "Pois não?"',
  falas.filter(f => f === 'Pois não?').length === poisNaoAntes + 1 &&
  estadoEscuta() === 'acordado' &&
  byId.state.textContent === 'Ouvindo você');
falaFinal('dorme');
falaFinal('Dot, resume meus e-mails');
check('"Dot, <comando>" executa direto, sem precisar do "Pois não?"',
  lastCard().innerHTML.includes('Seus e-mails') &&
  estadoEscuta() === 'acordado');
byId.cv.click();
check('toque no núcleo pausa a escuta por completo',
  vm.runInContext('voiceOn', sandbox) === false &&
  estadoEscuta() === 'desligada' &&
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
  falas.some(f => f === 'Lembrete, Pedro: teste vencido.') &&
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
  lastCard().innerHTML.includes('confirmação reforçada'));
check('ajuda entra no log como nível livre',
  (stored('log') || []).some(e => e.comando === 'ajuda' && e.nivel === 'livre' && e.resultado === 'ajuda exibida'));
say('o que você sabe fazer');
check('"o que você sabe fazer" também abre a ajuda',
  lastCard().innerHTML.includes('O que eu sei fazer'));

console.log(`\n${passed} passaram, ${failed} falharam`);
process.exit(failed ? 1 : 0);
