# AGENTS.md

## O que é este repositório

A app servida na porta 3000 é o **Call Center Copilot** (`callcenter/`): um assistente de
atendimento que ouve o microfone do agente e o áudio do auscultador/separador, transcreve a
chamada, sugere respostas em direto e escreve o resumo da chamada.

`backend/` e `frontend/` são a app anterior (gestão de bar, ARD Nespereira). Ficam intactos e
não são servidos pelo `docker-compose.base44.yml`. É uma app separada, publicada no Netlify
(site `ard-bar`) e no Vercel — o `netlify.toml` da raiz é dela (base `frontend`, publish `dist`).

O `frontend/` veio de Create React App e o `package.json` chegou incompleto no import; as
dependências foram repostas e o build passa a ser feito com o `frontend/vite.config.js`, que
resolve o alias `@` e trata JSX dentro de ficheiros `.js` (padrão do CRA). Verificar com:

```bash
docker run --rm -v "$PWD/frontend:/app" -w /app node:20 \
  sh -ec 'npm install --no-audit --no-fund && npm run build && ls dist/assets'
```

## Como correr

```bash
docker compose -f docker-compose.base44.yml up -d --build
```

- `web` — Vite em modo dev (porta 3000, bind-mount de `callcenter/frontend`, live reload)
- `api` — FastAPI + uvicorn `--reload` (porta 8000, bind-mount de `callcenter/backend`)
- `mongo` — MongoDB 7, base de dados `callcenter`

O frontend faz proxy de `/api` para o serviço `api` (ver `callcenter/frontend/vite.config.js`),
por isso não há CORS nem URL absoluta no browser.

## Variáveis de ambiente e segredos

| Nome | Onde | Notas |
|------|------|-------|
| `GEMINI_API_KEY` | segredo do dashboard → `/run/base44/app.env` | Sem ela a app arranca, mas a transcrição, as sugestões e o resumo devolvem erro 503 e o cabeçalho mostra um aviso. |
| `GEMINI_MODEL` | compose | Modelo de texto (sugestões + resumo). |
| `GEMINI_TRANSCRIBE_MODEL` | compose | Modelo de transcrição de áudio. |
| `GEMINI_FALLBACK_MODELS` | compose | Lista usada quando o modelo principal devolve 503/429. |
| `TRANSCRIBE_ENGINE` | compose | `local` (omissão, definido no compose) = sempre o modelo local; `auto` = Gemini e, se ele falhar, modelo local; `gemini` = nunca usa o local. |
| `WHISPER_MODEL` | compose/Dockerfile | Tamanho do modelo local: `tiny`, `base`, `small` (omissão), `medium`. Fica descarregado na imagem. |
| `WHISPER_THREADS` | compose | Threads de CPU para o modelo local. |
| `MONGO_URL`, `DB_NAME` | compose | Infra local, gerada aqui — não são segredos. |

Notas sobre a API Gemini (aprendidas em execução):

- `gemini-2.5-flash` devolve 404 para chaves novas ("no longer available to new users").
- `maxOutputTokens` alto torna estes modelos muito lentos: 2048 tokens → ~25 s;
  1024 tokens → ~1 s. Por isso o código pede 1024.
- `gemini-3.5-flash-lite` e `gemini-3.5-transcribe` **rejeitam** `thinkingConfig`
  (400 INVALID_ARGUMENT) — o código só envia esse campo aos modelos que o aceitam
  (`NO_THINKING_MODELS`).

## Áudio → texto

O browser grava excertos de ~7 s (MediaRecorder, webm/opus) por canal e envia cada excerto
para `POST /api/transcribe`. O backend converte com `ffmpeg` (instalado na imagem
`callcenter/backend/Dockerfile`) para WAV 16 kHz mono antes de o entregar ao motor de
transcrição — o Gemini não aceita webm e o modelo local recebe as amostras. Os excertos são
gravados em segmentos independentes (stop/start) para cada ficheiro ter cabeçalho próprio.

Canais: `agente` = `getUserMedia`; `cliente` = `getDisplayMedia` (é preciso escolher um
separador e ligar «partilhar áudio do separador»).

O medidor de cada canal é também o detector de voz que arranca a chamada, por isso é
amostrado por um relógio de parede e pelo fio do áudio (`ScriptProcessor`), nunca por
`requestAnimationFrame` — o Chrome pára o `requestAnimationFrame` nos separadores
escondidos e a deteção deixava de funcionar com a app em segundo plano (o agente trabalha na
Talkdesk/Nexus). A deteção lê o nível por um relógio de 100 ms (`levelRef` do `useCallAudio`),
não pelos renders, tolera pausas curtas na fala e, ao confirmar som, abre o microfone logo —
antes do bip e da criação da chamada — para as primeiras palavras não se perderem. Se a partilha do separador terminar sozinha, o auscultador volta a ser
pedido no clique seguinte, sem ser preciso procurar o botão (`useCallAudio`).

O navegador não deixa manter a captura à força — o Chrome fecha-a quando o agente carrega em
«Parar partilha» ou fecha o separador. Por isso a app guarda em `localStorage` (`cc_auscultador`)
que o auscultador deve estar ligado: depois de uma queda ou de uma recarga da página fica um
pedido em fila e o primeiro clique (ou tecla) em qualquer sítio volta a pedir a partilha. Se o
seletor for cancelado ou a partilha falhar, o pedido volta a ficar em fila para o clique
seguinte; o fim da pista de vídeo também conta como queda. A captura pede `surfaceSwitching`
(trocar de separador sem a terminar), exclui o separador da própria app e usa um
`CaptureController` com `no-focus-change`. Partilhar o **ecrã inteiro** ou a
janela é mais estável do que um separador: sobrevive à troca de separadores.

Um **separador** partilhado só dá o áudio desse separador — com o separador do Nexus partilhado a
app não ouve a chamada da Talkdesk (o medidor fica a zero e a chamada nunca arranca sozinha). Para
ouvir a chamada e ler o Nexus ao mesmo tempo, partilhar o **ecrã inteiro** (ou a janela da
Talkdesk) com «Partilhar áudio do sistema» ligado. A app lê `displaySurface` da pista de vídeo e,
enquanto não ouvir som, mostra um aviso quando o que está partilhado é um separador.

### Transcrição local (motor por omissão)

A transcrição é feita na própria API com `faster-whisper`
(`callcenter/backend/transcriber.py`), sem nuvem e sem gastar quota do Gemini. Medido neste
ambiente (4 CPU, `small` int8): 1,5 s a carregar o modelo e ~2,3 s por excerto de ~9 s de fala,
com boa qualidade em português de Portugal.

- O modelo (`WHISPER_MODEL`, por omissão `small`, int8 na CPU) vem descarregado na imagem
  (`HF_HOME=/opt/whisper`) e é carregado em segundo plano no arranque da API.
- Com `TRANSCRIBE_ENGINE=auto`, um 429/503 do Gemini põe-no de fora durante `GEMINI_COOLDOWN`
  segundos (600 por omissão), para os excertos seguintes não esperarem pelos erros dele;
  depois volta a ser tentado.
- `/api/transcribe` devolve `engine: "gemini" | "local"` e `/api/health` mostra
  `transcribe` e `transcribe_local`.
- Se o filtro de voz não devolver texto mas o excerto tiver som (RMS > 0,004), o excerto é
  transcrito outra vez sem filtro — a fala baixa ou abafada não se perde. Silêncio devolve
  vazio em ~0,1 s sem gastar tempo.
- Um excerto enviado com um `call_id` que já não existe devolve 404: o ecrã limpa a chamada
  em vez de continuar a gravar falas que nunca ficam guardadas.
- Sugestões, ficha e resumo continuam a depender do Gemini: sem quota, só a transcrição
  funciona. As legendas em tempo real do Windows não servem — o browser não lê esse texto.



`callcenter/backend/knowledge/atendimento.md` é a base de conhecimento (procedimentos, valores,
encaminhamentos POPR/PIFE, contactos). Cada bloco começado por `## ` é uma entrada pesquisável.

- `callcenter/backend/knowledge.py` lê o ficheiro no arranque e faz pesquisa por palavras
  (`search`, `context`, `titles`).
- As secções mais relevantes entram no prompt de `/api/calls/{id}/suggest` e
  `/api/calls/{id}/end`, e os títulos usados voltam em `referencias` (sugestões e ficha).
- `GET /api/knowledge?q=selagem` devolve as secções; sem `q` devolve só os títulos.
- No ecrã, o cartão «Bibliografia» pesquisa essa base e as sugestões mostram `Base: …`.
- Para acrescentar conteúdo, basta juntar um novo bloco `## Título` ao ficheiro — o backend
  recarrega com o `--reload`.

## Aprendizagem com as respostas do agente

- Cada fala do agente (`speaker: "agente"`, escrita ou transcrita) com 12+ caracteres é
  guardada na coleção `learnings` (texto, `usos`, `last_at`). Nada é apagado sozinho.
- `/api/calls/{id}/suggest` junta as respostas anteriores mais próximas do que está a ser
  dito (`learned_examples`) como exemplo de estilo, para as sugestões soarem ao agente.
- A escolha é por palavras: frases muito diferentes do costume podem não ser usadas.
- `learnings` guarda texto real de clientes/agentes — limpar com
  `db.learnings.deleteMany({})` (mongosh no serviço `mongo`) se for preciso recomeçar.

## Ficha rápida (preenchida durante a chamada)

- `POST /api/calls/{id}/ficha` preenche a ficha e guarda-a em `draft` com `turn_count`.
- O ecrã pede-a 4 s depois de cada fala nova; o botão «Copiar ficha» no cabeçalho copia a
  ficha já preenchida sem terminar a chamada.
- `POST /api/calls/{id}/end` reutiliza o `draft` quando o número de falas não mudou, por isso
  terminar é imediato (~0,02 s em vez de ~1,5 s).
- A ficha sai sempre no fim, mesmo sem transcrição ou sem IA: o `summary_sem_ia` leva o número
  de entrada, o ID da Talkdesk e o motivo dito pelo cliente, e o cartão mostra ainda o titular,
  o PN e a morada lidos do Nexus.
- Todo o pedido ao Gemini tem um prazo (`IA_PRAZO`, 20 s): se o modelo não responder, a IA é
  dada como indisponível e a chamada fecha na mesma com o resumo de recurso — «Terminar e
  resumir» nunca fica pendurado. Sem chave ou sem quota, o resumo diz o motivo.
- Se a chamada aberta no ecrã já não existir no servidor (foi apagada no histórico), o ecrã
  limpa-se e avisa, em vez de ficar preso numa chamada que não dá para terminar.
- A ficha mostra só o ID da Talkdesk (o ID interno da chamada não aparece) e o número de
  entrada vai para o campo «Contacto», mascarado. O checkbox «Plano de Contingência (P/C)»
  troca os valores para P/C, S e NA (`callcenter/frontend/src/lib/ficha.js`).
- Copiar passa por `callcenter/frontend/src/lib/clipboard.js` (Clipboard API e, quando o
  iframe da pré-visualização a bloqueia, `execCommand`). A cópia não é verificável no browser
  automático — o documento não tem foco e a API responde `NotAllowedError`.

## Número de entrada e ID da chamada (Talkdesk)

- `numero_contacto` e `talkdesk_call_id` são campos da chamada: entram em `POST /api/calls`
  ou depois por `PATCH /api/calls/{id}/identificacao`. Esse PATCH é o ponto de entrada para a
  Talkdesk preencher os dados sozinha (webhook/integração).
- O número é guardado só com dígitos (`clean_number`) e mostrado mascarado: primeiros 3 e
  últimos 2 dígitos (`callcenter/frontend/src/lib/numero.js`). A máscara é só de apresentação —
  o número completo fica na chamada e revela-se no botão do olho.
- Ambos entram na ficha como `Nº de contacto` (mascarado) e `ID chamada (Talkdesk)`, incluindo
  no texto copiado.
- A leitura do ecrã partilhado também procura o ID da chamada junto aos rótulos «Call ID»,
  «ID da chamada», «ID da interação» ou «Interaction ID» (na mesma linha ou na seguinte) e
  preenche o campo se estiver vazio. O número só é aceite quando é inequívoco: com indicativo
  ou separadores, junto ao rótulo «Contacto»/«Telefone»/«Caller»/«From», repetido no ecrã, ou
  o único número visível e a começar por 9; um NIF válido (dígito de controlo) fica sempre de fora.
- O cartão «Identificação da chamada» tem o mesmo botão «Ler do ecrã»: lê o número de quem liga
  e o ID da chamada na Talkdesk (sempre com IA) e só preenche os campos vazios.
- Os dados lidos com uma chamada já terminada no ecrã ficam para a chamada seguinte; nunca são
  escritos na chamada anterior (o mesmo para os dados do cliente).
- A ligação à Talkdesk começou pela autenticação: `callcenter/backend/talkdesk.py` pede um token
  com client credentials (OAuth client restrito à conta, criado no Builder) e `GET
  /api/talkdesk/estado` diz se as credenciais funcionam. As credenciais chegam pelo dashboard
  (`TALKDESK_CLIENT_ID`, `TALKDESK_CLIENT_SECRET`); `TALKDESK_API_BASE` tem por omissão o
  gateway europeu `https://api.talkdeskapp.eu` (as outras regiões têm outros gateways).
- A Talkdesk não tem um endpoint simples de «chamada em curso»: os dados de chamadas vêm do
  Reporting/Explore API (assíncrono) e o Live API só dá métricas. Por isso os campos continuam
  a poder ser preenchidos à mão no cartão «Identificação da chamada».

## Dados do cliente (Nexus)

- O Nexus (`nexus.corp.e-redes.pt`) é uma página interna da E-Redes: a app e o sandbox não
  têm acesso a ela. Os dados chegam copiados do browser do agente.
- No cartão «Cliente (Nexus)», «Colar do Nexus» lê a área de transferência e «ou colar o
  texto à mão» abre a caixa para colar. `POST /api/cliente/extrair` manda o texto ao Gemini e
  devolve `cliente_nome`, `cliente_pn`, `cliente_morada`; `PATCH /api/calls/{id}/cliente`
  guarda-os na chamada.
- A leitura é automática: com o auscultador/separador partilhado, `CustomerInfo` tira um
  fotograma a cada 12 s (relógio próprio: uma fotografia ou um pedido pendente não pára as
  leituras seguintes) e chama `POST /api/cliente/ecra?ia=auto`, preenche os campos vazios e
  guarda-os na chamada. O cartão recolhido continua a ler: `CustomerInfo` fica montado,
  escondido por CSS.
- `ia=auto` (a leitura automática) usa primeiro as regras do OCR e só chama a IA quando falta
  algum campo, no máximo uma vez por minuto; `ia=1` (botão «Ler do ecrã») usa sempre a IA;
  `ia=0` fica só pelas regras.
- O ecrã é lido por blocos marcados a cor: `ocr._blocos` procura as zonas com fundo
  **amarelo** (campos do Nexus/EDP Contact) e com fundo **cinzento/azul claro** (bloco
  «P15-») e cada uma é lida de perto (`--psm 6`, ampliada) antes do texto do ecrã inteiro.
  Num ecrã com várias janelas é isto que faz o nome, o PN e a morada saírem certos.
- O nome pode estar escrito à mão no bloco de notas, sem rótulo: uma linha de 2 a 5 palavras
  começadas por maiúscula conta como nome quando não há rótulo «Nome»
  (`_nome_sem_rotulo`; as palavras dos menus ficam de fora, em `PALAVRAS_DO_ECRA`).
- O número de contacto e o ID da chamada vêm da Talkdesk, na mesma fotografia do ecrã.
- «Ler do ecrã» tira uma fotografia ao que está partilhado e lê-a por OCR
  (`callcenter/backend/ocr.py`, tesseract `por` na imagem, `--psm 3` porque o ecrã inteiro tem
  várias janelas): procura os rótulos Nome/Morada, o padrão `PT…` do PN e o número de quem liga
  na app da Talkdesk. A IA melhora a separação quando está disponível; sem quota ficam as regras.
  O browser não deixa ler o conteúdo do ecrã, por isso é a imagem que é lida.
- A imagem é reduzida antes do OCR (máx. 2200 px de largura, a cinzento) e o tesseract usa
  `--oem 1` com prazo de 30 s: um ecrã 4K inteiro ultrapassava o minuto e o pedido acabava em
  503 — sem número nem ID e com vários OCR a acumular. Só corre uma leitura de cada vez (a
  automática pede uma imagem a cada 12 s); enquanto uma decorre, as outras recebem 429.
- Com o **ecrã inteiro** partilhado a mesma fotograma tem o Nexus e a Talkdesk: o número lido
  (`numero_contacto`) preenche o «Nº de contacto» da chamada se estiver vazio. O número tem de
  ser inequívoco: PN, códigos postais e NIF ficam de fora, e um bloco de 9 dígitos sem
  indicativo nem separadores só conta se se repetir no ecrã.
- `callcenter/frontend/src/lib/api.js` põe um prazo em todos os pedidos (30 s; 60 s no OCR) para
  um pedido pendente não deixar o cartão «a ler» para sempre.
- O tesseract corre em `asyncio.to_thread`: enquanto lê a imagem a API continua a responder
  (transcrição e `/api/health`) — sem isso o healthcheck do compose falhava com 5 s de espera.
- No Nexus o **PN está visível** e é o **NIF que aparece mascarado** (com asteriscos). O campo
  aparece como «Número P. N.» (ou «PN») e é o mesmo PN que preenche o cartão «Cliente (Nexus)».
  O OCR lê o PN pelo prefixo `PT…` (aceita `P T`, minúsculas e pontos) e, se o prefixo se perder,
  pelo campo «PN»/«Número P. N.»/«CPE»/«Ponto de entrega» (mesmo sem `PT`, com 14–24 dígitos). Um
  valor mascarado nunca é guardado como PN — a validação é feita em `pn_valido` também para a
  resposta da IA.
- A ficha **nunca mostra «Não identificado»**: o nome do interlocutor vem da chamada; se a
  chamada não o disser, usa-se o titular do Nexus (TT) e a relação fica «Titular do contrato
  (TT)» (em `build_summary`/`summary_sem_ia` e, para fichas antigas, no ecrã).
- O número da Talkdesk só é lido se a janela da chamada estiver visível — com «A Talkdesk já está
  aberta noutro separador» no ecrã não há número para ler.
- Esses dados entram no prompt das sugestões e da ficha/resumo. O nome do cliente é o do
  titular do contrato: não é usado como nome do interlocutor sem a chamada o confirmar.
- O nome do agente (o utilizador com sessão iniciada, no cabeçalho/menu do Nexus e da
  Talkdesk) nunca é o cliente. O campo «Agente (eu)» guarda esse nome em `localStorage`
  (`cc_agente`) e qualquer nome lido que lhe corresponda é descartado
  (`callcenter/frontend/src/lib/agente.js`); os prompts de OCR também o mandam ignorar.

## Como verificar

- API: `curl localhost:8000/api/health` → `{"ok":true,"ai":true,...}`
- Fluxo completo por API (sem browser):
  ```bash
  ID=$(curl -s -X POST localhost:8000/api/calls -H 'Content-Type: application/json' -d '{}' | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")
  curl -s -X POST localhost:8000/api/calls/$ID/turns -H 'Content-Type: application/json' -d '{"speaker":"cliente","text":"A minha encomenda não chegou."}'
  curl -s -X POST localhost:8000/api/calls/$ID/suggest
  curl -s -X POST localhost:8000/api/calls/$ID/end
  curl -s -X DELETE localhost:8000/api/calls/$ID
  ```
- Transcrição: `curl -s -X POST localhost:8000/api/transcribe -F "audio=@voz.webm" -F "speaker=cliente"`
  (um webm/opus com voz; devolve `{"ok":true,"text":"..."}`).
- UI: na pré-visualização, «Iniciar chamada» cria a chamada; sem microfone disponível
  (browser headless) aparece um aviso e pode usar-se o campo «Escreve o que foi dito…» para
  registar falas manualmente — as sugestões e o resumo funcionam igual.

## Base44 / pré-visualização

- `vite.config.js` só adiciona `allowedHosts` com o wildcard `.<BASE44_SANDBOX_HOST_DOMAIN>`
  quando `BASE44_PREVIEW_MODE === "1"`; sem essa flag o Vite aceita os hosts por defeito.
- Nunca escrever valores `BASE44_*` resolvidos em ficheiros: usar sempre as variáveis.
