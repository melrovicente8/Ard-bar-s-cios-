import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Radio,
  RotateCcw,
} from "lucide-react";
import { mascararNumero } from "./lib/numero";
import { api } from "./lib/api";
import { fichaText } from "./lib/ficha";
import { copyText } from "./lib/clipboard";
import { eAgente } from "./lib/agente";
import { beep, beepEnd } from "./lib/beep";
import { useCallAudio } from "./hooks/useCallAudio";
import AudioSources from "./components/AudioSources";
import CallIdentity from "./components/CallIdentity";
import CustomerInfo from "./components/CustomerInfo";
import Transcript from "./components/Transcript";
import Suggestions from "./components/Suggestions";
import Summary from "./components/Summary";
import History from "./components/History";
import Knowledge from "./components/Knowledge";

const formatClock = (seconds) => {
  const m = String(Math.floor(seconds / 60)).padStart(2, "0");
  const s = String(seconds % 60).padStart(2, "0");
  return `${m}:${s}`;
};

export default function App() {
  const [call, setCall] = useState(null);
  const [turns, setTurns] = useState([]);
  const [suggestions, setSuggestions] = useState(null);
  const [suggesting, setSuggesting] = useState(false);
  const [summary, setSummary] = useState(null);
  const [draft, setDraft] = useState(null);
  const [fichaCopied, setFichaCopied] = useState(false);
  const [ending, setEnding] = useState(false);
  const [starting, setStarting] = useState(false);
  const [history, setHistory] = useState([]);
  const [viewing, setViewing] = useState(null);
  const [toast, setToast] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const [aiReady, setAiReady] = useState(true);
  const [localReady, setLocalReady] = useState(false);
  // A API pode estar a arrancar quando a página abre: sem distinguir isso de uma
  // chave em falta, o aviso da IA ficava no ecrã sem ser verdade.
  const [apiFora, setApiFora] = useState(false);
  const [pendingIdent, setPendingIdent] = useState({ numero_contacto: "", talkdesk_call_id: "" });
  const [savingIdent, setSavingIdent] = useState(false);
  const [pendingCliente, setPendingCliente] = useState({
    cliente_nome: "",
    cliente_pn: "",
    cliente_morada: "",
  });
  const [savingCliente, setSavingCliente] = useState(false);
  // P/C só muda quando o agente o marca — fica guardado entre chamadas e recargas.
  const [contingencia, setContingencia] = useState(
    () => localStorage.getItem("cc_contingencia") === "1",
  );
  const [auscultadorCaiu, setAuscultadorCaiu] = useState(false);
  // A identificação e o cliente podem recolher para dar espaço à transcrição.
  const [dadosAbertos, setDadosAbertos] = useState(
    () => localStorage.getItem("cc_dados") !== "fechado",
  );

  const callIdRef = useRef(null);
  const lastSuggestAt = useRef(0);
  const suggestTimer = useRef(null);
  const draftTurns = useRef(-1);
  const draftTimer = useRef(null);

  const notify = useCallback((message, tone = "error") => {
    setToast({ message, tone, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshHistory = useCallback(async () => {
    try {
      const calls = await api.listCalls();
      setHistory(calls);
      // Se a chamada aberta já não existe no servidor (foi apagada), o ecrã não
      // pode ficar preso numa chamada fantasma sem forma de a terminar.
      const atual = callIdRef.current;
      if (atual && !calls.some((c) => c.id === atual)) {
        callIdRef.current = null;
        setCall(null);
        setTurns([]);
        setSummary(null);
        setDraft(null);
        setSeconds(0);
        notify("Esta chamada já não existe no servidor — o ecrã foi limpo.", "error");
      }
    } catch {
      /* histórico é secundário */
    }
  }, [notify]);

  useEffect(() => {
    refreshHistory();
    let vivo = true;
    // A API demora alguns segundos a arrancar depois de um reinício: tenta outra
    // vez antes de acusar a chave da IA de estar em falta.
    const verificarIa = async (tentativa = 0) => {
      try {
        const data = await api.health();
        if (!vivo) return;
        setAiReady(Boolean(data.ai));
        setLocalReady(Boolean(data.transcribe_local));
        setApiFora(false);
      } catch {
        if (!vivo) return;
        if (tentativa < 2) {
          setTimeout(() => verificarIa(tentativa + 1), 2000);
          return;
        }
        setApiFora(true);
      }
    };
    verificarIa();
    return () => {
      vivo = false;
    };
  }, [refreshHistory]);

  useEffect(() => {
    if (!call || call.status !== "em_curso") return;
    const started = new Date(call.started_at).getTime();
    const tick = () => setSeconds(Math.max(0, Math.round((Date.now() - started) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [call]);

  // Chamada apagada no servidor: o ecrã volta ao início em vez de ficar preso.
  const limparChamadaSumida = useCallback(() => {
    callIdRef.current = null;
    setCall(null);
    setTurns([]);
    setSummary(null);
    setDraft(null);
    setSeconds(0);
    notify("Esta chamada já não existe no servidor — o ecrã foi limpo. Inicia uma nova chamada.");
  }, [notify]);

  const addTurn = useCallback(
    async ({ speaker, text }) => {
      if (!callIdRef.current) return;
      try {
        const data = await api.addTurn(callIdRef.current, { speaker, text });
        setTurns((prev) => [...prev, data.turn]);
      } catch (err) {
        if (err.status === 404) limparChamadaSumida();
        else notify(err.message);
      }
    },
    [limparChamadaSumida, notify],
  );

  const onAudioError = useCallback((message) => notify(message), [notify]);
  const onAudioEnd = useCallback((kind) => {
    if (kind === "cliente") setAuscultadorCaiu(true);
  }, []);

  const {
    active,
    level,
    levelRef,
    aReligar,
    surface,
    startChannel,
    stopChannel,
    stopAuscultador,
    getCapture,
  } = useCallAudio({
      callIdRef,
      onTurn: addTurn,
      onError: onAudioError,
      onChannelEnd: onAudioEnd,
      onCallGone: limparChamadaSumida,
    });

  useEffect(() => {
    if (active.cliente) setAuscultadorCaiu(false);
  }, [active.cliente]);

  // Separador partilhado e ainda sem som: provavelmente é o Nexus e a chamada
  // está noutro separador — só o ecrã inteiro (ou a janela) ouve a Talkdesk.
  const [ouviuCliente, setOuviuCliente] = useState(false);
  useEffect(() => {
    if (level.cliente > 0.03) setOuviuCliente(true);
  }, [level.cliente]);
  useEffect(() => {
    if (active.cliente) setOuviuCliente(false);
  }, [active.cliente]);
  const avisoSeparador = active.cliente && surface === "browser" && !ouviuCliente;

  const partilharEcra = useCallback(() => {
    stopChannel("cliente");
    startChannel("cliente");
  }, [startChannel, stopChannel]);

  const mudarContingencia = useCallback((valor) => {
    setContingencia(valor);
    localStorage.setItem("cc_contingencia", valor ? "1" : "0");
  }, []);

  const alternarDados = () => {
    setDadosAbertos((aberto) => {
      localStorage.setItem("cc_dados", aberto ? "fechado" : "aberto");
      return !aberto;
    });
  };

  // Limpa o ecrã para a chamada seguinte (o auscultador fica ligado, à escuta).
  const novaChamada = useCallback(() => {
    callIdRef.current = null;
    setCall(null);
    setViewing(null);
    setTurns([]);
    setSuggestions(null);
    setSummary(null);
    setDraft(null);
    setSeconds(0);
    // O número e o cliente são de cada chamada: não passam para a seguinte.
    setPendingIdent({ numero_contacto: "", talkdesk_call_id: "" });
    setPendingCliente({ cliente_nome: "", cliente_pn: "", cliente_morada: "" });
    draftTurns.current = -1;
    lastSuggestAt.current = 0;
  }, []);

  const runSuggest = useCallback(async () => {
    const id = callIdRef.current;
    if (!id || suggesting) return;
    setSuggesting(true);
    lastSuggestAt.current = Date.now();
    try {
      setSuggestions(await api.suggest(id));
    } catch (err) {
      notify(err.message);
    } finally {
      setSuggesting(false);
    }
  }, [notify, suggesting]);

  // Pede sugestões automaticamente sempre que há falas novas (com intervalo mínimo).
  useEffect(() => {
    if (!callIdRef.current || !turns.length || call?.status !== "em_curso") return;
    clearTimeout(suggestTimer.current);
    const wait = Math.max(1200, 7000 - (Date.now() - lastSuggestAt.current));
    suggestTimer.current = setTimeout(() => runSuggest(), wait);
    return () => clearTimeout(suggestTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turns.length]);

  // Vai preenchendo a ficha durante a chamada: no fim, «Terminar e resumir» é imediato.
  useEffect(() => {
    const id = callIdRef.current;
    if (!id || call?.status !== "em_curso") return;
    if (turns.length < 2 || turns.length === draftTurns.current) return;
    clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(async () => {
      if (!callIdRef.current) return;
      try {
        setDraft(await api.draftFicha(callIdRef.current));
        draftTurns.current = turns.length;
      } catch {
        /* se falhar, a ficha é feita no fim da chamada */
      }
    }, 4000);
    return () => clearTimeout(draftTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turns.length, call?.status]);

  const copyFicha = useCallback(async () => {
    if (await copyText(fichaText(draft, call, { contingencia }))) {
      setFichaCopied(true);
      setTimeout(() => setFichaCopied(false), 1500);
    }
  }, [draft, call, contingencia]);

  const startCall = useCallback(async () => {
    if (starting) return;
    setStarting(true);
    // O microfone abre já, mal se ouve som no auscultador — antes do bip e da
    // criação da chamada — para as primeiras palavras não se perderem.
    const tinhaMicro = active.agente;
    startChannel("agente");
    try {
      await beep(); // bip antes de a chamada começar
      const created = await api.startCall({ ...pendingIdent, ...pendingCliente });
      callIdRef.current = created.id;
      setCall(created);
      // Já estão na chamada criada: não podem ser herdados pela chamada seguinte.
      setPendingIdent({ numero_contacto: "", talkdesk_call_id: "" });
      setPendingCliente({ cliente_nome: "", cliente_pn: "", cliente_morada: "" });
      setTurns([]);
      setSuggestions(null);
      setSummary(null);
      setDraft(null);
      setViewing(null);
      setSeconds(0);
      lastSuggestAt.current = 0;
      draftTurns.current = -1;
      refreshHistory();
    } catch (err) {
      // Sem chamada criada, o microfone não fica ligado a gravar para o nada.
      if (!tinhaMicro) stopChannel("agente");
      notify(err.message);
    } finally {
      setStarting(false);
    }
  }, [
    active.agente,
    notify,
    pendingCliente,
    pendingIdent,
    refreshHistory,
    startChannel,
    starting,
    stopChannel,
  ]);

  // Auscultador ligado à escuta: assim que ouve som na chamada, o microfone
  // abre e a chamada arranca sozinha (com bip), sem ninguém carregar em nada.
  // A deteção lê o nível do medidor por um relógio: com o separador escondido
  // não há renders a cada amostra, e a voz pode manter o nível no mesmo valor.
  const detection = useRef({ started: 0, lastLoud: 0, fired: false });
  const resumeAt = useRef(0);
  useEffect(() => {
    if (call?.status === "em_curso" || !active.cliente) {
      detection.current = { started: 0, lastLoud: 0, fired: false };
      return;
    }
    const timer = setInterval(() => {
      const det = detection.current;
      if (det.fired || callIdRef.current) return;
      if (Date.now() < resumeAt.current) return; // pausa depois de terminar a chamada
      const agora = Date.now();
      if (levelRef.current.cliente >= 0.06) det.lastLoud = agora;
      else if (agora - det.lastLoud > 600) {
        // Silêncio: volta a esperar pelo início da fala. Uma pausa curta na
        // fala (respirar, hesitar) não reinicia a deteção.
        det.started = 0;
        return;
      }
      if (!det.started) det.started = agora;
      if (agora - det.started < 300) return; // confirma que é voz e não um estalido
      det.fired = true;
      startCall(); // abre o microfone já e cria a chamada
    }, 100);
    return () => clearInterval(timer);
  }, [active.cliente, call?.status, levelRef, startCall]);

  const endCall = useCallback(async () => {
    const id = callIdRef.current;
    if (!id || ending) return;
    setEnding(true);
    resumeAt.current = Date.now() + 5000;
    beepEnd(); // som de fim de chamada no auscultador
    stopChannel("agente"); // o auscultador fica ligado, à escuta da próxima chamada
    try {
      const data = await api.endCall(id);
      setSummary(data.summary);
      setDraft(null);
      setCall((prev) => (prev ? { ...prev, status: "terminada", ended_at: data.ended_at } : prev));
      callIdRef.current = null;
      refreshHistory();
    } catch (err) {
      if (err.status === 404) limparChamadaSumida();
      else notify(err.message);
    } finally {
      setEnding(false);
    }
  }, [ending, limparChamadaSumida, notify, refreshHistory, stopChannel]);

  const openHistory = useCallback((entry) => {
    setViewing(entry);
  }, []);

  const deleteCall = useCallback(
    async (entry) => {
      if (!window.confirm("Eliminar esta chamada do histórico?")) return;
      try {
        await api.deleteCall(entry.id);
        if (viewing?.id === entry.id) setViewing(null);
        refreshHistory();
      } catch (err) {
        notify(err.message);
      }
    },
    [notify, refreshHistory, viewing],
  );

  const inCall = Boolean(call && call.status === "em_curso");
  const shownTurns = inCall ? turns : viewing?.transcript || turns;
  const shownSummary = inCall ? null : viewing ? viewing.summary : summary;
  const shownCall = viewing && !inCall ? viewing : call;
  const shownFicha = shownSummary?.ficha;
  const interlocutorName =
    shownFicha?.nome_interlocutor ||
    shownFicha?.nome_relacionamento ||
    (eAgente(shownCall?.cliente_nome) ? "" : shownCall?.cliente_nome) ||
    shownCall?.customer_name;

  // Número de entrada e ID da chamada na Talkdesk: ficam na chamada e na ficha.
  const identSaved = shownCall
    ? {
        numero_contacto: shownCall.numero_contacto || "",
        talkdesk_call_id: shownCall.talkdesk_call_id || "",
      }
    : pendingIdent;

  const saveIdent = useCallback(
    async (payload) => {
      // Só se escreve na chamada em curso ou numa chamada aberta do histórico:
      // a chamada que acabou de terminar não recebe os dados da seguinte.
      const targetId = inCall ? callIdRef.current : viewing?.id || null;
      if (!targetId) {
        // Ainda não há chamada: fica guardado para a próxima.
        setPendingIdent(payload);
        return;
      }
      setSavingIdent(true);
      try {
        const data = await api.setIdentificacao(targetId, payload);
        const clean = {
          numero_contacto: data.numero_contacto || "",
          talkdesk_call_id: data.talkdesk_call_id || "",
        };
        setPendingIdent(clean);
        if (inCall) setCall((prev) => (prev ? { ...prev, ...clean } : prev));
        else setViewing((prev) => (prev ? { ...prev, ...clean } : prev));
        refreshHistory();
      } catch (err) {
        notify(err.message);
      } finally {
        setSavingIdent(false);
      }
    },
    [inCall, notify, refreshHistory, viewing?.id],
  );

  // Sem chamada em curso nem do histórico, o que se lê é para a chamada seguinte:
  // não pode ser comparado com os dados da chamada que acabou de terminar.
  const identAtual = inCall || viewing ? identSaved : pendingIdent;

  // O número de quem liga é lido da app da Talkdesk no ecrã — só preenche se estiver vazio.
  const preencherNumero = useCallback(
    (numero) => {
      if (!numero || identAtual.numero_contacto) return;
      saveIdent({ ...identAtual, numero_contacto: numero });
    },
    [identAtual, saveIdent],
  );

  // O ID da chamada também está na Talkdesk: só preenche se ainda estiver vazio.
  const preencherIdChamada = useCallback(
    (idChamada) => {
      if (!idChamada || identAtual.talkdesk_call_id) return;
      saveIdent({ ...identAtual, talkdesk_call_id: idChamada });
    },
    [identAtual, saveIdent],
  );

  // Dados do cliente copiados do Nexus: ficam na chamada e alimentam as sugestões e a ficha.
  const clienteSaved = shownCall
    ? {
        cliente_nome: shownCall.cliente_nome || "",
        cliente_pn: shownCall.cliente_pn || "",
        cliente_morada: shownCall.cliente_morada || "",
      }
    : pendingCliente;

  const saveCliente = useCallback(
    async (payload) => {
      // Como na identificação: nunca escrever na chamada que já terminou.
      const targetId = inCall ? callIdRef.current : viewing?.id || null;
      if (!targetId) {
        setPendingCliente(payload);
        return;
      }
      setSavingCliente(true);
      try {
        const data = await api.setCliente(targetId, payload);
        const clean = {
          cliente_nome: data.cliente_nome || "",
          cliente_pn: data.cliente_pn || "",
          cliente_morada: data.cliente_morada || "",
        };
        setPendingCliente(clean);
        if (inCall) setCall((prev) => (prev ? { ...prev, ...clean } : prev));
        else setViewing((prev) => (prev ? { ...prev, ...clean } : prev));
        refreshHistory();
      } catch (err) {
        notify(err.message);
      } finally {
        setSavingCliente(false);
      }
    },
    [inCall, notify, refreshHistory, viewing?.id],
  );

  const headerStatus = useMemo(() => {
    if (inCall) return { label: "Em chamada", tone: "text-emerald-400", dot: "bg-emerald-400" };
    if (summary) return { label: "Chamada terminada", tone: "text-slate-300", dot: "bg-slate-500" };
    return { label: "Pronto", tone: "text-slate-400", dot: "bg-slate-600" };
  }, [inCall, summary]);

  return (
    <div className="min-h-screen bg-slate-950">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(16,185,129,0.10),transparent_70%)]" />

      <header className="relative border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
        <div className="max-w-7xl mx-auto px-3 py-2 flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 grid place-items-center">
              <Radio className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-[13px] font-semibold leading-tight text-slate-100">
                Call Center Copilot
              </h1>
              <p className="text-[10px] text-slate-500 hidden sm:block">
                Ouve, transcreve, sugere e resume a chamada
              </p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <div className="flex items-center gap-2 text-[12px]">
              <span className={`w-2 h-2 rounded-full ${headerStatus.dot} ${inCall ? "animate-pulse" : ""}`} />
              <span className={headerStatus.tone}>{headerStatus.label}</span>
              {inCall && (
                <span className="font-mono text-slate-300 tabular-nums">
                  {formatClock(seconds)}
                </span>
              )}
            </div>

            <label
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-2 py-1 text-[11px] font-medium text-slate-300 cursor-pointer select-none"
              title="Plano de Contingência (P/C): a ficha passa a usar P/C, S e NA"
            >
              <input
                type="checkbox"
                checked={contingencia}
                onChange={(event) => mudarContingencia(event.target.checked)}
                className="w-3 h-3 accent-emerald-500"
              />
              P/C
            </label>

            <div className="flex items-center gap-1.5">
              <AudioSources
                active={active}
                level={level}
                startChannel={startChannel}
                stopChannel={stopChannel}
                stopAuscultador={stopAuscultador}
                hasCall={inCall}
                onStartCall={startCall}
                listening={active.cliente && !inCall}
              />
            </div>

            {inCall ? (
              <>
                <button
                  type="button"
                  onClick={copyFicha}
                  disabled={!draft}
                  title={
                    draft
                      ? "Copiar a ficha já preenchida"
                      : "A ficha vai sendo preenchida durante a chamada"
                  }
                  className="flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-[12px] text-slate-200 disabled:opacity-40"
                >
                  {fichaCopied ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <ClipboardCopy className="w-3.5 h-3.5" />
                  )}
                  {fichaCopied ? "Copiada" : "Copiar ficha"}
                </button>
                <button
                  type="button"
                  onClick={endCall}
                  disabled={ending}
                  className="flex items-center gap-1.5 rounded-lg bg-red-500/90 hover:bg-red-500 px-3 py-1.5 text-[13px] font-medium text-white disabled:opacity-60"
                >
                  <PhoneOff className="w-4 h-4" />
                  {ending ? "A resumir…" : "Terminar e resumir"}
                </button>
              </>
            ) : (
              <>
                {(call || viewing || summary) && (
                  <button
                    type="button"
                    onClick={novaChamada}
                    title="Limpar o ecrã e preparar uma nova chamada"
                    className="flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-[12px] text-slate-200"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Nova chamada
                  </button>
                )}
                <button
                  type="button"
                  onClick={startCall}
                  disabled={starting}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-[13px] font-semibold text-emerald-950 disabled:opacity-60"
                >
                  <PhoneCall className="w-4 h-4" />
                  {starting ? "A preparar…" : "Iniciar chamada"}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {(auscultadorCaiu || aReligar.cliente) && !active.cliente && (
        <div className="relative max-w-7xl mx-auto px-4 pt-3">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
            <span>
              O auscultador está desligado — sem ele a app não reconhece a entrada de chamada.{" "}
              <strong className="font-semibold">Clica em qualquer sítio</strong> para eu voltar a
              pedir o separador, ou usa o botão. Para a partilha não cair quando trocas de
              separador, escolhe <strong className="font-semibold">Ecrã inteiro</strong> (ou a
              janela) com «Partilhar áudio do sistema».
            </span>
            <button
              type="button"
              onClick={() => startChannel("cliente")}
              className="ml-auto shrink-0 rounded-lg bg-amber-500/20 px-2 py-1 text-[11px] font-medium text-amber-100 hover:bg-amber-500/30"
            >
              Voltar a ligar
            </button>
          </div>
        </div>
      )}

      {avisoSeparador && (
        <div className="relative max-w-7xl mx-auto px-4 pt-3">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-[12px] text-sky-200">
            <span>
              Estás a partilhar um <strong className="font-semibold">separador</strong>: a app só
              ouve o áudio desse separador, por isso a chamada da Talkdesk fica de fora. Partilha o{" "}
              <strong className="font-semibold">ecrã inteiro</strong> (ou a janela da Talkdesk) com
              «Partilhar áudio do sistema» ligado — ouves a chamada e leio o Nexus e a Talkdesk.
            </span>
            <button
              type="button"
              onClick={partilharEcra}
              className="ml-auto shrink-0 rounded-lg bg-sky-500/20 px-2 py-1 text-[11px] font-medium text-sky-100 hover:bg-sky-500/30"
            >
              Partilhar o ecrã
            </button>
          </div>
        </div>
      )}

      {(apiFora || !aiReady) && (
        <div className="relative max-w-7xl mx-auto px-4 pt-3">
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
            {apiFora
              ? "Não consigo falar com a API do copiloto. Enquanto ela não responder, a transcrição, as sugestões e o resumo não funcionam."
              : "A chave da IA (GEMINI_API_KEY) não está configurada — as sugestões e o resumo não vão funcionar"}
            {!apiFora && (localReady ? "; a transcrição continua a ser feita no computador." : ".")}
          </p>
        </div>
      )}

      <main className="relative max-w-7xl mx-auto px-3 py-3 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_330px]">
        <div className="space-y-3">
          <section className="relative rounded-xl border border-slate-800 bg-slate-900/50 p-2.5">
            <button
              type="button"
              onClick={alternarDados}
              title={dadosAbertos ? "Ocultar identificação e cliente" : "Mostrar identificação e cliente"}
              aria-label={dadosAbertos ? "Ocultar identificação e cliente" : "Mostrar identificação e cliente"}
              className="absolute right-1.5 top-1.5 rounded-lg p-1 text-slate-500 hover:text-slate-200"
            >
              {dadosAbertos ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {/* Fica montado mesmo recolhido: a leitura do separador do Nexus continua. */}
            <div className={dadosAbertos ? "" : "hidden"}>
              <CallIdentity
                saved={identSaved}
                onSave={saveIdent}
                busy={savingIdent}
                getCapture={getCapture}
                notify={notify}
              />
              <CustomerInfo
                saved={clienteSaved}
                onSave={saveCliente}
                onNumero={preencherNumero}
                onIdChamada={preencherIdChamada}
                busy={savingCliente}
                notify={notify}
                getCapture={getCapture}
              />
            </div>
            {!dadosAbertos && (
              <div className="flex items-center gap-2 pr-7 text-[11px] text-slate-400">
                <PhoneIncoming className="w-3.5 h-3.5 text-slate-500" />
                <span className="font-mono text-slate-300">
                  {identSaved.numero_contacto ? mascararNumero(identSaved.numero_contacto) : "sem número"}
                </span>
                <span className="text-slate-600">·</span>
                <span className="truncate text-slate-300">
                  {clienteSaved.cliente_nome || "sem cliente"}
                </span>
              </div>
            )}
          </section>
          <Transcript
            turns={shownTurns}
            onAddTurn={addTurn}
            disabled={!inCall}
            agentName={shownCall?.agent_name}
            customerName={interlocutorName}
          />
        </div>

        <aside className="space-y-3">
          {shownSummary ? (
            <Summary
              summary={shownSummary}
              call={shownCall}
              contingencia={contingencia}
              onContingencia={mudarContingencia}
            />
          ) : (
            <Suggestions
              data={suggestions}
              loading={suggesting}
              onRefresh={runSuggest}
              disabled={!inCall}
            />
          )}

          <Knowledge />

          <History
            calls={history}
            activeId={shownCall?.id}
            onOpen={openHistory}
            onDelete={deleteCall}
          />

          {!inCall && !shownSummary && !viewing && (
            <p className="text-[11px] leading-relaxed text-slate-600 px-1">
              Dica: liga o microfone e, para ouvir o cliente, partilha o{" "}
              <strong className="font-medium text-slate-400">ecrã inteiro</strong> (ou a janela da
              Talkdesk) com «Partilhar áudio do sistema» ligado: assim ouço a chamada e leio o
              Nexus e a Talkdesk. Um separador partilhado só dá o áudio desse separador. No fim,
              carrega em «Terminar e resumir».
            </p>
          )}
        </aside>
      </main>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm">
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-[12px] shadow-lg ${
              toast.tone === "success"
                ? "border-emerald-500/40 bg-emerald-950 text-emerald-100"
                : "border-red-500/40 bg-red-950 text-red-100"
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}
