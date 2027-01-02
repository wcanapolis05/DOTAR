# DOTAR — Roteiro de validação com profissionais reais

Versão 1.0 — 30/12/2026 (preparação; testes ainda não começaram)

## Objetivo

Medir se intenção por voz + interface generativa conclui as 10 tarefas do MVP
mais rápido e com menos erros que o desktop tradicional (requisitos §7).
Resultado negativo também é resultado: se os números não sustentarem, ajusta a rota.

## Quem testa

- 5–10 profissionais que vivem de agenda, e-mail e documentos
  (corretores, vendedores, autônomos, assistentes, advogados, contadores).
- Sem relação com o projeto, para não enviesar.
- Cada pessoa testa uma vez, ~20 minutos, no celular ou computador.

## Regra de privacidade (inegociável)

- Testadores usam **só a casca com dados de teste** (`dotar-shell.html`).
- A versão pessoal (`dotar-pessoal.html`, dados reais do Pedro) **nunca**
  é mostrada a terceiros.
- Nada é enviado de verdade durante o teste: agendar/enviar são simulados
  e passam pela confirmação na tela, como no uso real.

## Como rodar

1. Abrir a casca e dizer **"começar teste"**.
2. O DOTAR apresenta as 10 tarefas, uma de cada vez, como objetivo
   ("Descubra como está o dia de hoje") — sem entregar o comando pronto,
   para medir se a pessoa descobre sozinha como pedir. A **ordem é
   contrabalanceada pelo código do testador** (rotação: T1 começa na 1ª
   tarefa, T2 na 2ª e gira, T3 na 3ª...), para a tarefa que sempre vem
   primeiro não medir só frieza e a que sempre vem por último não medir
   só aprendizagem/cansaço. A ordem apresentada e a posição de cada
   tarefa ficam gravadas no registro (e viajam no exportar/importar).
3. A pessoa fala ou digita. Se travar, diz **"pular tarefa"** (conta como
   não concluída). **"cancelar teste"** sai sem salvar.
   Se a página fechar/recarregar no meio, o progresso fica guardado no
   aparelho: ao reabrir, **"continuar teste"** retoma de onde parou (o
   tempo com a página fechada não conta; a interrupção fica registrada
   no resultado) e **"descartar teste interrompido"** apaga. Começar
   outro teste não sobrescreve o interrompido sem essa ordem.
4. Ao final, o questionário de satisfação SUS (10 perguntas, 1–5) aparece
   na tela; a pessoa toca nas respostas.
5. O cartão final mostra conclusão (x/10), tempo por tarefa, tentativas
   extras e SUS (0–100), com o registro em JSON para copiar e guardar.
   **"resultado do teste"** relê o último registro salvo.
6. Depois de cada testador, **"resumo dos testes"** mostra o agregado de
   todos os registros do aparelho: conclusão/SUS/tempo médios, conclusão
   e tempo por tarefa, a tarefa mais fraca e botão para copiar resumo +
   registros. Com menos de 5 testadores o cartão avisa que a amostra é
   pequena e não aplica o critério de leitura; com 5+, aplica.
7. Testadores em aparelhos diferentes: **"exporta os testes"** baixa o
   arquivo de registros (só código anônimo e números) e **"importa os
   testes"** no aparelho principal mescla sem duplicar — código T já
   usado por outro registro ganha o próximo código livre, com
   confirmação antes de gravar e "desfaz" se importar errado. Um backup
   do Dot AR também serve como fonte na importação.

## Métricas registradas automaticamente

| Métrica | Como é medida |
|---|---|
| Tempo por tarefa | Do cartão da tarefa à conclusão — nas tarefas com confirmação (agendar, responder), até o toque de confirmar/aprovar |
| Conclusão sem ajuda | Tarefas concluídas ÷ 10 (pulada = não concluída) |
| Erros | Tentativas que não acertaram a tarefa antes do acerto |
| Satisfação | SUS padrão (0–100; ~68 é a média histórica de sistemas) |

Nas tarefas com confirmação (agendar, responder), o comando sozinho não
conclui: o cronômetro só para no toque de confirmar/aprovar. Cancelar o
agendamento ou descartar o rascunho mantém a tarefa aberta (tempo segue
contando, nova tentativa conta como tentativa extra) até concluir ou pular.

## Comparação com o desktop tradicional

Na mesma sessão, a pessoa faz 3 tarefas equivalentes no jeito comum
dela (agenda, e-mail, documento no celular/computador), com cronômetro
manual. **A ordem das condições alterna pelo código:** código ímpar
(T1, T3...) faz o DOTAR primeiro e o computador depois; código par
(T2, T4...) faz o computador primeiro e o DOTAR depois (dizendo
"começar teste T2" ao chegar no DOTAR) — senão o jeito que sempre vem
depois ganha de graça o que a pessoa aprendeu no primeiro. A casca
grava a condição que veio primeiro no registro (pelo código); se a
condução sair do roteiro, corrigir por voz: **"o T2 fez o computador
primeiro"** (ou junto do tempo: "tempo no computador do T2 foi 10
minutos, ele fez o computador primeiro"). Ao terminar, registrar no próprio Dot AR, no código
daquele testador: **"tempo no computador do T1 foi 4 minutos em 3 tarefas
com 2 erros, concluiu 2 de 3 tarefas"** — tempo e conclusão podem ir
juntos ou separados (**"no computador o T1 concluiu 2 tarefas"**), e
registrar um lado preserva o outro (sem dizer quantas tarefas, a casca
conta as mesmas 10 e avisa; conclusão maior que o total não registra;
registrar de novo corrige, "desfaz" volta). O **"resumo dos testes"**
compara tempo médio **por tarefa**, erros médios e **conclusão média em
%** só dos testadores que têm os dois lados (Dot AR e computador) —
média de todo mundo contra média de poucos não entra na conta. O campo
viaja no exportar/importar registros.

O **"resumo dos testes"** também separa as médias do Dot AR por
**condição que veio primeiro** (começou pelo Dot AR × começou pelo
computador: conclusão, SUS, tempo e erros, com a diferença entre os
grupos), mas só com pelo menos **2 testadores de cada lado** — abaixo
disso ele diz quantos faltam em vez de mostrar média de uma pessoa só.
Quem fez o computador antes pode ter aprendido as tarefas, então
diferença entre os grupos sugere efeito de aprendizagem; não é prova
sozinha nem substitui o critério de leitura com 5+ testadores.

## Critério de leitura

- SUS médio ≥ 68 e conclusão ≥ 8/10: sinal verde para seguir à Fase 3 completa.
- SUS 50–67 ou conclusão 5–7/10: ajustar comandos/instruções e retestar.
- SUS < 50 ou conclusão ≤ 4/10: repensar a interação antes de investir mais.
