import React, { useEffect, useState } from "react";
import { Eye, EyeOff, PhoneIncoming, ScanLine } from "lucide-react";
import { mascararNumero } from "../lib/numero";
import { api } from "../lib/api";
import { fotograma } from "../lib/ecra";

// Identificação da chamada: número por onde entra a chamada e ID da Talkdesk.
// O número fica registado na ficha mascarado; aqui pode ver-se por inteiro.
export default function CallIdentity({ saved, onSave, busy, getCapture, notify }) {
  const [numero, setNumero] = useState(saved.numero_contacto || "");
  const [talkdeskId, setTalkdeskId] = useState(saved.talkdesk_call_id || "");
  const [show, setShow] = useState(false);
  const [aLer, setALer] = useState(false);

  // Lê o número de quem liga e o ID da chamada na app da Talkdesk, a partir da
  // imagem do ecrã partilhado. A IA é usada sempre: é ela que separa os dois.
  const lerEcra = async () => {
    const capture = getCapture?.("cliente");
    if (!capture?.getVideoTracks?.().length) {
      notify?.("Liga o auscultador e escolhe o ecrã (ou a janela) onde está a Talkdesk.", "error");
      return;
    }
    setALer(true);
    try {
      const imagem = await fotograma(capture);
      if (!imagem) {
        notify?.("Ainda não consigo ver o que está partilhado — tenta outra vez.", "error");
        return;
      }
      const dados = await api.lerEcra(imagem, 1);
      const numeroLido = dados.numero_contacto || "";
      const idLido = dados.talkdesk_call_id || "";
      if (!numeroLido && !idLido) {
        notify?.(
          "Não encontrei o número nem o ID da chamada. Mostra a chamada da Talkdesk no ecrã partilhado.",
          "error",
        );
        return;
      }
      if (numeroLido) setNumero(numeroLido);
      if (idLido) setTalkdeskId(idLido);
      onSave({
        numero_contacto: numeroLido || numero.trim(),
        talkdesk_call_id: idLido || talkdeskId.trim(),
      });
    } catch (err) {
      notify?.(err.message);
    } finally {
      setALer(false);
    }
  };

  useEffect(() => {
    setNumero(saved.numero_contacto || "");
    setTalkdeskId(saved.talkdesk_call_id || "");
    setShow(false);
  }, [saved.numero_contacto, saved.talkdesk_call_id]);

  const guardar = () => {
    const payload = {
      numero_contacto: numero.trim(),
      talkdesk_call_id: talkdeskId.trim(),
    };
    if (
      payload.numero_contacto === (saved.numero_contacto || "") &&
      payload.talkdesk_call_id === (saved.talkdesk_call_id || "")
    ) {
      return;
    }
    onSave(payload);
  };

  const onEnter = (event) => {
    if (event.key === "Enter") event.currentTarget.blur();
  };

  const alterado =
    numero.trim() !== (saved.numero_contacto || "") ||
    talkdeskId.trim() !== (saved.talkdesk_call_id || "");

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <PhoneIncoming className="w-3.5 h-3.5 text-slate-400" />
        <h2 className="text-[12px] font-semibold text-slate-200">Identificação da chamada</h2>
        {saved.numero_contacto && (
          <span className="ml-auto flex items-center gap-1 font-mono text-[11px] text-slate-300">
            {show ? saved.numero_contacto : mascararNumero(saved.numero_contacto)}
            <button
              type="button"
              onClick={() => setShow((value) => !value)}
              title={show ? "Esconder o número" : "Ver o número completo"}
              aria-label={show ? "Esconder o número" : "Ver o número completo"}
              className="rounded p-0.5 text-slate-500 hover:text-slate-200"
            >
              {show ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            </button>
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <label className="min-w-[130px] flex-1">
          <span className="block text-[10px] uppercase tracking-wide text-slate-500">
            Nº de contacto
          </span>
          <input
            value={numero}
            onChange={(event) => setNumero(event.target.value)}
            onBlur={guardar}
            onKeyDown={onEnter}
            placeholder="912 345 678"
            inputMode="tel"
            disabled={busy}
            className="mt-0.5 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[12px] text-slate-200 placeholder:text-slate-600 focus:border-emerald-500/40 focus:outline-none disabled:opacity-60"
          />
        </label>
        <label className="min-w-[120px] flex-1">
          <span className="block text-[10px] uppercase tracking-wide text-slate-500">
            ID chamada (Talkdesk)
          </span>
          <input
            value={talkdeskId}
            onChange={(event) => setTalkdeskId(event.target.value)}
            onBlur={guardar}
            onKeyDown={onEnter}
            placeholder="id da chamada"
            disabled={busy}
            className="mt-0.5 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[12px] text-slate-200 placeholder:text-slate-600 focus:border-emerald-500/40 focus:outline-none disabled:opacity-60"
          />
        </label>
        <button
          type="button"
          onClick={lerEcra}
          disabled={aLer || busy}
          title="Lê o número de quem liga e o ID da chamada na Talkdesk, a partir do ecrã partilhado"
          className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-700 disabled:opacity-40"
        >
          <ScanLine className="w-3 h-3" />
          {aLer ? "A ler…" : "Ler do ecrã"}
        </button>
        <button
          type="button"
          onClick={guardar}
          disabled={!alterado || busy}
          className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-700 disabled:opacity-40"
        >
          {busy ? "A guardar…" : "Guardar"}
        </button>
      </div>
    </div>
  );
}
