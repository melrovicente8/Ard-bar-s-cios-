import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PhoneCall, PhoneOff, Radio } from "lucide-react";
import { api } from "./lib/api";
import { useCallAudio } from "./hooks/useCallAudio";
import AudioSources from "./components/AudioSources";
import Transcript from "./components/Transcript";
import Suggestions from "./components/Suggestions";
import Summary from "./components/Summary";
import History from "./components/History";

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
  const [ending, setEnding] = useState(false);
  const [starting, setStarting] = useState(false);
  const [history, setHistory] = useState([]);
  const [viewing, setViewing] = useState(null);
  const [toast, setToast] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const [aiReady, setAiReady] = useState(true);

  const callIdRef = useRef(null);
  const lastSuggestAt = useRef(0);
  const suggestTimer = useRef(null);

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
      setHistory(await api.listCalls());
    } catch {
      /* histórico é secundário */
    }
  }, []);

  useEffect(() => {
    refreshHistory();
    api
      .health()
      .then((data) => setAiReady(Boolean(data.ai)))
      .catch(() => setAiReady(false));
  }, [refreshHistory]);

  useEffect(() => {
    if (!call || call.status !== "em_curso") return;
    const started = new Date(call.started_at).getTime();
    const tick = () => setSeconds(Math.max(0, Math.round((Date.now() - started) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [call]);

  const addTurn = useCallback(
    async ({ speaker, text }) => {
      if (!callIdRef.current) return;
      try {
        const data = await api.addTurn(callIdRef.current, { speaker, text });
        setTurns((prev) => [...prev, data.turn]);
      } catch (err) {
        notify(err.message);
      }
    },
    [notify],
  );

  const { active, level, startChannel, stopChannel, stopAll } = useCallAudio({
    callIdRef,
    onTurn: addTurn,
    onError: (message) => notify(message),
  });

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

  const startCall = useCallback(async () => {
    if (starting) return;
    setStarting(true);
    try {
      const created = await api.startCall({});
      callIdRef.current = created.id;
      setCall(created);
      setTurns([]);
      setSuggestions(null);
      setSummary(null);
      setViewing(null);
      setSeconds(0);
      lastSuggestAt.current = 0;
      await startChannel("agente");
      refreshHistory();
    } catch (err) {
      notify(err.message);
    } finally {
      setStarting(false);
    }
  }, [notify, refreshHistory, startChannel, starting]);

  const endCall = useCallback(async () => {
    const id = callIdRef.current;
    if (!id || ending) return;
    setEnding(true);
    stopAll();
    try {
      const data = await api.endCall(id);
      setSummary(data.summary);
      setCall((prev) => (prev ? { ...prev, status: "terminada", ended_at: data.ended_at } : prev));
      callIdRef.current = null;
      refreshHistory();
    } catch (err) {
      notify(err.message);
    } finally {
      setEnding(false);
    }
  }, [ending, notify, refreshHistory, stopAll]);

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

  const headerStatus = useMemo(() => {
    if (inCall) return { label: "Em chamada", tone: "text-emerald-400", dot: "bg-emerald-400" };
    if (summary) return { label: "Chamada terminada", tone: "text-slate-300", dot: "bg-slate-500" };
    return { label: "Pronto", tone: "text-slate-400", dot: "bg-slate-600" };
  }, [inCall, summary]);

  return (
    <div className="min-h-screen bg-slate-950">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(16,185,129,0.10),transparent_70%)]" />

      <header className="relative border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 grid place-items-center">
              <Radio className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-[15px] font-semibold leading-tight text-slate-100">
                Call Center Copilot
              </h1>
              <p className="text-[11px] text-slate-500">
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

            {inCall ? (
              <button
                type="button"
                onClick={endCall}
                disabled={ending}
                className="flex items-center gap-2 rounded-xl bg-red-500/90 hover:bg-red-500 px-3.5 py-2 text-sm font-medium text-white disabled:opacity-60"
              >
                <PhoneOff className="w-4 h-4" />
                {ending ? "A resumir…" : "Terminar e resumir"}
              </button>
            ) : (
              <button
                type="button"
                onClick={startCall}
                disabled={starting}
                className="flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-sm font-semibold text-emerald-950 disabled:opacity-60"
              >
                <PhoneCall className="w-4 h-4" />
                {starting ? "A preparar…" : "Iniciar chamada"}
              </button>
            )}
          </div>
        </div>
      </header>

      {!aiReady && (
        <div className="relative max-w-7xl mx-auto px-4 pt-3">
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
            A chave da IA (GEMINI_API_KEY) não está configurada — a transcrição, as sugestões
            e o resumo não vão funcionar.
          </p>
        </div>
      )}

      <main className="relative max-w-7xl mx-auto px-4 py-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <AudioSources
            active={active}
            level={level}
            startChannel={startChannel}
            stopChannel={stopChannel}
            hasCall={inCall}
            onStartCall={startCall}
          />
          <Transcript
            turns={shownTurns}
            onAddTurn={addTurn}
            disabled={!inCall}
            agentName={shownCall?.agent_name}
            customerName={shownCall?.customer_name}
          />
        </div>

        <aside className="space-y-4">
          {shownSummary ? (
            <Summary summary={shownSummary} call={shownCall} />
          ) : (
            <Suggestions
              data={suggestions}
              loading={suggesting}
              onRefresh={runSuggest}
              disabled={!inCall}
            />
          )}

          <History
            calls={history}
            activeId={shownCall?.id}
            onOpen={openHistory}
            onDelete={deleteCall}
          />

          {!inCall && !shownSummary && !viewing && (
            <p className="text-[11px] leading-relaxed text-slate-600 px-1">
              Dica: liga o microfone e, para ouvir o cliente, partilha o separador onde está
              a chamada com «partilhar áudio do separador» ligado. No fim, carrega em
              «Terminar e resumir».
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
