# DOTAR — Documento de Requisitos (MVP)

Versão 1.0 — 30/12/2026
Autor do projeto: Pedro Henrique Moreira Martins
Contexto: projeto em desenvolvimento e futuro lançamento (TCC entra depois, quando Pedro começar a estudar o TCC)

## 1. Visão

O DOTAR é um sistema operacional 100% inteligente, baseado em intenção. Não há janelas, ícones nem área de trabalho: o usuário conversa por voz, diz o que quer, e só aparece o cartão, formulário, mapa ou documento necessário para aquela tarefa — que some quando a tarefa termina.

**Nome, pronúncia e chamada por voz:** o nome do sistema é **DOTAR**, pronuncia-se **"Dot AR" (dót-ár)**, nunca "do-TÁR" (correção do Pedro, 30/12/2026). Ao falar com o sistema, a chamada é sempre **"Dot"** (dót) — decisão do Pedro, 30/12/2026: "Dot" sozinho acorda o sistema ("Pois não?") e "Dot, <comando>" executa direto. "Dot AR" e transcrições prováveis do reconhecimento ("dot ar", "dótar", "dotar", "dotá", "doutar") seguem aceitas como alternativas. A chamada só vale no começo da fala — "dot" no meio de uma frase não acorda. Quando o sistema se apresenta pelo nome completo, deve soar "Dot AR"; ao se referir à chamada, diz "Dot".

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
