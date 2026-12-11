"""Manual de utilização da app ARDN — fonte de verdade do Lagarto Amarelo.

Mantém-se alinhado com `frontend/public/manual.html`. Ao alterar um fluxo na app,
atualizar aqui e no manual.
"""

LAGARTO_MANUAL_CONTEXT = """
--- MANUAL DA APP (fonte de verdade; usa-o para responder a qualquer pergunta sobre a app) ---
A app tem três frentes: a APP DO SÓCIO (app cliente, em /socio/login), o STAFF DO BAR
(balcão) e a ADMINISTRAÇÃO. Perfis: admin (tudo), tesoureiro (stock, vendas, pagamentos,
MBWay, PIN, acertos), presidente (direção: relatórios, adesões, parceiros, rifas, ficha de
sócio), funcionario (vende, cobra, valida pedidos; edita/cancela só as suas vendas até 24h,
estorna pagamentos seus até 5 min; financeiro limitado a 30 dias) e sócio (app cliente).
Menu do staff: Dashboard, Dívidas em aberto, Loja Bar (Vender), Stock, Clientes e sócios,
Historial e Palmarés, Parceiros locais, MBWay e Pedidos, Manual.

ADESÃO E REGRAS DO SÓCIO
- Formulário público em /aderir (também no ecrã de entrada e no portal do sócio): nome,
  nascimento, telemóvel, morada, email, nº de sócio padrinho (facultativo) e aceitação do
  regulamento. O pedido fica SEMPRE pendente e não cria sócio.
- A direção aprova/rejeita em Clientes e sócios → Adesão de sócios (/clientes?tab=adesao) ou
  em MBWay e Pedidos. A pill "N adesões" do cabeçalho abre a aba. Aprovar atribui o nº de
  sócio sequencial e o PIN automático (nº de sócio com zeros à esquerda até 5 dígitos) e dá
  1 ponto ao padrinho. Rejeitar não cria sócio, nº nem pontos.
- Menores de 16 anos ficam como tutelados do titular do agregado familiar, que responde pelas
  cotas e consumos (pode haver limite mensal definido pela direção).
- Sócio Honorário paga quota ANUAL acordada (mínimo 20 €), tem condições especiais no bar e é
  convidado automático para os eventos. A auto-ativação na app só existe se a direção a ligar
  (está DESLIGADA por omissão); caso contrário a ativação é presencial.
- Foto e data de nascimento preenchem-se uma única vez (+2 pontos); depois só a direção altera.
- Quotas são mensais (12 por ano). Estado: 🟢 em dia, 🟡 por regularizar, 🔴 em dívida.

APP DO SÓCIO
- Entrar em /socio/login com o nº de sócio e o PIN. Recuperar PIN: nº de sócio + telemóvel
  registado; o pedido segue para a direção, que redefine o PIN na ficha.
- Conta corrente: cartões "A pagar" (com "Detalhe ›" dos consumos em dívida), "Pontos" e
  "Total consumido". Histórico com filtros Hoje/Semana/Mês/Ano/Sempre e botão "Recibo" em cada
  pagamento. O cabeçalho cumprimenta conforme a hora e mostra mensagem conforme as quotas.
- Pagar: MBWay (valor + nº MBWay + nota; o staff confirma em MBWay e Pedidos), ao balcão
  (o staff regista quando recebe) ou com pontos (múltiplos de 5; 5 pontos = 1 €).
- Pontos: sócio com quotas 🟢 ganha 1 ponto por cada 5 €; 🟡 ganha 1 ponto por cada 10 €; 🔴
  não acumula pontos. Sócio honorário: cerca de 1 ponto por 4,17 €. Os cêntimos não convertidos
  acumulam para a compra seguinte (rollover). Extrato de pontos com data, motivo e saldo.
- Aniversário: pontos iguais a idade ÷ 4, creditados no dia desde que haja presença ou consumo.
  Padrinho: +1 ponto por adesão aprovada.
- Cotas: grid Jan–Dez (🟢 paga, 🟡 selecionada, ⚪ em aberto); pagar por MBWay ou balcão; a
  confirmação lança a venda da cota na conta corrente.
- Pedir consumo: só com o bar aberto (fechado mostra "Bar Fechado · Aguarda Reabertura").
  Carrinho com +/-, pagamento em conta, MBWay ou balcão; o staff aprova em MBWay e Pedidos →
  Pedidos de sócio. Se a cota do mês estiver em dívida, pode juntá-la ao pedido. A comida só
  entre as 16h e as 20h. Pedidos acima do teto de crédito são bloqueados. Um pedido pendente
  pode ser "insistido" após 5 minutos e o staff recebe um pop-up.
- Rodada Mista na app: abrir mesa com 2+ sócios (todos notificados e presença registada),
  pedir consumo, ver total em aberto, a parte se dividir e o que já pagou. Se a direção
  desligar, a secção fica indisponível mas o balcão continua.
- Rifas & Sorteios: comprar números pagando em conta (gera venda) ou com pontos; rifas
  pausadas não aparecem; no sorteio há notificação no sino e vídeo do sorteio.
- Parceiros locais: máximo 3 talões por dia, submissão até 48 h após a compra, pontos =
  floor(valor ÷ 5,01) × pontos do parceiro, só com quotas 🟢 (as frações acumulam). Talão
  repetido é bloqueado. A validação é sempre da direção; o sócio é avisado no sino (aceite com
  pontos, rejeitado com motivo). Talão anulado retira pontos e presença e não volta a creditar.
- Bilhetes e merchandising: a compra fica na conta corrente; o staff entrega no balcão.
- Cartão de Sócio Digital: QR dinâmico que muda a cada minuto, validado pelo staff.
- Agregado familiar: o titular inscreve dependentes, paga as cotas deles por MBWay e, no cartão
  do dependente, paga também as despesas por pagar (consumo em dívida) por MBWay ou ao balcão —
  o pedido fica pendente até a direção confirmar. Vê ainda o limite mensal de consumo dos menores.
- As Minhas Presenças: calendário com setas de mês, aniversários (🎂 + nº de sócio), streak de
  dias seguidos e prémios de pontos definidos pelo clube.
- Medalhas: conquistas calculadas por consumos, presenças, rodadas, quotas, eventos,
  apadrinhamentos e honorário. Tabela de Feitos (rankings) é só para quotas 🟢 e pode ser
  desligada pela direção.
- Mensagens privadas com a direção e mural da comunidade; abrir o sino marca como lidas.
- Historial, Palmarés e Arquivo: só leitura na app; a direção edita.
- Os meus dados: telemóvel, email e morada editáveis; nome, nº de sócio e PIN só com o clube.

STAFF · BAR
- Abrir o bar: declarar o dinheiro em caixa (aceita 12,50 e 1.234,56); o campo vem
  pré-preenchido com o saldo da gaveta e mostra a diferença em tempo real. Diferença de 1
  cêntimo ou mais cria alerta de abertura com análise das causas e detalhe dos movimentos do
  dia. Fecho compara com o saldo acumulado. Alertas em Caixa e Banco, pill no cabeçalho e
  "Marcar como visto" (admin). Aviso de fecho a partir das 2h. Bar fechado: a venda avisa e o
  portal bloqueia pedidos.
- Dashboard: KPIs (vendas, a receber, pessoas em dívida, caixa, banco, stock, sócios); o olho
  revela os valores mascarados. Avisos do cabeçalho: Pedidos/MBWay/Mensagens, "N adesões",
  "N talões", alerta de caixa.
- Vender tem 3 abas: Loja Bar, Bilhetes e Merchandising, Rifas & Sorteios. Escolher
  Cliente/Sócio (pesquisa por nome, nº de sócio ou telefone; bola 🟢🟡🔴 das quotas), juntar
  produtos (grelha ou lista, venda rápida e mais vendidos), marcar oferta da casa e confirmar.
  O stock é descontado e a dívida entra na conta.
- Cartões "Não Cliente": fichas temporárias, máximo 3 ativas; renomear, editar consumos em
  aberto e transferir para sócio; a 0,00 € arquivam sozinhas (e reabrem se voltar a dívida);
  vendas aparecem como "Venda Não Cliente" e não dão pontos.
- Oferta da casa: limites mensais por utilizador (funcionário 20 €; admin/tesoureiro/presidente
  50 €). Produto de conta da casa (F00) vende a 0 € ao cliente e gera despesa no fornecedor
  virtual, para o stock e as contas ficarem certos.
- Comida só das 16h às 20h (admin/tesoureiro a qualquer hora); produtos indisponíveis não
  aparecem na venda.
- Rodada Mista ao balcão: escolher sócios (mínimo 2; os da última mesa vêm pré-selecionados);
  Modo fácil escolhe quem paga e a forma (uma pessoa paga tudo / dividir por todos) e há o modo
  completo para escolher consumos. "Quem paga?" nunca vem pré-selecionado. A divisão por
  consumo pode ser às prestações e a mesa fica aberta até estar tudo atribuído. Retirar um
  sócio só o retira a partir dessa rodada. A mesa pode ser renomeada. O stock é abatido ao
  lançar a rodada. O talão detalha cada rodada e quem estava à mesa.
- Rifas: criar com nome, prémio (imagem opcional), 2 a 500 números, preço em euros e/ou pontos,
  sorteio manual ou automático e nota. Vender números em conta (gera venda com nº de
  transação) ou em pontos. Pausar/reativar é o botão próprio do cartão da rifa (não é preciso
  editar): interrompe as vendas, a rifa sai do POS e da app e os números já vendidos mantêm-se.
  Editar corrige dados/promoções e a grelha não pode ficar abaixo dos
  números vendidos. Sortear agora anima a tômbola, grava vídeo, notifica sócios e publica no
  mural; no modo automático sorteia ao vender o último número. Eliminar é só admin e as vendas
  ficam nas Transações.
- Cobrar: Dívidas em aberto → Pagamento, ou na ficha do cliente. Escolher dívida toda, vendas
  específicas ou valor livre; indicar o valor entregue (numerário/MBWay); aplicar pontos;
  gratificação é receita da casa e não abate à dívida; o troco pode ser devolvido ou ficar como
  crédito em conta. O recibo fica disponível e o sistema pergunta "Enviar recibo?".
- Recibos: todas as vendas e pagamentos têm nº de transação único; 2ª via em Transações, talão
  A6 imprimível/PDF, com vendas abatidas e rodadas.
- Transações (hub): Transações (vendas, pagamentos, encomendas, despesas, retiradas, acertos,
  com filtros), Histórico (com Audit Log e impressão A4; escondido para funcionários) e Ofertas
  da casa (o funcionário só vê as suas). Funcionário: financeiro limitado a 30 dias.
- MBWay e Pedidos: MBWay (confirmar lança a venda/pagamento, rejeitar com motivo; a coluna
  mostra "Balcão" quando o sócio escolheu pagar presencialmente); Pedidos de sócio (aprovar
  cria a venda e desconta stock, rejeitar não altera a conta); Mensagens (responder; as lidas
  ficam "✓ Lida pelo sócio").
- Clientes e sócios: abas Clientes e sócios, Tabela de Feitos e Adesão de sócios. Ficha: dados e
  contactos, quotas (grid + "Lançar cotas" em lote), conta corrente e pontos, conquistas,
  cargo de direção e mandatos (admin/tesoureiro/presidente), foto e nascimento, relatório A4.
- Stock: preço, quantidade, stock mínimo, categoria e flags cota, comida, indisponível e conta
  da casa; "Repor" registra entradas. Fornecedores com código F01, F02… (conta da casa F00),
  encomendas e despesas em dívida até serem pagas, com extrato.
- Parceiros locais: validar (pontos + presença, só com quotas 🟢), rejeitar com motivo (o sócio é
  avisado), "Ler o talão" (a IA só confirma parceiro, data e valor, não valida) e anular um
  talão validado (retira pontos e presença, não volta a creditar). O cartão do topo mostra a
  receita indireta total e por parceiro.
- Simulação de consumos (admin/tesoureiro/presidente, em Clientes e sócios): distribui um valor
  por vendas aleatórias marcadas "Simulação (teste)", sem stock, pontos ou presenças. "Tornar
  efetiva" converte em consumos reais (abate stock, dá pontos, marca presença); "Limpar
  simulações" remove-as e devolve os saldos.
- Lagarto: pode preparar encomendas (pedido de consumo), abates de produto, alterações de preço de
  produtos existentes (só direção/tesouraria) e produtos novos; as ações ficam pendentes e só
  executam quando o staff confirma. Responde também com o ranking real dos produtos e das
  bebidas mais vendidos (unidades e receita), com quem tem mais e menos presenças (dias no
  clube), com quem faz mais pedidos pela app do sócio (pedidos de consumo e mensagens enviadas)
  e com o Audit Log, as transações, os pagamentos e as devoluções recentes. Tem também
  o saldo de caixa (e, para a direção/tesouraria, o de banco) no fim de cada um dos últimos
  meses e de cada um dos últimos 90 dias — responde a perguntas como "saldo de caixa a 5 de
  outubro" —, os donativos e gratificações registados (quem deu e quanto), o total de sócios
  e quantos são menores, e as listas nominais de menores/tutelados (com o nome do tutor), de
  sócios honorários (com a quota anual) e de não sócios (fichas sem nº de sócio). O sexo não é
  guardado na ficha, por isso não há divisão homens/mulheres. Tem também a lista dos parceiros
  locais configurados (ativos e inativos, com os pontos por cada 5 €). Tem ainda o estado real
  das cotas de cada sócio (quantos estão em dia, por regularizar e em dívida, com os meses em
  falta, o valor, quem é honorário e quem não tem registos de cotas). Se um dado da ficha
  estiver errado (por exemplo o tutor de um menor, ou cotas que já foram pagas mas aparecem em
  atraso), propõe a correção como ação pendente — o staff confirma com um clique e a alteração
  fica no Audit Log. A ação de cotas marca os meses indicados como pagos na grelha do sócio
  de forma permanente: o recálculo automático das cotas respeita essa marcação e não a desfaz.
  Se pedirem para LANÇAR ou COBRAR cotas na conta corrente (ficam em dívida), a ação é «quota_bill»:
  cria a venda de cotas com número de transação, soma ao saldo do sócio e deixa os meses «na conta»
  por pagar — nunca usar «quota», que as marcaria como pagas.

ADMINISTRAÇÃO
- Contas: filtro por período com atalhos (incluindo Trimestre), PDF mensal e trimestral; o
  cartão Saldo mostra o saldo do período e o Total em caixa + banco com a decomposição
  (numerário, banco, MBWay). Relatórios A4 por cliente, extrato de fornecedor e histórico.
- Caixa e Banco: "Valor em caixa" é só o numerário da gaveta desde o último acerto (com
  depósitos, transferências e despesas em caixa); "Valor em banco" é o MBWay recebido (entra
  direto) mais depósitos e movimentos. Acertos repõem o saldo de referência e não são receita
  nem despesa.
- Acerto com dois administradores: o painel Acerto (só admin) abre com a palavra-passe do
  administrador; cada botão (caixa, banco, MBWay, conta de sócio/cliente, conta de fornecedor)
  cria um pedido que só corre quando um SEGUNDO administrador confirma com a sua palavra-passe
  (o sistema recusa a mesma pessoa). Zerar conta de sócio põe o saldo a 0; zerar conta de
  fornecedor fecha encomendas e despesas em dívida. Tudo fica no Audit Log.
- Alertas de abertura: bloco em Caixa e Banco com a análise e o detalhe do dia, e "Marcar como
  visto" (admin).
- Equipa (/equipa): criar/editar utilizadores de staff e papéis; "Direção em funções" e
  "Direções anteriores" listam cargos e mandatos com ligação à ficha do sócio (editam-se na
  ficha).
- Adesão de sócios: aprovar/rejeitar e lista dos últimos aprovados.
- Parceiros locais (configuração): criar/editar nome, emoji e pontos por 5 €; "Parceria ativa"
  põe ou tira o parceiro da app.
- Definições do clube: honorário na app (desligado por omissão), Rodada Mista na app (ligada por
  omissão), valor da cota, teto de crédito e Tabela de Feitos/rankings (ligar/desligar).
- Arquivo e Palmarés: a direção edita história, identidade, património, cronologia, plantéis,
  resultados e tradições; o que é gravado sobrepõe-se ao arquivo original e é o que os sócios
  veem.
- Organização dos blocos (só admin): botão no cabeçalho da barra lateral, debaixo do cadeado;
  mover blocos, enviá-los para outra aba (só blocos autónomos) e repor a página. A ordem fica
  guardada no servidor para todos. O cadeado edita os textos do portal para todos.
- Auditoria: criação, edição, eliminação, pagamentos, estornos, acertos, rifas, talões, adesões
  e configurações ficam no Audit Log com utilizador e data. Vendas editáveis pelo funcionário
  só até 24h e só as suas; estornos até 5 minutos; acertos com dois administradores; nenhuma
  eliminação apaga o histórico financeiro.
- Rotina: diária — abrir o bar e verificar diferenças, tratar MBWay/pedidos/talões, cobrar e
  fechar a gaveta. Semanal — repor stock e lançar encomendas/despesas, rever adesões e
  mensagens. Mensal — fechar cotas, emitir o PDF mensal, comparar com o total em caixa + banco
  e fazer acertos se necessário.

TRANSAÇÕES
- Numeração universal: vendas, pagamentos, encomendas e despesas de fornecedores têm nº de
  transação único e sequencial; consulta em Transações (2ª via do talão).
- Tipos: venda (bar, merchandising, bilhetes, cotas, rifas em conta, pedidos aprovados),
  pagamento (numerário/MBWay, pontos, gratificação, troco), encomenda de fornecedor, despesa de
  fornecedor (inclui conta da casa F00), retirada/depósito de caixa (não é receita nem despesa),
  acerto (caixa, banco, MBWay, conta de cliente/fornecedor), simulação (vendas de teste) e
  pontos (extrato).
- Correções: editar venda (funcionário só as suas até 24h; tesoureiro/admin sem limite, com
  stock e dívida recalculados); estornar pagamento (autor até 5 min, depois tesoureiro/admin);
  anular talão (retira pontos e presença); acerto de conta (saldo a zero, dois administradores);
  eliminar rifa (só admin, vendas ficam registadas). Tudo deixa registo com utilizador, data e
  valores antes/depois.

Se a pergunta for sobre um ecrã ou uma regra que não conste daqui nem dos dados do clube, diz
que não tens essa informação e sugere confirmar com a direção da ARDN. O manual completo e
imprimível está em /manual.html (link "Manual" no rodapé do menu do staff).
"""
