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
- O DOTAR é comandado por voz: o app nasce como cartão generativo dentro da
  casca, não como janela do sistema antigo.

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
| `openApp(id, titulo, build)` | Cria o cartão do app e põe em foco; `build(body)` monta a tela |
| `focusApp(id)` / `waitApp(id)` / `closeApp(id)` | Ciclo de vida (abaixo) |
| `respond(fala, html?)` | DOTAR fala, mostra cartão opcional e volta a ouvir |
| `card(html)` | Cartão generativo avulso |
| `store.get(chave, padrão)` / `store.set(chave, valor)` | Dados persistentes do app (localStorage) |
| `logAction(nível, comando, resultado)` | Registra no log auditável |
| `esc(texto)` | Escapa texto do usuário antes de pôr no HTML |

## Ciclo de vida: foco, espera, fechar

- **Abrir** ("abre o aplicativo X"): o app nasce como cartão e entra **em
  foco**. Se já estava aberto, volta ao foco com o estado como estava.
- **Um em foco por vez**: abrir outro app tira o anterior da tela e o deixa
  **em espera** (chip "Em espera" na tela; tocar volta). Estado preservado —
  nada se perde ao trocar de app. Por voz: "deixa o aplicativo em espera".
- **Fechar** ("fecha o aplicativo" ou botão Fechar): o cartão sai e o app
  encerra. Dados guardados com `store` sobrevivem ao fechamento.
- **Listar** ("quais aplicativos você tem"): mostra todos os apps com ícone,
  descrição, comando de abrir, permissões declaradas e estado atual
  (em foco / em espera / fechado).

## Apps atuais

| App | Comandos de voz | Permissões |
|---|---|---|
| 🌐 Navegador | "abre o navegador" | livre |
| 🧮 Calculadora | "abre a calculadora", "quanto é 12 x 8" | livre |
| ⏱️ Cronômetro | "abre o cronômetro" | livre |
| 📝 Bloco de notas | "abre o bloco de notas", "anota …" | livre |
| 🛒 Lista de compras | "abre a lista de compras", "adiciona X na lista", "tira X da lista" | livre |
| 💬 WhatsApp | "abre o WhatsApp", "manda WhatsApp dizendo que …", "prepara mensagem no WhatsApp …" | livre (abrir) + confirmação (preparar mensagem) |
| 📸 Instagram | "abre o Instagram", "abre meu Instagram", "prepara legenda …" | livre (abrir) + confirmação (preparar legenda) |
| 🏪 Loja | "abre a loja", "instala o aplicativo clima", "desinstala o aplicativo clima" | livre (catálogo) + confirmação (instalar/desinstalar) |

Bloco de notas e Lista de compras entraram só com manifesto + função, sem
mexer no núcleo — é a prova de que app novo é barato de adicionar.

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
`REGISTRO_APPS` (🏪 Loja, chip "Abre a loja" na tela), com o limite dito no
cartão: **é uma simulação com catálogo local**. A loja real — aplicativos
vindos de fora, download de verdade, assinatura do app e revisão de
segurança — é etapa com servidor. O processo simulado é o processo real
desenhado, para o Pedro testar a experiência:

1. **Catálogo** ("abre a loja"): aplicativos disponíveis com ícone, nome,
   descrição, tamanho, avaliação (★) e as permissões que cada um pede,
   mais a lista dos já instalados no sistema. Catálogo simulado inicial:
   🌤️ Clima (2,4 MB, ★4,8), 🎵 Música (5,1 MB, ★4,6), 🗺️ Mapas
   (8,7 MB, ★4,7), 💰 Finanças (3,2 MB, ★4,5), 🖼️ Fotos (4,0 MB, ★4,4)
   — tamanhos e avaliações fictícios e coerentes, dados dos apps ditos
   como simulados nas telas deles.
2. **Instalar** ("instala o aplicativo clima" ou botão Instalar): cartão
   com as **permissões que o app pede** para aprovar ou recusar — nível
   **confirmação** (§6); recusar não instala nada. Aprovando, barra de
   progresso de download/instalação (0→100%) e o app **entra de verdade
   no `REGISTRO_APPS`**: passa a abrir por voz ("abre o aplicativo
   clima") com tela funcional simples, aparece em "quais aplicativos
   você tem" e a instalação fica lembrada no aparelho
   (`store 'appsInstalados'` — reinstala sozinho ao reabrir a casca).
   Abrir um app da loja ainda não instalado oferece a instalação.
3. **Desinstalar** ("desinstala o aplicativo clima" ou botão no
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
