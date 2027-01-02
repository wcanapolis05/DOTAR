# DOTAR — aplicativos: linguagem, manifesto e SDK mínimo

Decisão de 30/12/2026 (pergunta do Pedro: "qual a linguagem que a gente vai
usar pra colocar os aplicativos no sistema?").

## A linguagem: módulos web (HTML/CSS/JS)

Os aplicativos do DOTAR são **módulos web**: HTML, CSS e JavaScript — a mesma
linguagem da casca. Motivos:

- Roda no celular e no PC sem instalar nada; é o que já funciona hoje.
- Um app novo é **um arquivo/uma função** — entra no sistema só com manifesto
  + função, sem loja, sem compilação, sem aprovação.
- Qualquer site ou app web existente (PWA) pode virar app do DOTAR com pouco
  trabalho: a interface já é web, falta o manifesto e os comandos de voz.
- O DOTAR é comandado por voz: cada app aberto ganha uma **janela própria**
  dentro da casca (cabeçalho com ícone e nome, deixar em espera, fechar) —
  janela do Dot AR, não janela do sistema antigo. Sem app em foco, o palco
  volta a ser só o núcleo de partículas.

## E converter APK? Não dá — e por quê (honestidade)

APK é o **binário compilado do Android** (código Kotlin/Java compilado para a
máquina virtual do Android, com recursos, permissões e chamadas ao sistema
Android). Não existe conversão automática de APK para módulo web: seria como
converter um programa do Windows em site — o código-fonte não está no APK de
forma aproveitável, e mesmo descompilando, o resultado é código Android, não
web. Ferramentas que prometem "APK para HTML" geram no máximo uma casca vazia.

Caminhos reais para apps Android dentro do DOTAR, no futuro:

1. **Emulador Android** rodando dentro do sistema (ex.: Waydroid no Linux):
   o APK roda de verdade, mas pesado, com a interface do Android aparecendo —
   quebra a experiência "sem janelas" e exige hardware forte.
2. **Reescrever como módulo web**: para os apps que importam, recriar a função
   como app DOTAR (manifesto + função). É o caminho do produto: poucos apps
   bem-feitos e comandados por voz, não milhares de apps de toque.
3. **Versão web do serviço**: muitos serviços têm site/PWA (banco, e-mail,
   mapas). O app DOTAR abre a versão web dentro da casca, como o Navegador já
   faz — sem converter nada.

Para testar ideias rápido, o caminho é o 2: um app DOTAR novo leva minutos,
como provam o Bloco de notas e a Lista de compras.

## O manifesto

Cada app se registra em `REGISTRO_APPS` (na casca) com um manifesto:

```js
{id:'compras',            // identificador único, sem espaço/acento
 nome:'Lista de compras', // nome falado e exibido
 icone:'🛒',              // emoji/ícone do cartão
 descricao:'Lista de compras por voz, item a item.',
 comandos:['abre a lista de compras',
           'adiciona leite na lista de compras',
           'tira leite da lista'],
 permissoes:['livre: guardar e ler a lista'],
 abrir:appCompras}        // função que monta o app
```

- **comandos**: frases de voz que o app entende. A primeira é a de abrir.
  Comandos próprios além de abrir são tratados no roteador de intenções da
  casca (ex.: "adiciona X na lista" guarda o item e abre o app).
- **permissoes**: declaradas no manifesto e exibidas ao usuário em "quais
  aplicativos você tem". Seguem os níveis dos requisitos §6:
  - **livre** — ler, guardar dados do próprio app, calcular, mostrar;
  - **confirmação** — enviar, agendar, compartilhar: cartão de aprovação
    antes de executar;
  - **confirmação reforçada** — apagar, pagar, transferir, mudar senha:
    lista item a item + duas confirmações. App nenhum executa isso sozinho.
- Tudo que o app faz em nome do usuário entra no **log auditável**
  ("mostra o log"), incluindo abrir, guardar em espera e fechar.

## Como criar um app DOTAR (um arquivo, uma função)

```js
function appExemplo(){openApp('exemplo','Meu app',body=>{
  body.innerHTML = `<div class="row"><span>Olá, Pedro.</span></div>
  <button class="chip" id="exBtn">Fazer algo</button>`;
  body.querySelector('#exBtn').onclick = () => {
    const dados = store.get('exemplo', []);   // dados do app, persistentes
    dados.push(new Date().toLocaleString('pt-BR'));
    store.set('exemplo', dados);
    respond('Feito, Pedro.');                  // fala + volta a ouvir
  };
})}
// e o manifesto no REGISTRO_APPS:
{id:'exemplo', nome:'Meu app', icone:'✨', descricao:'Exemplo mínimo.',
 comandos:['abre o meu app'], permissoes:['livre: guardar dados do app'],
 abrir:appExemplo}
```

API da casca disponível para o app:

| Função | O que faz |
|---|---|
| `openApp(id, titulo, build)` | Cria a janela do app (ícone vem do manifesto) e põe em foco; `build(body)` monta o conteúdo |
| `focusApp(id)` / `waitApp(id)` / `closeApp(id)` | Ciclo de vida (abaixo) |
| `respond(fala, html?)` | DOTAR fala, mostra cartão opcional e volta a ouvir |
| `card(html)` | Cartão generativo avulso |
| `store.get(chave, padrão)` / `store.set(chave, valor)` | Dados persistentes do app (localStorage) |
| `logAction(nível, comando, resultado)` | Registra no log auditável |
| `esc(texto)` | Escapa texto do usuário antes de pôr no HTML |

## Ciclo de vida: foco, espera, fechar

- **Abrir** ("abre o aplicativo X"): o app abre na **janela dele** — cabeçalho
  com ícone e nome, conteúdo rolável, botões "— Em espera" e "✕" fechar — e
  entra **em foco**; o núcleo encolhe e cede o palco. Se já estava aberto,
  volta ao foco com o estado como estava.
- **Um em foco por vez**: abrir outro app tira o anterior da tela e o deixa
  **em espera** (bandeja "Em espera" com ícone e nome; tocar volta). Estado
  preservado — nada se perde ao trocar de app. Por voz ou botão:
  "deixa o aplicativo em espera". Sem app em foco, o núcleo volta ao tamanho
  cheio.
- **Fechar** ("fecha o aplicativo" ou botão ✕ da janela): a janela sai com
  transição e o app encerra. Dados guardados com `store` sobrevivem ao
  fechamento.
- **Listar** ("quais aplicativos você tem"): mostra todos os apps com ícone,
  descrição, comando de abrir, permissões declaradas e estado atual
  (em foco / em espera / fechado).

## Apps padrão do sistema (suíte completa, 31/12/2026)

Pedido do Pedro: "foca em add todos apps padrões do sistema". A casca traz
de fábrica a suíte completa de um sistema operacional — **28 aplicativos**
no `REGISTRO_APPS`, cada um com manifesto (nome, ícone, categoria, apelidos
de voz, descrição, comandos, permissões por nível), janela própria, estado
preservado ao trocar de app e log auditável. "Quais aplicativos você tem?"
lista agrupado por categoria. Abrir funciona pelo nome falado ("abre a
agenda", "abre a galeria", "abre os arquivos"), sem precisar dizer
"aplicativo".

| Categoria | Apps |
|---|---|
| Produtividade | 📅 Agenda, 📁 Documentos (arquivos), 📝 Bloco de notas, 🛒 Lista de compras |
| Comunicação | ✉️ E-mail, 👥 Contatos, 📞 Telefone, 💬 Mensagens, 💬 WhatsApp, 📸 Instagram |
| Mídia | 📷 Câmera, 🖼️ Fotos (galeria), 🎵 Música, 🎬 Vídeos |
| Internet | 🌐 Navegador, 🗺️ Mapas, 📰 Notícias |
| Utilidades | 🌤️ Clima, 🕐 Relógio (alarme/cronômetro/temporizador/mundial), ⏱️ Cronômetro, 🧮 Calculadora, 🎙️ Gravador de voz, 🌍 Tradutor |
| Vida | ❤️ Saúde, 💰 Finanças |
| Sistema | 🏪 Loja, ⚙️ Configurações, ❓ Ajuda |

Regras da suíte (honestidade, §6):

- **Dado real vem da camada sincronizada** (agenda, e-mails por
  remetente/assunto, documentos por nome/tipo) quando presente; sem ela,
  dado de teste. Conteúdo de e-mail/documento não é lido nem inventado.
- **Preparar não é executar**: Telefone prepara a ligação (`tel:` pronto,
  "liga para Ana"), Mensagens prepara o SMS, E-mail prepara o `mailto:` —
  quem liga/envia é sempre o Pedro. Preparar é nível **confirmação**.
- **Aparelho com permissão**: Câmera (`getUserMedia` + captura do aparelho)
  e Gravador (`MediaRecorder`) só com a permissão dele, na página segura;
  foto tirada entra no Fotos. Galeria inteira do aparelho não é acessível:
  só entra foto tirada aqui ou escolhida por ele. A lista do Gravador guarda
  só nome/data (máx. 30): ao encher, o Dot avisa qual anotação antiga saiu
  e ela volta com "desfaz" — nada some em silêncio. Item de lista (compras,
  música/vídeo anotados) tirado por toque ou voz é nível livre, mas sempre
  com registro no log, aviso falado e volta com "desfaz".
- **Busca de verdade, sem inventar**: Clima busca a previsão na hora
  (wttr.in) por cidade ou pela localização atual ("clima aqui", botão
  📍 Minha localização) — só com a permissão do aparelho, coordenada
  arredondada (~1 km), nunca guardada nem registrada no log; sem
  permissão, pede a cidade. Diz quando não consegue.
- **Mapas de verdade** (31/12/2026): "onde fica a Havan", "procura
  lugar …" e "como chego na Havan" buscam o lugar na hora no Nominatim
  (sem chave, dados do OpenStreetMap) e a janela mostra até 5 lugares
  sem repetir, com endereço, mapa embutido do primeiro e botões
  Rota/Abrir no mapa; o Dot fala os principais. Regras do serviço
  público: sem autocomplete, resultado em cache no aparelho (mesma
  busca não bate de novo), atribuição ao OpenStreetMap na janela.
  Limites ditos na janela: o termo sai do aparelho, lugar fora do
  OpenStreetMap não aparece, rota com trânsito/tempo é no mapa que
  abre e a localização dele nunca é mandada pra ninguém. Serviço
  próprio/licenciado é etapa de lançamento (o público limita a
  1 busca/segundo pra todos os usuários juntos). Sem resultado ou sem
  resposta ele diz que não achou, nunca inventa endereço, e deixa
  busca/rota prontas no mapa.
- **Notícias de verdade** (31/12/2026): "notícias sobre Anápolis",
  "manchetes de hoje" e "quais são as manchetes" buscam as manchetes na
  hora no feed RSS do Google Notícias (pt-BR) convertido pelo serviço
  público rss2json (sem chave; até 10 itens sem chave, a casca mostra até
  5 sem repetir) e o Dot fala as 3 principais com a fonte, cada uma com
  horário ("há 30 min") e botão Ler pra matéria na origem. Limites ditos
  na janela: o tema da busca sai do aparelho (vai pro serviço de
  conversão e pro Google); o feed do Google é pra uso pessoal — fonte de
  notícias licenciada é etapa de lançamento; se o serviço não responder
  ou vier vazio, ele diz que não conseguiu, nunca inventa manchete e
  deixa as fontes (G1/BBC/UOL/Google Notícias) prontas pra abrir.
- **Música de verdade** (31/12/2026): "procura música …", "toca música …"
  e "quero ouvir …" buscam na hora na API pública de busca do iTunes (sem
  chave, catálogo do Brasil) e a janela mostra até 5 faixas sem repetir,
  com capa, artista, álbum e duração; o Dot fala as 3 principais. Botão
  ▶ Prévia 30s toca a prévia oficial aqui dentro, Anotar guarda na lista do
  aparelho e "Ouvir inteira" abre a faixa no serviço. Limites ditos na
  janela: o termo da busca sai do aparelho (vai pra Apple), a prévia é só
  30 segundos e a música inteira exige o serviço com a conta dele; sem
  resultado ou sem resposta ele diz que não achou — nunca inventa faixa — e
  deixa a busca pronta no YouTube Music e no Spotify. Tirar da lista
  (botão Tirar ou "tira a música … da lista") é nível livre de propósito:
  o item é só um nome anotado, entra no log e volta com "desfaz".
- **Vídeos de verdade** (31/12/2026): "procura vídeo …", "procura clipe …"
  e "quero assistir …" buscam clipes na hora na API pública do iTunes (sem
  chave, catálogo do Brasil) e a janela mostra até 5 sem repetir, com capa,
  artista, ano e duração; o Dot fala os 3 principais. Botão ▶ Prévia toca a
  prévia oficial aqui dentro, Anotar guarda na lista do aparelho e "Ver no
  YouTube" abre a busca do clipe. Limites ditos na janela: o termo sai do
  aparelho (vai pra Apple), a prévia é trecho curto e o vídeo inteiro é no
  serviço; o catálogo de filmes da Apple voltou vazio no teste, então filme
  e série NÃO são prometidos aqui — pra isso a busca vai montada no YouTube.
  Sem resultado ou sem resposta ele diz que não achou, nunca inventa vídeo.
  Tirar da lista (botão Tirar ou "tira o vídeo … da lista") segue o mesmo
  padrão da Música: nível livre, no log e volta com "desfaz".
- **Tradutor de verdade** (31/12/2026): "traduz bom dia para inglês",
  "como se diz obrigado em espanhol" e "traduz good night de inglês para
  português" buscam a tradução na hora no serviço público gratuito
  MyMemory (sem chave; português/inglês/espanhol/francês/alemão/italiano,
  até 500 caracteres por vez) e o Dot fala o resultado, com botão de
  copiar. Limites ditos na janela: cota diária gratuita, o texto enviado
  pode ficar na memória pública do serviço (nada sigiloso), e se o serviço
  não responder ou a cota acabar ele diz que não conseguiu — nunca fala o
  aviso de erro como se fosse tradução — e deixa o link do Google
  Tradutor pronto como caminho manual.
- **Fotos de verdade e seguras** (31/12/2026): foto tirada/escolhida/
  digitalizada entra com nome, data, hora e origem; foto grande é
  reduzida (máx. 1280px) pra caber no aparelho; limite de 30 fotos
  guardadas aqui — no limite ele avisa e recusa a nova, **nunca descarta
  a antiga em silêncio** (antes passava de 12 e a mais velha sumia).
  Vista grande com Baixar (manual) e Favoritar; filtro Todas/Favoritas.
  Voz: "quantas fotos eu tenho", "mostra minhas fotos favoritas",
  "marca a última foto como favorita" e "apaga a última foto" — apagar
  é **confirmação reforçada em duas etapas** (conferir o item, confirmar
  de novo), por voz ou toque, tudo no log. Galeria inteira do aparelho
  continua inacessível pelo navegador: só entra foto tirada aqui ou
  escolhida por ele.
- **Registro manual dito como manual**: Saúde (água/peso/passos) e Finanças
  (ganhos/gastos/saldo do dia) guardam o que ele ditar, no aparelho;
  Finanças não movimenta dinheiro — pagar segue confirmação reforçada.
- **Contatos**: mescla os guardados no aparelho com os sincronizados da
  conta (`DOTAR_DADOS.contatos`, só na camada privada/versão pessoal —
  nunca no código público), sem duplicar o igual; sincronizado é só
  leitura na casca (nem por voz apaga); apagar o guardado no aparelho é
  confirmação reforçada em duas etapas, por toque ou "apaga o contato
  Ana", listando nome/telefone/e-mail — nome ambíguo não apaga nenhum.
  Convidado de
  compromisso e "prepara minha reunião" cruzam com essa lista e deixam
  botão de WhatsApp/e-mail pronto — nada é enviado sozinho. Se a conta
  de contatos não estiver conectada, a casca diz que ainda não estão
  ligados e o sincronizador segue com as outras fontes.
- Clima, Música, Mapas, Finanças e Fotos, que antes eram itens simulados
  da loja, **viraram aplicativos padrão**; a loja passou a oferecer extras
  (Meditação, Receitas, Podcasts, Jogos, Scanner). Pedir para instalar um
  padrão explica que já vem no sistema.

Comandos de voz novos além de abrir: "liga para Ana", "manda mensagem para
Ana dizendo que…", "guarda contato Ana 62 99999-0000", "tira uma foto",
"grava um áudio", "clima em Anápolis", "clima aqui", "como chego na Havan",
"cria alarme
às 7h", "apaga o alarme das 7h" (confirmação reforçada em duas etapas,
igual a Fotos e Contatos — alarme apagado por engano é compromisso
perdido; hora com mais de um alarme não apaga nenhum), "tira a música …
da lista", "tira o vídeo … da lista", "traduz bom dia para inglês",
"notícias sobre Anápolis",
"manchetes de hoje", "procura música …",
"procura vídeo …", "bebi um
copo de água", "lança gasto de 30 reais de gasolina".

## WhatsApp: o que dá e o que não dá (honestidade)

Pedido do Pedro em 30/12/2026 ("vamos colocar WhatsApp aí pra gente fazer o
teste"). O app entrou como módulo web no `REGISTRO_APPS`, mas com o limite
dito na cara, no cartão e aqui:

- **Não temos acesso ao WhatsApp pessoal do Pedro.** O DOTAR não lê as
  conversas dele, não responde por ele e **nunca envia mensagem
  automaticamente**. Também nunca pede número, senha ou código.
- **O que o app faz:** "abre o WhatsApp" mostra o cartão com botões para o
  WhatsApp Web (web.whatsapp.com) e wa.me em nova aba. "Manda WhatsApp
  dizendo que chego às 18h" (ou "prepara mensagem no WhatsApp pro Marcelo
  dizendo que já saí") monta o texto ditado e gera o link
  `wa.me/?text=…` pronto — o Pedro confere o texto, escolhe o contato e
  aperta enviar ele mesmo. Preparar mensagem é nível **confirmação** (§6);
  abrir é **livre**. Tudo entra no log auditável, inclusive descartar.
- **Integração de verdade** — ler, responder e enviar pelo sistema —
  exigiria a **WhatsApp Business API** com um número próprio do negócio
  (conta comercial verificada, número dedicado, custos por conversa). Isso
  é decisão de produto futura, não um truque de código: não existe caminho
  legítimo para automatizar o WhatsApp pessoal de alguém por fora da API
  oficial, e os atalhos não-oficiais violam os termos e arriscam o número.

## Instagram: o que dá e o que não dá (honestidade)

Pedido do Pedro em 30/12/2026 ("agora também o Instagram por favor"), no
mesmo padrão do WhatsApp. O app entrou como módulo web no `REGISTRO_APPS`,
com o limite dito na cara, no cartão e aqui:

- **A casca não lê DMs nem posta sozinha**, e nunca pede senha ou código.
- **O que o app faz:** "abre o Instagram" / "abre meu Instagram" mostra o
  cartão com botões para instagram.com e para o perfil configurado em
  nova aba. O perfil é guardado por voz ("meu Instagram é arroba
  seu-usuario", nível livre, fica no aparelho); na versão pessoal ele
  pode vir da camada privada de dados — perfil pessoal nunca fica fixo
  no código público. "Prepara legenda casa nova no Jardim Lusitano" monta o texto ditado
  pronto para copiar (botão Copiar legenda) — o Pedro cola e publica ele
  mesmo. Preparar legenda é nível **confirmação** (§6); abrir é **livre**.
  Tudo entra no log auditável, e o cartão avisa: nada foi postado.
- **Postar continua exigindo a confirmação do Pedro.** Publicação
  automática de verdade exigiria a API oficial do Instagram com conta
  comercial e revisão do app pela Meta — decisão de produto futura.

## Loja de aplicativos (simulação) e processo de instalação

Pedido do Pedro em 30/12/2026 ("simula a loja onde teria os aplicativos pra
baixar e vamos fazer esse teste"). A loja entrou na casca como app do
`REGISTRO_APPS` (🏪 Loja, sem opções clicáveis na tela principal), com o limite dito no
cartão: **é uma simulação com catálogo local**. A loja real — aplicativos
vindos de fora, download de verdade, assinatura do app e revisão de
segurança — é etapa com servidor. O processo simulado é o processo real
desenhado, para o Pedro testar a experiência:

1. **Catálogo** ("abre a loja"): aplicativos disponíveis com ícone, nome,
   descrição, tamanho, avaliação (★) e as permissões que cada um pede,
   mais a lista dos já instalados no sistema. Catálogo simulado inicial:
   🧘 Meditação (2,4 MB, ★4,8), 🍳 Receitas (5,1 MB, ★4,6),
   🎧 Podcasts (8,7 MB, ★4,7), 🎮 Jogos (3,2 MB, ★4,5), 📄 Scanner (4,0 MB, ★4,4)
   — tamanhos e avaliações fictícios e coerentes, dados dos apps ditos
   como simulados nas telas deles.
2. **Instalar** ("instala o aplicativo meditação" ou botão Instalar): cartão
   com as **permissões que o app pede** para aprovar ou recusar — nível
   **confirmação** (§6); recusar não instala nada. Aprovando, barra de
   progresso de download/instalação (0→100%) e o app **entra de verdade
   no `REGISTRO_APPS`**: passa a abrir por voz ("abre o aplicativo
   clima") com tela funcional simples, aparece em "quais aplicativos
   você tem" e a instalação fica lembrada no aparelho
   (`store 'appsInstalados'` — reinstala sozinho ao reabrir a casca).
   Abrir um app da loja ainda não instalado oferece a instalação.
3. **Desinstalar** ("desinstala o aplicativo meditação" ou botão no
   catálogo): confirmação antes; confirmado, o app sai do registro, do
   aparelho e fecha se estiver aberto. **Aplicativo do sistema não
   desinstala** (Navegador, WhatsApp, Instagram etc.) — a casca recusa
   com explicação.
4. **Tudo no log auditável**: abrir a loja, pedir instalação, aprovar ou
   recusar permissões, instalar, desinstalar e cancelar.

Na loja real (etapa com servidor), o mesmo processo vale, trocando o
catálogo local por um catálogo servido: o app baixa como módulo web
(HTML/CSS/JS) assinado, o manifesto declara as permissões do mesmo jeito,
e a aprovação do Pedro continua sendo a trava — nenhum app instala,
envia, apaga ou paga sem passar pelos níveis do §6.

## Emulação: aplicativo de verdade dentro da janela (31/12/2026)

Pedido do Pedro: "será que a gente consegue emular ele pra fazer um teste,
eu queria testar aplicativo de verdade funcionando nele". Entrou o app
🕹️ **Emulador** no registro (comandos: "abre o emulador", "abre o chip-8",
"emula um aplicativo"), com três caminhos avaliados — e a honestidade de
qual é emulação de verdade e qual não é:

### 1. CHIP-8 — emulação de verdade, rodando agora ✅

A casca ganhou um emulador CHIP-8 completo: a máquina virtual dos anos
1970 (COSMAC VIP) com 4 KiB de RAM, 16 registradores V0–VF, pilha de 16
níveis, timers de 60 Hz, tela monocromática 64×32, keypad hexadecimal de
16 teclas e as 35 instruções clássicas executadas em ciclo
fetch-decode-execute, opcode a opcode. O programa que roda é um CHIP-8 de
verdade, escrito para o Dot AR e livre (bolinha que se move com as teclas
2/4/6/8, botões na janela): o Dot AR não desenha a bolinha — quem desenha
é o programa emulado, via instrução `DXYN` (sprite XOR), e a janela mostra
PC, último opcode e contagem de instruções para provar. Pausar e reiniciar
na janela; em espera, a emulação pausa e o estado fica guardado. Limite:
CHIP-8 é uma VM simples de propósito — prova o conceito de emulação
dentro da janela, não é um console moderno nem um celular.

### 2. Aplicativo web/PWA real embutido — de verdade, quando o site deixa ✅

A mesma janela abre aplicativo web real em `iframe` (Wikipédia e
OpenStreetMap prontos, campo para qualquer endereço): é o site de verdade
rodando dentro do Dot AR, não uma cópia. Limite dito na janela: muitos
sites bloqueiam incorporação (`X-Frame-Options`/CSP — bancos, redes
sociais, WhatsApp Web), e nesses casos a tela fica em branco; o fallback
honesto é o botão **Abrir fora**, que abre o serviço em nova aba. Não há
como forçar um site que bloqueia a rodar embutido sem proxy/servidor
próprio (etapa futura, com custo e implicações de segurança/login).

### 3. APK Android de verdade — não roda na casca ❌ (decisão do Pedro)

APK continua não convertendo (seção acima) e também não emula dentro de
uma página: ele precisa de um **emulador Android de verdade**. Caminhos
reais, nenhum executado sem aprovação:

- **Nuvem (ex.: Appetize.io)**: o emulador Android roda no servidor deles
  e transmite para o navegador; dá para embutir na janela do Dot AR via
  iframe/SDK. Exige **conta do Pedro e upload do APK** (o arquivo do app,
  que só ele tem/detém os direitos de testar). Plano grátis pesquisado em
  31/12/2026: ~30 minutos/mês, sessões de até 3 minutos; incorporação na
  página é recurso de plano pago (a partir de dezenas de dólares/mês —
  conferir preço vigente antes de qualquer decisão). **Nenhuma conta foi
  criada e nada foi gasto.**
- **Emulador local/servidor próprio** (Waydroid no Linux, Android Emulator
  oficial): APK roda de verdade sob nosso controle, mas pesado (GBs de
  imagem, aceleração de hardware), com a interface do Android aparecendo
  dentro da janela — etapa de PC/servidor, não da casca no celular.
- **Reescrever como módulo web** (caminho do produto, seção acima): para o
  app que importa, recriar a função como app Dot AR comandado por voz.

Para o Pedro testar um APK específico, o próximo passo é dele: dizer qual
app/APK e aprovar criar a conta no serviço de nuvem (ou fornecer o APK
para um emulador local quando houver servidor). Sem isso, o que já dá
para testar de verdade hoje é o CHIP-8 emulado e os apps web embutidos.
