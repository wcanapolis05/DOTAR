# DOTAR — Documento de Requisitos (MVP)

Versão 1.0 — 30/12/2026
Autor do projeto: Pedro Henrique Moreira Martins
Contexto: projeto em desenvolvimento e futuro lançamento (TCC entra depois, quando Pedro começar a estudar o TCC)

## 1. Visão

O DOTAR é um sistema operacional 100% inteligente, baseado em intenção. Não há janelas, ícones nem área de trabalho: o usuário conversa por voz, diz o que quer, e só aparece o cartão, formulário, mapa ou documento necessário para aquela tarefa — que some quando a tarefa termina.

**Nome e pronúncia:** o nome do sistema é **DOTAR**, pronuncia-se **"Dot AR" (dót-ár)**, nunca "do-TÁR" (correção do Pedro, 30/12/2026). Pedro também se refere ao sistema como **"Dot"** (dót). Quando o sistema se apresenta pelo nome completo, deve soar "Dot AR".

**Escuta direta, sem palavra de ativação (decisão do Pedro, 30/12/2026 à noite):** a ativação por nome ("Dot") não respondeu bem no teste real dele e foi **suspensa por enquanto**. Depois do primeiro toque que libera o microfone (exigência do navegador), a escuta é direta: qualquer comando ou conversa falada é respondido, sem precisar chamar o nome. Falar "Dot"/"Dot AR" no começo continua aceito e é simplesmente ignorado; "Dot" sozinho responde "Pois não?". "Dorme"/"para de ouvir" pausa a escuta e o toque no núcleo retoma. A ativação por nome volta como **etapa futura, com modelo dedicado de detecção de palavra de ativação (wake word)** — não com transcrição do navegador, que foi o que falhou.

## 2. Público

- Público geral e profissional, com foco em pessoas jovens e conectadas.
- Beachhead (primeiro público do MVP): profissionais que vivem de agenda, e-mail e documentos. A dor deles é a fragmentação: calendário num lugar, caixa de entrada em outro, arquivos espalhados, mensagens em vários aplicativos.

## 3. Princípios de interação

1. **Voz primeiro.** A pessoa fala naturalmente, sem apertar botão de microfone. Digitar é apoio, para quando não dá pra falar.
2. **Um aplicativo em foco.** Quando um app roda, os outros ficam fora da tela, em espera, com o estado preservado. Tocar no app em espera traz ele de volta.
3. **Interface generativa.** A tela nasce da tarefa: só o necessário aparece, nada de janelas vazias.
4. **Identidade viva.** Um núcleo de milhares de partículas pequenas: ouvindo, ondulam com a voz; pensando, se juntam devagar num centro denso; respondendo, se espalham enquanto o DOTAR fala em ritmo natural de conversa. Nada de bola inflando e desinflando, nada de voz acelerada de robô.
5. **Confirmação antes de agir fora.** Enviar e-mail, agendar com outras pessoas, apagar ou pagar exige confirmação explícita do usuário, com o conteúdo exato na tela.

## 4. Arquitetura proposta

- **Base:** sistema leve (Linux) cuidando de drivers, rede, arquivos e segurança. O DOTAR não reinventa o kernel; ele muda a camada de interação.
- **Meio:** agente de IA com ferramentas (agenda, e-mail, documentos, lembretes, busca) e níveis de permissão por tipo de ação.
- **Frente:** interface generativa que monta cartões sob demanda a partir da intenção.

## 5. As 10 tarefas do MVP

| # | Tarefa | O usuário diz | O DOTAR faz |
|---|--------|---------------|-------------|
| 1 | Como tá meu dia | "Como tá meu dia?" | Resume agenda, e-mails importantes e pendências num cartão só |
| 2 | Agendar reunião | "Agenda reunião com a Ana amanhã às 10h" | Cria o evento, convida, confirma antes de enviar |
| 3 | Resumir e-mails | "Resume meus e-mails" | Separa o que precisa de resposta do resto |
| 4 | Rascunhar resposta | "Responde que aceito e mando sexta" | Escreve o rascunho, mostra, envia só com aprovação |
| 5 | Achar documento | "Acha o contrato da casa" | Busca por conteúdo, não por nome de arquivo |
| 6 | Resumir documento | "Resume esse contrato" | Entrega datas, valores e obrigações em tópicos |
| 7 | Anotações viram documento | "Transforma minhas anotações em ata" | Gera ata/proposta formatada |
| 8 | Lembretes | "Me lembra de pagar o boleto sexta" | Cria e dispara o lembrete |
| 9 | Preparar reunião | "Prepara minha reunião das 14h" | Junta pauta, participantes, documentos e histórico |
| 10 | Fechar o dia | "Fecha meu dia" | Resume o que foi feito e o que ficou pra amanhã |

## 6. Permissões

- **Livre (sem perguntar):** ler agenda/e-mail/documentos do próprio usuário, resumir, buscar, rascunhar.
- **Com confirmação:** enviar e-mail ou mensagem, criar evento com convidados, compartilhar documento.
- **Confirmação reforçada** (decisão do Pedro, 30/12/2026): apagar arquivos/e-mails, pagar, transferir/fazer pix e mudar configurações de segurança não são recusados, mas exigem duas etapas — o DOTAR mostra exatamente o que será apagado/pago, item a item, o usuário confere a lista e confirma de novo ("Confirmar mesmo assim") antes de executar. Cancelar em qualquer etapa não executa nada. Cada etapa fica registrada no log auditável.

Toda ação do agente fica registrada num log auditável: o que foi pedido, o que foi feito, quando.

## 7. Métricas de validação

Comparar DOTAR × desktop tradicional nas 10 tarefas, com 5–10 profissionais do perfil beachhead:

- Tempo para concluir cada tarefa
- Número de erros
- Satisfação (questionário SUS)
- Taxa de conclusão sem ajuda

A hipótese: intenção por voz + interface generativa reduz tempo e erros nas tarefas de agenda/e-mail/documentos. Se os números não sustentarem, o projeto ajusta a rota — resultado negativo também é resultado.

## 8. Fora do escopo do MVP

- Kernel próprio ou drivers novos
- Loja de aplicativos de terceiros
- Jogos e edição pesada de vídeo
- Qualquer gasto antes da validação (Fase 4)

## 9. Regras do projeto

- Uma fase só começa quando a anterior entrega.
- Se uma fase atrasar duas semanas seguidas, corta escopo — não aumenta horas.
- Custo zero até a validação; qualquer gasto só com aprovação e teto definidos.
- O DOTAR não rouba tempo das frentes que pagam as contas (leads e aplicativos).

## 10. Tela de bloqueio — decisão do Pedro (01/01/2027, 17h41)

Pedro aprovou a tela de bloqueio do Dot AR e definiu o desenho em duas etapas:

1. **Ativação por voz com reconhecimento do dono:** o Dot fica dormente na tela de bloqueio, acorda por voz e verifica se quem falou é o usuário (verificação de locutor pelo timbre da voz).
2. **Digital como segunda etapa de verificação:** nas palavras dele, "qualquer coisa a gente faz esse desbloqueio via digital mesmo" — a impressão digital entra como segunda etapa de verificação do desbloqueio.

**Ordem na fila (atualizada):** a ordem original era implementar depois do teste geral e das correções. Em **02/01/2027 (09h52)** Pedro mudou a ordem — **"Coloca a segurança, depois os testes"** — e a etapa de segurança entrou na frente, antes do retorno do teste geral (ver seção 11).

**Limites honestos (já ditos ao Pedro):**

- Reconhecimento de voz é **conveniência, não cofre**: voz pode ser gravada e reproduzida. Ele serve para acordar e reconhecer o dono no uso do dia a dia, não como única barreira de segurança.
- **Digital real no navegador depende de WebAuthn/passkey do aparelho**, quando disponível: nesse caso quem verifica a digital é o próprio aparelho (a digital nunca sai dele nem é lida pelo Dot AR). Sem WebAuthn disponível, o Dot AR **declara o limite** em vez de fingir biometria — nada de botão que simula leitura de digital.
- As ações sensíveis (apagar, pagar, transferir) **mantêm a confirmação reforçada em duas etapas** já escolhida pelo Pedro (seção 6), mesmo com a tela de bloqueio ativa.
- Segurança profunda — criptografia de ponta a ponta, servidor sem enxergar os dados — é a etapa de mapeamento de segurança da seção 11; a tela de bloqueio não substitui isso.

## 11. Etapa de segurança — nova ordem do Pedro (02/01/2027, 09h52)

Pedro perguntou se o sistema já estava com a etapa de segurança e, ao saber que ela vinha depois do teste geral, mudou a ordem: **"Coloca a segurança, depois os testes"**. A etapa de segurança entra **agora**, antes do retorno do teste geral dele. Isso substitui a ordem anterior (teste → correções → segurança). O teste geral e as correções dele vêm depois; personalização/visual continua por último, com a identidade de partículas congelada. Página hospedada e GitHub só com ordem dele.

**Alvo realista (já esclarecido ao Pedro):** nenhum sistema é inviolável. O objetivo é invasão cara demais e estrago mínimo, com o servidor sem enxergar os dados. Nunca prometer inviolável.

**Conteúdo da etapa, nesta ordem:**

1. **Tela de bloqueio** (seção 10): voz acorda e reconhece o dono (verificação de locutor) + digital como segunda etapa. Limites honestos da seção 10 valem integralmente: voz é conveniência, não cofre; a transcrição do navegador não identifica quem falou — reconhecimento de locutor exige modelo dedicado local; digital real é WebAuthn/passkey do aparelho quando disponível, sem fingir biometria onde não há; sem a segunda etapa cadastrada, a casca não bloqueia (não tranca o dono pra fora nem finge desbloqueio).
2. **Mapeamento de onde reforçar a segurança**: superfícies, riscos e reforços registrados em `dotar-seguranca-mapeamento.md`.
3. **Desenho da criptografia de ponta a ponta**: servidor cego (só texto cifrado e metadados mínimos), chaves nascidas e guardadas no aparelho, AES-GCM nos dados, desbloqueio liberando a chave (digital/frase-senha — voz sozinha nunca), código de recuperação com o limite dito na cara. Detalhado em `dotar-seguranca-mapeamento.md`; a implementação completa é da etapa de infraestrutura/servidor.

**Ordem interna (escolha do Pedro, 02/01/2027, 11h20):** entre criptografia local dos dados do aparelho e reconhecimento de voz local, ele escolheu **pesquisar e prototipar o reconhecimento de voz primeiro**. Pesquisa e protótipo registrados em `dotar-voz-locutor-pesquisa.md`: modelo escolhido pra etapa real é o CAM++ (3D-Speaker) em ONNX via onnxruntime-web, tudo no aparelho; na casca entrou o protótipo do fluxo (cadastro em 3 frases com captura real e áudio descartado, comparação por cosseno pronta e testada) declarando que o modelo ainda não está instalado e que nenhuma verificação é feita ainda. Criptografia local vem depois; E2EE segue na etapa de servidor.

**Mantido durante toda a etapa:** confirmação reforçada para apagar/pagar, log auditável sem registrar valor sensível, dado real nunca no código público nem na página de teste, preparar ≠ executar.

**Modelo de voz embutido (02/01/2027, 11h22):** Pedro aprovou os ~40 MB ("Aprovo os ~40 MB, embute o modelo de voz"). CAM++ ONNX (28.281.165 bytes, SHA-256 conferido) + onnxruntime-web WASM (~11,3 MB) = ~39,6 MB na primeira instalação, cache no aparelho depois; cadastro em 3 frases guarda só a assinatura (embedding médio de 192), áudio descartado; verificação com frase-desafio sorteada e limiar provisório 0,6 (calibrar com gravações reais), 3 falhas pausam a voz por 5 min; reconhecendo o dono, pede a digital — voz sozinha nunca destrava; replay/clonagem declarados como limite permanente. Licença Apache-2.0 com ressalva VoxCeleb não-comercial pra lançamento. Detalhes e validação em `dotar-voz-locutor-pesquisa.md`. Testes 749/749. Página hospedada e GitHub só com ordem dele; depois, criptografia local dos dados do aparelho.

**Cofre local — criptografia dos dados do aparelho (02/01/2027, 11h32):** implementado na casca como opt-in ("ativa o cofre local"), sem ativar sozinho. Os dados criados no aparelho (notas, lembretes, compromissos da casca, contatos guardados, finanças, saúde, fotos, alarmes, listas, registros de teste e a pilha de desfazer/refazer) são cifrados por categoria com AES-GCM e chave derivada da senha **digitada** (PBKDF2-HMAC-SHA-256, 600 mil iterações, sal aleatório); as cópias legíveis são apagadas do armazenamento só depois de tudo gravado cifrado, e falha na ativação mantém o legível. Aberto, o decifrado vive só na memória e cada gravação recifra; "tranca o cofre" (e bloquear a tela) apaga chave e memória; trancado, comando é recusado sem executar, gravação não sobrescreve o cifrado e backup não sai incompleto. Senha nunca falada/guardada/registrada; sem a senha não há recuperação, nem pelo Dot AR. Fora do cofre nesta etapa, declarado no status: configurações, nome, log auditável, estado da segurança/assinatura da voz e a camada sincronizada (agenda/e-mail/documentos/contatos). Desativar exige cofre aberto e confirmação reforçada em duas etapas. Testes 767/767. Página hospedada e GitHub só com ordem dele — ativar o cofre é decisão dele, com a senha dele. Próximos passos da etapa: bloqueio automático por inatividade, abrir o cofre com a digital (WebAuthn PRF, quando o aparelho suportar), calibrar o limiar da voz com gravações reais e E2EE na etapa de servidor.

**Bloqueio automático por inatividade (02/01/2027, 12h32):** implementado na casca, padrão 5 min sem uso, ajustável por voz/configurações de 1 a 120 min ou desligado. No prazo, a tela bloqueia só com a digital cadastrada (sem segunda etapa não tranca o dono pra fora) e o cofre aberto tranca, apagando chave e decifrado da memória; sem digital cadastrada nem cofre ativo não há o que trancar e o status declara isso. Comando, toque e tecla contam como uso; desbloquear com a digital e abrir o cofre também. Não tranca no meio de comando, fala ou teste guiado; voltar pra aba depois do prazo tranca na volta. Trancar sozinho não fala — cartão e log auditável com o motivo. Testes 786/786. Página hospedada e GitHub só com ordem dele; padrão de 5 min aguardando opinião dele (5, 15 ou desligado). Próximos passos: abrir o cofre com a digital (WebAuthn PRF quando o aparelho suportar), calibrar o limiar da voz, E2EE na etapa de servidor.

**Abrir o cofre com a digital — WebAuthn PRF (02/01/2027, 13h32):** implementado na casca. O cofre passou a ter chave-mestra aleatória embrulhada pela senha digitada; com o cofre aberto e a digital cadastrada, "ativa abrir o cofre com digital" embrulha a mesma chave-mestra também pela chave derivada do PRF da passkey (HKDF-SHA-256), e "abre o cofre com digital" abre sem digitar a senha. A senha continua valendo sempre — digital é conveniência, não substitui a senha nem vira recuperação. Aparelho sem PRF utilizável, digital recadastrada ou PRF errado: recusa honesta, cofre continua trancado e a senha segue o caminho; cadastro da digital já pede a extensão PRF e registra se o aparelho suporta. Cofre antigo (chave direto da senha) migra ao ativar a digital confirmando a senha digitada: envelopes novos em prefixo próprio, virada num registro só, envelopes antigos apagados só depois — senha errada na migração não muda nada. "Desativa abrir o cofre com digital" volta a ser só senha. Testes 804/804. Página hospedada e GitHub só com ordem dele. Próximos passos: calibrar o limiar da voz com gravações reais, E2EE na etapa de servidor; teste geral dele depois da segurança.

**Log auditável com cadeia de hashes (02/01/2027, 13h43):** cada registro do log passou a carregar número de sequência, o hash do registro anterior e o próprio hash SHA-256 (síncrono, porque o registro é síncrono em toda a casca); a cabeça da cadeia fica guardada à parte. "Verifica o log" confere a cadeia inteira dos últimos 200 registros e aponta onde quebrou: registro editado, apagado do meio ou fim truncado são detectados, e gravar registro novo não "sara" a quebra. Limpar o log nas configurações remove os registros mas deixa um registro encadeado dizendo quantos saíram — a limpeza não apaga o próprio rastro. Registros antigos são selados na primeira gravação após a atualização (adulteração anterior à selagem não é detectável). Limite honesto declarado na tela: quem tem acesso ao armazenamento do aparelho e conhece o algoritmo pode recalcular a cadeia inteira; ela torna a adulteração detectável no uso comum, não impossível — âncora externa é etapa de servidor. Testes 812/812. Página hospedada e GitHub só com ordem dele. Próximos passos: calibrar o limiar da voz com gravações reais, E2EE na etapa de servidor; teste geral dele depois da segurança.

**Espera progressiva na senha do cofre (02/01/2027, 14h07):** senha errada repetida não é mais testada em sequência livre no aparelho. As 2 primeiras falhas não punem (erro de digitação), da 3ª a espera dobra — 30 segundos, 1, 2, 4 minutos — até o teto de 5 minutos, nunca trancando o dono pra sempre; a digital, quando ativa, continua abrindo durante a espera. Durante a espera a senha nem é testada e tentar não estende o prazo; o contador fica guardado no aparelho, então fechar e reabrir a página não zera; campo vazio não conta como falha e senha certa (ou abertura com a digital) zera o contador. Status da segurança declara falhas seguidas e espera restante. Limite honesto declarado na ajuda: quem copiar o armazenamento e testar a senha fora do aparelho não passa por essa espera — a barreira nesse caso é a senha longa + PBKDF2 de 600 mil iterações. Testes 823/823. Página hospedada e GitHub só com ordem dele. Próximos passos: calibrar o limiar da voz com gravações reais, E2EE na etapa de servidor; teste geral dele depois da segurança.

**Backup legível só com confirmação explícita (02/01/2027, 14h23):** "faz backup" não gera mais o arquivo legível direto. Primeiro mostra o aviso com as categorias que entrariam, recomenda o backup cifrado e só gera o legível após o toque explícito em "Gerar legível mesmo assim"; cancelar não gera nada, e pedido/confirmação/cancelamento entram no log. "Faz backup legível/sem cifrar/comum" passa pela mesma confirmação. Testes 824/824. Página hospedada e GitHub só com ordem dele.
