# AGENTS.md — ARD Nespereira · Bar Manager (Base44 dev environment)

## Como arrancar
```bash
docker compose -f docker-compose.base44.yml up -d
```
- **frontend**: Vite dev server (React 18) na porta 5173, mapeada para o host :3000. Live reload ativo. `frontend/` está bind-mounted.
- **backend**: FastAPI/uvicorn com `--reload` na porta 8000. Dependências vindas de `backend/requirements.base44.txt` (subconjunto leve de `requirements.txt` — NÃO usar o requirements.txt completo, tem pacotes pesados desnecessários ao runtime).
- **mongo**: mongo:7 com credenciais locais (ard/ardpass) definidas inline no compose.
- **Healthchecks**: `backend` faz probe a `GET /api/club/info` (200 sem auth) e `frontend` a `GET /` no Vite. Se `docker compose ps` mostrar `unhealthy`, o dev server está preso — `docker compose -f docker-compose.base44.yml restart frontend` (ou `backend`) resolve; não é preciso editar código.

## Arquitetura / wirings não óbvios
- **Origem única**: o Vite dev server faz proxy de `/api` → `http://backend:8000` (ver `frontend/vite.config.js`). Auth por cookies funciona same-origin — não ativar CORS nem expor URLs absolutas.
- `frontend/src/lib/api.js` lê `VITE_BACKEND_URL` (vazio em dev = caminho relativo `/api`).
- Backend faz seed automático de utilizadores no startup (`admin@ard.pt/admin123`, `tesoureiro@ard.pt/tesoureiro123`, `func1@ard.pt/func123`, …) e backfills de `tx_number`, códigos de fornecedor (F01…) e PINs automáticos de sócios.
- PIN de sócio = nº de sócio com zero-pad a 5 dígitos (ex.: 88 → 00088).
- Mongo não tem porta exposta ao host — só acessível dentro do compose network.

## Convenções do repo que partem builds
- **JSX só em ficheiros `.jsx`** (Vite): `src/index.jsx`, `src/App.jsx` e páginas. Não criar JSX em `.js`.
- `postcss.config.js`/`tailwind.config.js`/`craco.config.js` são CommonJS — o `package.json` NÃO pode ter `"type": "module"`.
- `craco.config.js` é legado do CRA e não é usado pelo Vite (mas requer `dotenv` se carregado — não importar).

## Verificar que funciona
1. `curl -sf -H "Host: external.example" http://localhost:3000/` → HTML (200).
2. `curl -s http://localhost:8000/api/club/info` → JSON com nome do clube.
3. No preview: login `admin@ard.pt` / `admin123` → Dashboard com KPIs.
4. Sócio: `/socio/login` nº `88` PIN `00088` (se os dados existirem).

## Fichas temporárias · Cartão "Não Cliente"
- Doc em `db.clients` com `is_temp: true` + `temp_slot` (1..3) e `archived`. Máximo **3 ativas** (`OCCASIONAL_MAX_ACTIVE`).
- Endpoints: `GET/POST /api/occasional-clients`, `DELETE /api/occasional-clients/{id}`, `POST /api/occasional-clients/{id}/transfer`. O `POST /api/clients` antigo com `is_walkin` continua a existir, mas o botão "Não cliente" usa o endpoint novo (limite + arquivo automático).
- Os cartões aparecem **só na aba Vender** (`OccasionalCards`), não no Dashboard.
- Cada cartão tem um lápis (`OccasionalCardEditor`): renomear a ficha (`PUT /api/clients/{id}`), editar os produtos dos consumos em aberto (`PUT /api/sales/{id}` com a lista de items) e **transferir para um sócio** (`POST /occasional-clients/{id}/transfer` — move as vendas, ajusta saldo/pontos do sócio, apaga a ficha e liberta a vaga).
- `_sync_temp_client_state()` corre após pagamentos, estornos, cancelamento e edição de vendas: a 0,00 € a ficha é arquivada (vaga libertada) e reaberta se voltar a ter dívida. Fichas arquivadas saem de `/api/clients` e das contagens do dashboard.
- Vendas destas fichas ficam com `source: "temp_client"` (mostrado como **Venda Não Cliente** em Transações) e não acumulam pontos.

## Textos do portal editáveis (cadeado do cabeçalho)
- `db.site_content` guarda `{key, value}`. `GET /api/site-content` devolve o mapa de overrides; `PUT /api/site-content` (só **admin**) grava um texto ou repõe o original quando `value` vem vazio.
- No frontend: `ContentProvider` (`src/context/ContentContext.jsx`, em `App.jsx`) + `src/components/EditableText.jsx`. Uso: `<EditableText k="page.vender.title" as="h1" className="...">Vender</EditableText>` — sem override mostra o texto original; com o cadeado aberto fica editável (Enter guarda, Esc cancela, reescrever o texto original repõe).
- O cadeado (`content-lock-btn`) fica no cabeçalho da sidebar, junto ao símbolo ARDN, e só aparece para `admin`. Enquanto está aberto mostra a barra `content-edit-banner`.
- Já marcados: títulos de todas as páginas de staff, etiquetas/grupos da navegação e os textos do cartão de Consumo Ocasional. Basta envolver mais textos em `EditableText` para os tornar editáveis.

## Cabeçalho em telemóvel
- O topbar (`AppLayout`) e as notificações (`HeaderAlerts`) usam `flex-wrap`: os avisos passam para a linha seguinte em ecrãs estreitos em vez de serem cortados. O relógio está escondido abaixo de `sm`.

## Menu: páginas agrupadas em abas
- **MBWay e Pedidos** (`nav-mbway`, `also: ["/pedidos","/mensagens"]`) → `src/pages/MbwayPedidos.jsx` com os separadores MBWay · Pedidos de sócio · Mensagens (`mbway-pedidos-tabs`). As rotas `/mbway`, `/pedidos` e `/mensagens` continuam a existir e abrem a aba certa (os links do `HeaderAlerts` mantêm o `?filter=`).
- **Transações** (`nav-transacoes`, `also: ["/historico","/ofertas"]`) → `src/pages/TransacoesHub.jsx` com Transações · Histórico · Ofertas da casa (`transacoes-tabs`); a aba Histórico fica escondida para `funcionario` (rota continua `StaffOnly`). Os itens `nav-pedidos`, `nav-mensagens`, `nav-historico` e `nav-ofertas` saíram do menu; o `NavLink` usa `item.also` para ficar ativo nas rotas irmãs.
- **Vender** (`nav-sell`, `also: ["/bilhetes","/rifas"]`) → `src/pages/Vender.jsx` com os separadores Loja Bar · Bilhetes e Merchandising · Rifas & Sorteios (`vender-tabs`, estado no `?tab=`). As antigas páginas/rotas `/bilhetes` e `/rifas` foram absorvidas (`nav-bilhetes` e `nav-rifas` removidos): `/bilhetes` redireciona para `/vender?tab=bilhetes` e `/rifas` para `/vender?tab=rifas`; `Bilhetes.jsx` e `Rifas.jsx` são renderizadas em modo `embedded`.
- **Stock** (`nav-stock`, `also: ["/fornecedores"]`) → `src/pages/Stock.jsx` com os separadores Stock · Fornecedores (`stock-tabs`, estado no `?tab=`; a aba Fornecedores só existe para admin/tesoureiro/presidente). A antiga página/rota `/fornecedores` (`nav-fornecedores`) foi absorvida: `/fornecedores` redireciona para `/stock?tab=fornecedores` e `Fornecedores.jsx` é renderizada em modo `embedded`.
- **Clientes e Sócios** (`nav-clients`, `also: ["/rankings"]`) → `src/pages/Clientes.jsx` com os separadores Clientes e sócios · Tabela de Feitos · Adesão de sócios (`clientes-tabs`, estado no `?tab=`). A antiga página/rota `/rankings` (`nav-rankings`) foi absorvida: `/rankings` redireciona para `/clientes?tab=rankings` e a página `Rankings.jsx` é renderizada em modo `embedded` (sem padding próprio).


## Página Direção (`/equipa`)
- `src/pages/Equipa.jsx` (item de menu `nav-equipa`, etiqueta editável — o clube renomeou-a para "Direcção") gere os utilizadores de staff e, por baixo, renderiza `src/components/DirectionMembers.jsx`.
- `DirectionMembers` lê `GET /api/clients` e mostra "Direção em funções" (`clients.direction_role`, inclui Assembleia Geral e Conselho Fiscal) e "Direções anteriores" (`clients.direction_history`, mandato mais recente primeiro). Cada sócio tem hiperligação para a ficha (`/clientes/{id}`).
- Só de leitura: cargos e mandatos editam-se na ficha do sócio (`ClienteFicha`, campos `direction_role`/`direction_history`, só admin/tesoureiro/presidente).

## Secrets
- `RESEND_API_KEY` (opcional) via dashboard Base44 → `/run/base44/app.env`, ligado ao serviço backend como último `env_file`. Sem ela, `send_email` falha graciosamente.
- `GEMINI_API_KEY` (necessária ao Lagarto Amarelo e à leitura de talões) no mesmo `env_file`. Modelo por omissão: `gemini-3.5-flash-lite` (`GEMINI_MODEL` sobrescreve), usado por `_gemini_generate` e pela visão dos talões. O `gemini-3.5-flash` esgota a quota free-tier (`429 generate_content_free_tier_requests` → widget com 502 "Algo correu mal"), por isso o lite é o default. A Gemini descontinua modelos antigos: `gemini-2.5-flash`/`gemini-2.0-flash` já devolvem 404 "no longer available to new users", e `gemini-3.8-flash`/`gemini-flash-latest` dão timeout no `generateContent`. Se o widget responder 502, ler o log (`Lagarto Amarelo (Gemini) falhou`) e testar `GET https://generativelanguage.googleapis.com/v1beta/models`.

## Portal do sócio
- Cabeçalho: saudação por hora do dia (`Bom dia/Boa tarde/Boa noite`) + mensagem fixa por estado de quotas (`QUOTA_GREETING` em `SocioPortal.jsx`, testid `socio-dynamic-greeting`).
- "Movimento do clube · Despesas trimestre ›" abre o modal com as despesas do trimestre (`GET /api/socio/expenses-quarterly`, descrições já anonimizadas com nº de sócio).
- "Insistir" num pedido pendente só ativa após 5 min (`POST /api/socio/consumption-requests/{id}/insist`); o staff recebe um pop-up em `HeaderAlerts` (`insist-popup`) alimentado por `insisted_at` dos pedidos pendentes`.
- **As Minhas Presenças**: o calendário (`PresenceCalendar.jsx`) tem setas de mês (`presence-month-prev/next`) que pedem `GET /api/socio/presences?month=YYYY-MM`; o mês seguinte fica desativado no mês corrente.
- **Aniversários no calendário**: `_presence_overview` devolve `birthdays` (`data → [{member_number, name, me}]` via `_month_birthdays`). Cada dia com aniversário mostra o nº de sócio (`presence-birthday-<data>`, ex.: `🎂88`) e o do próprio sócio tem anel âmbar (`ring-amber-400`).
- **Compensação de aniversário**: `_maybe_award_birthday` só atribui os pontos (idade ÷ 4) se o sócio tiver presença/venda nesse dia — é chamada por `_mark_presence`, pelo que a compensação entra logo após o primeiro consumo do dia.
- **Notificações lidas**: abrir o sino (`socio-bell-btn`) **ou** a lista de mensagens marca tudo como lido (`POST /api/socio/messages/read`, helper `markNotifsRead` em `SocioPortal.jsx`); o staff vê "✓ Lida pelo sócio" em `/mensagens`. `_socio_notif_query` usa `read_at: None` (apanha documentos sem o campo **e** com `read_at: null`).

## Pagamentos na app do sócio (MBWay · balcão)
- **Cotas**: `POST /api/socio/quotas/pay` com `pay_at_counter: true` cria o pedido (`db.mbway_payments`, `kind: "quota"`); a confirmação do staff lança a venda na conta corrente. Sem a flag é pedido MBWay.
- **Consumo**: `POST /api/socio/mbway-request` aceita `pay_at_counter` (`kind: "consumption"`, `mbway_phone` opcional). A confirmação regista o pagamento com `source: "counter"` e nota "Balcão". Em `/mbway` a coluna MBWay mostra "Balcão" quando não há telefone.
- **Sócio Honorário na app**: ativação **desativada por defeito** — `db.club_settings {id: "honorary_self_activation"}` (default `false`), exposta em `/api/club/info` e `/api/socio/quota-settings` e ligada pelo admin em `/clientes` (`honorary-app-toggle` → `PUT /api/club/honorary-settings`). Desligada, `POST /api/socio/honorary/activate` responde **403** e o portal mostra `socio-honorary-disabled` em vez do botão.

## Cartão "Valor em caixa" (Dashboard)
- **Caixa = só numerário da gaveta.** `_account_balances()` calcula `cash_balance` apenas com entradas em numerário (`_payment_cash_value`) ± depósitos/transferências/despesas em caixa − `cash_reset`. O MBWay **não** passa pela gaveta: entra no `bank_balance` (`mbway_in`), tal como os depósitos bancários. Ex.: venda de 30 € (20 numerário + 10 MBWay) → caixa +20 €, banco +10 €.
- O cartão `kpi-cash` mostra **só o numerário da gaveta** e, por baixo, "Recebido em numerário (desde o último acerto)" (`kpi-cash-numerario`). O MBWay **não** aparece neste cartão: é detalhado no cartão `kpi-bank` — "MBWay (entra direto)" (`kpi-bank-mbway`) + "Depósitos e movimentos" (`kpi-bank-deposits`), cuja soma é o `bank_balance`. Os detalhes só aparecem depois de revelar com o olho (o valor continua mascarado à direção por omissão).
- **Três valores, três acertos**: `_account_balances()` devolve `cash_balance` (gaveta), `bank_deposits_balance` (depósitos/movimentos bancários) e `mbway_balance` (MBWay recebido); `bank_balance` é a soma das duas parcelas do banco. Os acertos são movimentos em `db.cash_withdrawals` com `kind` `cash_reset`, `bank_reset` ou `mbway_reset` — não são receita nem despesa. Cada acerto grava o instante em `db.club_settings {_id: "opening_balances"}`.
- **Acertos com cadeado + 2 administradores**: o painel `AcertoPanel` (`acerto-panel` em `/banco`, só admin) tem um cadeado que abre com a palavra-passe do administrador (`POST /api/acertos/unlock`). Cada botão — `acerto-zero-cash`, `acerto-zero-bank`, `acerto-zero-mbway`, mais as contas de sócio/cliente e de fornecedor — cria um **pedido** em `db.acertos` (`POST /api/acertos`), que só corre quando um **segundo** administrador o confirma com a sua palavra-passe (`POST /api/acertos/{id}/approve`; o servidor responde 403 se for o mesmo que pediu). Recusar: `POST /api/acertos/{id}/reject`.
- **Zerar conta de sócio/cliente** põe `clients.balance` a 0; **zerar conta de fornecedor** fecha (`paid`, `balance_due: 0`, `write_off`) as encomendas e despesas em dívida desse fornecedor. Ambos ficam no Audit Log (`client_balance_reset` / `supplier_balance_reset`).
- **"Recebido em numerário" / "MBWay" no cartão são desde o último acerto**: `_account_balances()` soma só os pagamentos posteriores a `opening_balances`/aos acertos, por isso depois de zerar as contas o cartão fica a 0,00 em tudo.

## Abertura de caixa (Abrir bar) · diferença e alerta à administração
- O campo "Dinheiro em caixa ao abrir" é **texto** (`parseCash` em `AppLayout.jsx`, aceita `12,50` e `1.234,56`) — um `input type=number` descartava a vírgula (`12,50` → `1250`). Ao abrir, o campo vem preenchido com o valor que a app tem em caixa e mostra a diferença em tempo real.
- `POST /api/bar-status` (abrir) compara o declarado com `_expected_cash_in_drawer()` — o **saldo acumulado da gaveta** (`_account_balances().cash_balance`, inclui o que transitou de dias anteriores), não os movimentos de hoje (o detalhe do alerta continua a vir de `_cash_breakdown_today()`); grava `opening_cash_expected`/`opening_difference` em `db.club_state {_id:"bar"}` e, com diferença ≥ 0,01 €, cria um alerta em `db.cash_alerts` (`kind: "bar_open_difference"`) com `analysis` (causas prováveis conforme o sinal) e `breakdown` de `_cash_breakdown_today()` (numerário, depósitos para caixa, banco→caixa, depósitos no banco, devoluções, despesas em caixa, acertos e os últimos movimentos/pagamentos do dia). Audit: `bar_open` + `cash_open_difference`.
- Endpoints: `GET /api/cash-alerts` (admin/tesoureiro/presidente), `GET /api/cash-alerts/pending-count` (pill `header-alert-cash` no cabeçalho → `/banco`) e `POST /api/cash-alerts/{id}/ack` (só admin, audit `cash_alert_ack`).
- A página `/banco` mostra o bloco `banco-cash-alerts` (`src/components/CashOpenAlerts.jsx`) com a análise e o botão "Marcar como visto". Não há endpoint de eliminação: os alertas ficam no histórico, marcados como vistos.

## Bola de quotas junto ao nome
- `src/components/QuotaBall.jsx` (🟢 paid / 🟡 pending / 🔴 debt; não-sócios sem bola). Usada na lista de clientes, na ficha (`ficha-client-name`) e no POS (`Vender`).

## Rodada Mista (POS)
- Botão "Rodada Mista" em `Vender` → `src/components/RodadaMista.jsx` (modal). Backend em `db.group_tables`:
  `POST /api/group-tables` (2+ sócios, notifica cada um e marca presença), `POST /{id}/rounds` (valida stock e desconta), `POST /{id}/rounds/{n}/settle` (rotação: um sócio assume a rodada), `POST /{id}/split` (partes iguais ou por consumo; cria uma venda por sócio), `POST /{id}/close`.
- As vendas ficam com `source: "group_round"` e uma única linha-resumo: "Rodada Mista (Oferecida à Mesa)" ou "Rodada Mista (Partilha i/n)"; o detalhe dos produtos vai em `group_items`. O stock é abatido no lançamento da rodada, por isso estas vendas não voltam a mexer no stock.
- **Quem paga**: por omissão ninguém assume a despesa — cada rodada mostra "Quem paga?" vazio até o staff escolher (nunca pré-seleciona o primeiro sócio).
- **Divisão em partes iguais depois de alguém assumir uma rodada**: `_equal_split_members()` devolve os membros que ainda não pagaram nenhuma rodada da mesa — quem já assumiu (tem `rounds[].payer_client_id`) ou já liquidou a sua parte numa divisão por consumo (`split_parts[].client_id`) fica fora da divisão do que falta, porque a sua parte já está paga. `POST /{id}/split` (`mode: "equal"`) divide `remaining_total` (`_split_remaining()`, já sem o que foi dividido por consumo) só por esses mesmo quando a mesa já tem `split_parts` — a antiga mensagem "Esta mesa já tem consumos divididos" foi removida; se todos já pagaram, volta a dividir por todos (nunca fica sem ninguém). `GET /group-tables/{id}` devolve `equal_split_members` (o modal mostra-os e lista os excluídos em `rodada-split-excluded`) e `share_if_split` do sócio é 0 quando ele já pagou uma rodada. A divisão por consumo (`mode: "items"`) continua a poder atribuir consumos a qualquer membro, incluindo quem já pagou.
- **Mesa nova a partir da anterior**: ao abrir o modal, os sócios da última Rodada Mista (aberta ou fechada) vêm pré-selecionados; podem sair (chip com X antes de abrir) ou entrar outros.
- **Retirar sócio de uma mesa aberta**: `DELETE /api/group-tables/{id}/members/{client_id}` — tira-o de `members`, guarda-o em `departed` (`left_round`) e notifica-o. **Só sai a partir dessa rodada**: cada rodada guarda `members` no momento do lançamento, por isso as rodadas anteriores continuam associadas a ele e `_split_members()` volta a incluí-lo na divisão (`departed: true`, mostrado como "Anibal (saiu)"). Não é possível ficar sem sócios nem mexer em mesas fechadas.
- **Divisão por consumo às prestações**: `POST /{id}/split` com `mode: "items"` aceita `items_by_member` **parcial** (`[{round, product_id, quantity}]`) — cria a venda/pagamento só dos sócios dessa passagem, guarda o que foi dividido em `split_parts` e mantém a mesa aberta (`fully_split: false`, `remaining_total`) até tudo estar atribuído. Só a última passagem fecha a mesa. `GET /group-tables/{id}` devolve `split_remaining` (unidades por dividir), `remaining_total` e `split_members` — o modal `RodadaMista.jsx` constrói a lista de unidades e o total a partir daí. Uma rodada com consumos já divididos não pode ser assumida inteira (`/rounds/{n}/settle` responde 400).
- **Atalhos**: os 6 produtos com mais saída (`GET /products/top?limit=6`) aparecem como botões de um toque (`rodada-top-items`) e o lançamento é um só clique ("Lançar rodada rápida", `rodada-add-round`).
- **Talão detalhado**: `_group_rounds_detail()` guarda em cada venda `group_rounds` (`{number, total, items[], members_present[]}`) — o que foi servido em cada rodada e quem estava à mesa. `printReceipt` usa-o (e `covered_docs[].rounds` nos recibos de pagamento) para descrever as rodadas em vez da linha-resumo; o modal de fecho mostra o detalhe e o botão "Imprimir talão" (`data-testid="rodada-last-receipt"` após assumir uma rodada).
- Presenças do dia em `db.presences` (`client_id` + `date`), `GET /api/socio/presences/me`.

## Rodada Mista na app do sócio
- `GET /api/socio/group-tables` devolve as mesas abertas e as 5 últimas fechadas em que o sócio é membro (calcula `open_total`, `share_if_split`, `my_paid`).
- `POST /api/socio/group-tables` (`member_ids`) abre a mesa com o sócio autenticado incluído (mín. 2 elementos). Toda a criação passa por `_open_group_table()` — staff (`POST /api/group-tables`) e sócio usam o mesmo caminho (notificação + presença).
- **Ligar/desligar na app**: `db.club_settings {id: "rodada_mista_app_enabled"}` — **ativa por omissão** (`_rodada_mista_app_enabled()`), alterada em `PUT /api/club/rodada-mista-settings` (só admin; toggle `rodada-app-toggle` em `/clientes`, ao lado do Honorário; Audit `rodada_mista_settings`). Desligada, `GET /api/socio/group-tables` devolve `rodada_mista_enabled: false`, o `SocioRodadaMista` esconde "Iniciar nova rodada mista"/"Pedir consumo" e mostra `socio-rodada-disabled`, e `POST /socio/group-tables*` responde **403**. O balcão (`/vender`) não é afetado.
- Renomear mesa: `PUT /api/group-tables/{id}` com `{label}`. Na aba Vender há um lápis em cada cartão de mesa (`RodadaMistaCard`) e no cabeçalho da mesa dentro do modal `RodadaMista`.
- Ordem da aba Vender: Cliente/Sócio → avisos → Venda rápida → cartões de Mesa de grupo / Cliente Ocasional → produtos.

## Medalhas de conquistas (badges)
- `BADGE_DEFS` em `backend/server.py` (15 medalhas) + `_badges_for(client_id)`, calculadas a partir de vendas, presenças, rodadas e cotas.
- `GET /api/socio/badges` (app do sócio) e `GET /api/clients/{id}/badges` (consulta do staff — botão "Conquistas · medalhas de perfil" na ficha).
- Medalhas de eventos usam `db.events` (`kind`: `sueca`/`torneio`, `futebol`/`classico`) com `participants`/`participant_ids`; sem eventos registados ficam bloqueadas. "Sócio Honorário de Ouro" usa `is_honorary` + `honorary_annual_value`. "Padrinho" conta `db.clients.referred_by`.

## Arquivo histórico oficial (Historial e Palmarés)
- Conteúdo estático em `backend/club_archive_history.py`: identidade/estatutos, apoios municipais, património (Campo Dias Gonçalves), cronologia, 16 plantéis (1996/97–2023/24), palmarés, resultados oficiais da AF Guarda (6 épocas) e tradições. As linhas de resultado são escritas como `"J1: (C) Manteiga | 0–1 (D)"` e convertidas por `_matches()` — uma linha mal formatada rebenta o import (propositado).
- `GET /api/club-archive` e `GET /api/socio/club-archive` devolvem o documento de `db.club_archive` **mais** `legacy` (o arquivo estático) e `legacy` também vem na resposta do `PUT` — sem isso o separador Plantéis/Resultados ficava vazio depois de gravar.
- `_seed_club_archive_history()` (arranque) preenche história, palmarés e documentos (fontes) **só quando estão vazios**. Para repor o texto oficial: apagar o doc `db.club_archive {_id:"ardn"}` e reiniciar o backend.
- Frontend: `ClubArchive.jsx` tem os separadores e `ClubArchiveLegacy.jsx` renderiza as secções só de leitura (identidade, cronologia, plantéis, resultados, tradições). O botão "Editar" fica `disabled` enquanto o GET não chega — um clique antes do load gravava o arquivo vazio.

## Recibos (talão A6)
- Rodada Mista: quando a venda (ou o `covered_docs` do pagamento) traz `group_rounds`, o talão imprime "Rodada N" com os itens e a linha "À mesa: …" em vez da linha-resumo.
- `frontend/src/lib/receipt.js` (`printReceipt`) desenha vendas e recibos de pagamento: itens com quantidade/preço unitário, valor entregue, abatido na dívida e troco.
- Recibo de pagamento detalha as vendas abatidas em `covered_docs` (`{tx_number, applied, items[]}`). `POST /api/payments` já devolve `covered_docs` — sem isso o talão emitido logo após a cobrança (modal "Enviar recibo?" da ficha) saía sem itens. `GET /transactions/{n}` e `GET /clients/{id}` calculam-no com `_allocate_payment_coverages` quando não vem no documento.
- **Ordem de imputação** (`_allocate_payment_coverages`): `item_targets` e `sale_ids` mandam sempre; nos restantes o valor abate primeiro ao **consumo mais recente que já existia** no momento do pagamento (nunca a vendas posteriores). Pagamentos com `source: "refund"` (devolução de crédito em numerário) e os de `total_credited: 0` **não** abatem vendas — antes consumiam a imputação e os recibos seguintes saíam sem itens (ex.: recibo 237).
- Pagamentos com `item_targets` mostram as linhas "N× pago · N× OFERTA DA CASA" com o valor da linha.
- **Pagamento de uma linha de Rodada Mista**: `_allocate_payment_coverages()` devolve, para pagamentos com `item_targets`, a venda com `rounds` (`group_rounds`) e `items` — sem isso o recibo saía só com a linha-resumo "Rodada Mista (Partilha 1/1)" e sem os produtos.
- **Relatórios por período**: em `/contas` os presets incluem "Trimestre" (`contas-preset-quarter`) e há "PDF mensal" / "PDF trimestral" (`contas-print-monthly` / `contas-print-quarterly`), todos sobre `GET /api/reports/finance`.
- **Saldo do período vs. dinheiro em tesouraria**: `GET /api/reports/finance` acrescenta `accounts` (`cash`, `bank`, `total`, vindos de `_account_balances()`); o cartão "Saldo" em `/contas` mostra, por baixo do saldo do período, o **Total em caixa + banco** (`contas-accounts-total`) com a decomposição numerário/banco, e o PDF imprime o mesmo total numa quarta caixa.

## Adesão de novos sócios
- Formulário público em `/aderir` (`Adesao.jsx`) → `POST /api/public/membership-application`; o pedido fica pendente para a direção aprovar em `/pedidos` (`ApprovalsPanel` → `/api/membership-applications/{id}/accept|reject`) ou no painel da própria página (`AdesaoApprovals`).
- **Aviso ao staff**: cada nova adesão conta em `GET /api/membership-applications/pending-count`; `HeaderAlerts` mostra a pill teal `N adesões` (`header-alert-memberships`, polling 15 s) que abre `/aderir?filter=pending`.
- `AdesaoApprovals` (só admin/tesoureiro/presidente) lista os pedidos pendentes com aprovar/rejeitar e os 10 últimos sócios aprovados (nº de sócio + data de decisão).
- Manual completo: `frontend/public/manual.html` é o manual de utilização de toda a app (Parte I sócio/app cliente, Parte II staff do bar, Parte III administração, Parte IV transações), com índice e versão imprimível. É acessível pelo link `manual-link` no rodapé da sidebar, pelo ecrã de entrada e portal do sócio e por `/aderir` (`adesao-manual-link`); `/aderir` mostra também um resumo expansível (`adesao-regras`).
- Lagarto Amarelo: `ARDN_SYSTEM_PROMPT` descreve o fluxo de adesão (pendente → aprovação em `/aderir?filter=pending` ou `/pedidos` → nº de sócio + PIN, padrinho +1 ponto, menores tutelados, honorário anual) e onde está o arquivo. `_lagarto_archive_context()` injeta em cada pergunta a história, a cronologia, as épocas com plantel, o palmarés e os documentos de `db.club_archive`/`CLUB_LEGACY`.
- Entradas: pill `header-alert-memberships` no cabeçalho (com o nº de pendentes), aba Adesão de sócios em `/clientes?tab=adesao`, link em `/login` e link em `/socio/login`. O cartão `dashboard-adesao-cta` e o atalho de transferência caixa → banco (`dashboard-transfer-cta`) foram retirados do Dashboard — cada fluxo vive na sua aba.
- **A aba "Adesão de sócios" vive dentro de Clientes e sócios** (`/clientes?tab=adesao`): mostra `AdesaoApprovals` + o mesmo formulário (`src/components/AdesaoForm.jsx`, partilhado com a página pública `/aderir`). O item de menu `nav-adesao` foi removido e a pill do cabeçalho abre `/clientes?tab=adesao`.

## Parceiros locais · upload de talão
- `db.partners` `{name, emoji, active, points_per_5eur}` — CRUD em `/api/partners` (admin). A checkbox "Parceria ativa" tira/coloca o parceiro na app do sócio. O antigo `auto_validate` foi removido (docs antigos podem ainda tê-lo; é ignorado).
- Sócio: `GET /api/socio/partners`, `GET/POST /api/socio/partner-tickets` (fotografia em `photo_data`, data URL base64).
- Regras: máx. **3 talões/dia**, submissão até **48 h** após a compra, `doc_number` repetido gera entrada `partner_ticket_duplicate` no Audit Log e impede o aceite automático.
- Validação: o talão entra **sempre** `pending` e é a direção que valida na página **Parceiros locais** (`/parceiros`) — `GET /api/partner-tickets`, `POST /{id}/validate`, `POST /{id}/reject`.
- Exceção: `_ai_check_partner_ticket()` (Gemini com visão, `PARTNER_TICKET_AI_PROMPT`) lê a fotografia e só aceita o talão sozinho quando identifica **parceiro, data e valor** e os três coincidem com a submissão (e não há duplicado). Corre em background na submissão; o resultado fica em `ai_check` (`confident`, `match`, `error`) e na página há o botão "Ler o talão" → `POST /{id}/ai-check` (só relê, não valida). O modelo gasta tokens a "pensar": com `maxOutputTokens` baixo o JSON sai truncado.
- Anulação: `POST /{id}/invalidate` sobre um talão validado — retira `points_awarded`, devolve a fração de `partner_points_carry` (`points_carry_delta`), apaga a presença (`presence_id`) e deixa `status: "invalidated"`. Só talões `pending` podem ser validados, por isso um talão anulado não volta a creditar pontos.
- Benefício: `floor(valor / 5.01) × points_per_5eur` pontos **só com quotas 🟢** (as frações ficam em `clients.partner_points_carry` até fechar 1 ponto) e presença do dia com `partner_id`/`partner_emoji` — o calendário mostra o selo do parceiro (`partner_days` em `_presence_overview`).
- **Receita indireta**: `GET /api/partner-tickets/summary` soma o valor dos talões registados (`pending` + `validated`; rejeitados/anulados fora) e devolve `total`, `validated_total`, `tickets`, `validated`, `pending` e `by_partner` (por `partner_id`). A página `/parceiros` mostra o cartão `partners-indirect-total` no cabeçalho e o total de cada parceiro em `partner-total-<id>`.
- Notificações: o staff vê o aviso `N talões` em `HeaderAlerts` (pill violeta, `header-alert-tickets`) alimentado por `GET /api/partner-tickets/pending-count` e abre `/parceiros?filter=pending` (a página deriva o filtro do `?filter=`). O sócio recebe no sino do portal uma mensagem `socio_messages` (`from_staff: true`, `partner_ticket_id`) criada em `_notify_partner_ticket()` — no aceite (dentro de `_award_partner_ticket`, cobre validação manual e automática) e na rejeição. A anulação não notifica.

## Organização dos blocos (todas as abas): definida pela direção
- **Quem edita**: só `admin` (a direção). O botão `layout-edit-btn` fica **debaixo do cadeado** no cabeçalho da sidebar (`header-admin-tools`) e liga/desliga o modo organização; o banner do dashboard também tem `dashboard-edit-cards` (o mesmo estado) e continua clicável em modo organização porque o bloco `dash-banner` é declarado com `interactiveWhileEditing: true` (o `BlockBoard` só desativa `pointer-events` nos restantes blocos).
- **Onde vive a ordem**: no servidor, `db.ui_layout {_id: "ardn", placements: {blockId: {page, order}}}` — `GET /api/ui-layout` (qualquer utilizador autenticado) e `PUT /api/ui-layout` (só `admin`, via `UiLayoutIn`). Não há `localStorage`: todos os utilizadores veem a organização definida pela direção. Bloco sem entrada usa a ordem/aba de origem.
- **Componentes**: `src/context/LayoutContext.jsx` (`useLayout`: `placements`, `editing`, `canEdit`, `setPageOrder`, `placeBlock`, `resetPage`) e `src/components/BlockBoard.jsx`.
- **Uso numa página** (blocos declarados no próprio sítio, sem reestruturar a página):
  ```jsx
  <BlockBoard page="/contas" layout="stack">        {/* layout="grid" usa spans de 12 colunas */}
    <Block id="contas.filtros" label="Período">{...}</Block>
    <Block id="contas.kpis" label="Receitas e despesas" span="half">{...}</Block>
  </BlockBoard>
  ```
  `Block` só descreve o bloco (devolve `null`); quem desenha é o `BlockBoard`, que aplica a ordem guardada. Um `<Block>` cujo conteúdo seja `null`/`false` (ex.: avisos sem cliente) desenha vazio — nunca tente desenhar `def.Component` nesse caso.
- **Mover entre abas**: o `select` de cada bloco (`<prefixo>-move-to-<id>`) lista as abas do menu a que o utilizador tem acesso (`layoutPagesFor` em `src/lib/navigation.js`, que também guarda `navGroups`/`STAFF_ROLES`). Só os **blocos autónomos** (`src/components/blocks/portableBlocks.js`, alimentado por `DASHBOARD_BLOCKS`) conseguem renderizar fora da página de origem, porque sabem buscar os próprios dados (`useDashboardData`, uma chamada partilhada a `/dashboard` + `/products/top`). Blocos que dependem do estado da página (listas, formulários, carrinho do POS) podem ser reordenados na sua aba, mas não devem ser enviados para outra.
- **Abas já convertidas**: Dashboard (todos os 16 blocos, todos autónomos), Dívidas, Clientes e sócios, Contas, Caixa e Banco, Stock, Equipa, Parceiros. `Vender`, `MBWay e Pedidos`, `Transações`, `Documentação` e `Arquivo` ainda não têm `BlockBoard`.
- **Testids**: `board-<page>`, `block-slot-<id>` (no Dashboard `kpi-slot-<id>`), `block-move-prev|next-<id>`, `board-edit-hint`, `board-reset-page`.

## Simulação de consumos (ferramenta de teste)
- Botão `simulation-btn` em `/clientes`, ao lado de "Lançar cotas" (admin/tesoureiro/presidente), abre `SimulationModal` (`src/components/SimulationModal.jsx`): nº de clientes + valor total → `POST /api/simulations/consumption` distribui o valor por vendas aleatórias (`_sim_split_amount` + `_sim_build_items`) e devolve `today_before`/`today_after`/`delta`.
- As vendas criadas ficam com `simulation: true` e `source: "simulation"` (mostradas como **Simulação (teste)** em Transações), somam ao `balance` do cliente e **não** mexem no stock, pontos ou presenças. Atribuem `tx_number` real (deixam buraco na numeração quando removidas).
- `GET /api/simulations/consumption` dá o resumo (nº/total/clientes) e `DELETE /api/simulations/consumption` remove **todas** as vendas de simulação e devolve os saldos (`$inc balance` negativo). Ações registadas no Audit Log (`simulation_create` / `simulation_clear`).
- `POST /api/simulations/consumption/commit` (botão **Tornar efetiva**, `simulation-commit`) converte as simulações em consumos reais: abate o stock dos itens, atribui pontos (`_compute_points_with_rollover` + `_log_points`), soma a `total_spent` e marca presença; o `balance` já tinha sido somado. As vendas deixam `simulation`, ficam `simulation_committed: true` e `source: "simulation_committed"` (Transações: "Simulação efetivada"). Audit `simulation_commit`; sem simulações devolve 400.

## Dashboard · cabeçalho e organização
- O botão **Editar cartões** (`dashboard-edit-cards`) saiu do cartão da saudação; a organização dos blocos faz-se só pelo botão `layout-edit-btn`, no cabeçalho da sidebar debaixo do cadeado.
- O banner mostra a hora em destaque (`dashboard-clock`) e a data por extenso (`dashboard-date`), além da saudação.

## Dívidas em aberto (`/dividas`)
- Cada linha tem **Pagamento** (`debtor-quick-pay-<id>`) que abre o `PaymentModal` sem sair da página (carrega `GET /api/clients/{id}`, usa `debts` para saber as vendas em aberto).
- Ordenação em `dividas-sort`: dívida maior/menor, data mais recente/antiga e nome.

## Historial e Palmarés editável
- `PUT /api/club-archive` aceita agora `identity`, `institutional`, `heritage`, `timeline`, `squads`, `results` e `traditions` (além de `history`, `palmares`, `documents`). Os dados gravados em `db.club_archive` sobrepõem-se ao arquivo estático (`CLUB_LEGACY`) e voltam dentro de `legacy` no GET.
- No frontend, com `canEdit`, cada aba histórica tem editor próprio (`src/components/ClubArchiveSections.jsx`) com remover/acrescentar em todos os itens.

## Rifas & Sorteios
- Aba **Rifas & Sorteios** em `/vender?tab=rifas` (`Rifas.jsx` em modo `embedded`; `/rifas` redireciona) + cartão no POS (`RafflePosCard`) + `SocioRaffles` no portal do sócio.
- `db.raffles`: `{name, prize, prize_image, total_numbers, price, points_price, draw_mode, status, active, numbers[], winner, video_data}`.
- **Pausar/reativar a venda**: `active` (true por omissão) — botão `raffle-toggle-<id>` em `/rifas` (admin/tesoureiro/presidente) chama `PUT /api/raffles/{id}` com `{active}`. Pausada: badge "Pausada", sem "Vender números", `POST /raffles/{id}/sell` e `POST /socio/raffles/{id}/buy` respondem 400, e a rifa desaparece do POS (`RafflePosCard`) e de `GET /socio/raffles`; "Reativar" volta a ligá-la. `numbers` guarda `{number, client_id, client_name, member_number, temp_name, payment, sale_id, sold_at}`.
- **Editar a rifa**: lápis `raffle-edit-<id>` (admin/tesoureiro/presidente) abre o mesmo modal do "Nova rifa" já preenchido (`raffle-edit-save`) → `PUT /api/raffles/{id}`. Aceita `name`, `prize`, `prize_image`, `price`, `points_price`, `total_numbers`, `draw_mode`, `note` e `active` — serve para corrigir dados ou lançar uma promoção (mudar preço/pontos). O nº de números não pode ficar abaixo dos já vendidos (400 "Já foram vendidos N números — a grelha não pode ficar com menos") nem fora de 2..500; números já vendidos mantêm o preço com que foram vendidos.
- **Eliminar definitivamente**: `DELETE /api/raffles/{id}` (só admin, botão `raffle-delete-<id>`) apaga a rifa mesmo com números vendidos ou já sorteada — a confirmação avisa que as vendas ficam nas Transações. O Audit Log guarda `raffle_delete` com nº de números vendidos e valor.
- **Audit Log**: `raffle_create`, `raffle_update`, `raffle_active` (pausar/reativar), `raffle_sale`, `raffle_draw`, `raffle_video`, `raffle_delete`. A venda em conta cria venda com `tx_number` e a entrada `raffle_sale` leva esse mesmo `tx_number`; compras pagas em pontos ficam no histórico de pontos + `raffle_sale` (sem venda em dinheiro, logo sem nº de transação).
- Endpoints staff: `GET/POST /api/raffles`, `PUT/DELETE /api/raffles/{id}`, `POST /raffles/{id}/sell` (qualquer staff; `payment` `account`|`points`), `POST /raffles/{id}/draw`, `POST /raffles/{id}/video` e `GET /raffles/{id}/video` (staff ou sócio autenticado).
- Sócio: `GET /api/socio/raffles` (abertas + 20 últimas sorteadas, nomes reduzidos) e `POST /api/socio/raffles/{id}/buy` (`account`|`points`). Os números são reservados com `update_one` condicional (`numbers.number $ne n`), pelo que não há duplicações; falha → 409.
- Compra na conta cria uma venda `source: "raffle"` (aparece em Transações e na dívida); compra com pontos desconta `points` e regista em `points_history` (`source: "raffle"`).
- Sorteio: só entre números vendidos; grava `winner`, audit `raffle_draw`, envia notificação a todos os sócios (`socio_messages`) e publica no mural (`community_messages`) como "Lagarto Amarelo 🦎". `draw_mode: "auto"` sorteia quando o último número é vendido.
- Vídeo: o ecrã `RaffleDraw` anima uma tômbola em `<canvas>`, grava com `MediaRecorder` (webm) e envia em base64 para `video_data` (máx. 10 MB); os sócios veem em `GET /raffles/{id}/video`.

## Lagarto Faz a Ponte
- **O Lagarto responde a tudo o que está no manual**: `backend/lagarto_manual.py` (`LAGARTO_MANUAL_CONTEXT`) injeta o manual da app (sócio, staff, administração e transações) no system prompt de `_lagarto_answer`, para staff e sócio. Ao alterar um fluxo, atualizar `frontend/public/manual.html` **e** `lagarto_manual.py`.
- `POST /api/ai-assistant` (staff) e `POST /api/socio/ai-assistant` recebem contexto real e o modelo pode devolver `{reply, action}` em JSON.
- **Contexto do staff (`_lagarto_staff_context(user)`)**: produtos/stock, **preço de custo e margem (€ e %) de cada produto** (custo em falta = 88% do preço, como na app — só direção/tesouraria), vendas de hoje/7/30 dias + últimas vendas do dia, **saldos de caixa e banco** (`_account_balances`), estado do bar e abertura de caixa, pendentes do balcão (MBWay, pedidos, adesões, talões), **pagamentos MBWay por sócio** (contagem e total por sócio, exclui `pay_at_counter` — quem paga mais vezes), alertas de caixa por ver, mesas de Rodada Mista abertas (`_split_remaining`), fichas temporárias, rifas à venda, dívidas, maiores consumos, **ranking de produtos e bebidas mais vendidos** (`_lagarto_sales_ranking_lines` — unidades e receita do histórico de vendas, top 5 de bebidas), **quem tem mais e menos presenças** (`_lagarto_presence_ranking_lines` — dias distintos em `db.presences`), **quem faz mais pedidos pela app do sócio** (`_lagarto_app_request_lines` — pedidos de `db.consumption_requests` por sócio com estado/valor e mensagens enviadas por `db.socio_messages` com `from_staff != true`), **Audit Log, transações, pagamentos e devoluções recentes** (`_lagarto_activity_lines`), **lista dos parceiros locais configurados** (`_lagarto_partner_lines`: ativos e inativos, com os pontos por cada 5 €), **saldo de caixa e banco no fim de cada um dos últimos 6 meses** (`_monthly_balances` → `_lagarto_monthly_balance_lines`: mesmas regras de `_account_balances()` acumuladas por mês, agrupamento no fuso de Lisboa, mês corrente marcado «em curso»; para `funcionario` só a caixa), **saldo de caixa e banco no fim de cada um dos últimos 90 dias** (`_daily_balances` → `_lagarto_daily_balance_lines`; ambos os blocos partilham `_balance_deltas(period_of)`, o acumulador que aplica as regras de `_account_balances()`), **donativos e gratificações acima de 10 €** (`_lagarto_donation_lines`: depósitos `kind: "deposit_in"` com `category: "donativos"` + `payments.tip > 10`, com nome/motivo e valor), **total de sócios e menores** (`_lagarto_member_demographics_lines`: `is_member` não arquivados, menores por `is_minor`/`family_head_client_id`/idade do `birthday`, honorários; o sexo não é guardado na ficha), fornecedores e stock baixo. `_lagarto_answer` repete o pedido ao Gemini até 3× (espera 1,5 s/3 s) porque o modelo devolve 503/429 quando está sobrecarregado — sem isso o widget mostrava «Algo correu mal». É recalculado a cada pergunta, por isso o Lagarto responde com valores exatos — o prompt proíbe-o de dizer que «não tem acesso» a caixa/banco/vendas/stock. O banco (`bank_balance`, `mbway_balance`, depósitos) só entra para `admin`/`tesoureiro`/`presidente`; `funcionario` recebe só a caixa. O sócio (`_lagarto_socio_context`) continua a ver apenas produtos e a própria conta.
- Ações staff (`db.lagarto_actions`): `order` (cliente + produtos), `writeoff` (produto/quantidade/motivo), `price` (mudar o preço de um produto **existente**; só `admin`/`tesoureiro`/`presidente` — o `funcionario` recebe 403) e `product` (produto novo). Pedir "muda o preço da X para 2,50" é sempre `price`: o Lagarto propõe `preço antigo → preço novo` e **nunca** cria um artigo duplicado; a ação `product` é recusada (400) quando já existe um produto com o mesmo nome, com a indicação de pedir a alteração de preço. Confirmar `price` faz `PUT` do preço e regista `lagarto_price_change` no Audit Log. Ficam `pending` e só executam em `POST /api/lagarto/actions/{id}/confirm` (ou `reject`). Um pedido confirmado cria `consumption_requests` com `source: "lagarto"`, `requested_by_name` e nota "via Lagarto, a pedido de …", entrando na fila de `/pedidos`.
- Ações do sócio: pedidos de consumo são criados diretamente em `consumption_requests` (`source: "lagarto"`), pendentes de aprovação do staff.
- Quando a mensagem refere "sócio 88"/"nº 88", a resposta inclui `client_link` com a ficha para abrir e registar pagamento.

## Rodada Mista · toggle e modo fácil
- O interruptor `rodada-app-toggle-vender` está no cartão **Mesa de grupo · Rodada Mista** em `/vender` (só admin), além do de `/clientes`; ambos usam `PUT /api/club/rodada-mista-settings`.
- O modal `RodadaMista` abre em **Modo fácil** (`rodada-easy`): escolher quem paga + forma de pagamento → "Uma pessoa paga tudo" liquida todas as rodadas em aberto; "Dividir por todos" faz a divisão em partes iguais. "Escolher consumos um a um" abre o modo completo (`rodada-mode-toggle`).
