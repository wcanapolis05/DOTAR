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
   para medir se a pessoa descobre sozinha como pedir.
3. A pessoa fala ou digita. Se travar, diz **"pular tarefa"** (conta como
   não concluída). **"cancelar teste"** sai sem salvar.
4. Ao final, o questionário de satisfação SUS (10 perguntas, 1–5) aparece
   na tela; a pessoa toca nas respostas.
5. O cartão final mostra conclusão (x/10), tempo por tarefa, tentativas
   extras e SUS (0–100), com o registro em JSON para copiar e guardar.
   **"resultado do teste"** relê o último registro salvo.

## Métricas registradas automaticamente

| Métrica | Como é medida |
|---|---|
| Tempo por tarefa | Do cartão da tarefa ao comando que acerta a tarefa |
| Conclusão sem ajuda | Tarefas concluídas ÷ 10 (pulada = não concluída) |
| Erros | Tentativas que não acertaram a tarefa antes do acerto |
| Satisfação | SUS padrão (0–100; ~68 é a média histórica de sistemas) |

Limitação conhecida da v1: nas tarefas com confirmação (agendar, responder),
o cronômetro para no comando, não no toque de confirmação.

## Comparação com o desktop tradicional

Na mesma sessão, depois do DOTAR, a pessoa faz 3 tarefas equivalentes no
jeito comum dela (agenda, e-mail, documento no celular/computador), com
cronômetro manual. Comparar tempo e erros tarefa a tarefa.

## Critério de leitura

- SUS médio ≥ 68 e conclusão ≥ 8/10: sinal verde para seguir à Fase 3 completa.
- SUS 50–67 ou conclusão 5–7/10: ajustar comandos/instruções e retestar.
- SUS < 50 ou conclusão ≤ 4/10: repensar a interação antes de investir mais.
