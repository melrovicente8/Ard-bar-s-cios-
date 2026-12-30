import React, { useEffect, useState } from "react";
import { Building2, ClipboardPaste, ScanLine } from "lucide-react";
import { api } from "../lib/api";

// Dados do cliente copiados da aplicação Nexus (nome, PN, morada).
// O Nexus é uma página interna: a app não a abre, por isso os dados são copiados
// lá e colados aqui — a IA separa o nome, o PN e a morada.
export default function CustomerInfo({ saved, onSave, busy, notify, getCapture }) {
  const [nome, setNome] = useState(saved.cliente_nome || "");
  const [pn, setPn] = useState(saved.cliente_pn || "");
  const [morada, setMorada] = useState(saved.cliente_morada || "");
  const [texto, setTexto] = useState("");
  const [mostrarTexto, setMostrarTexto] = useState(false);
  const [aColar, setAColar] = useState(false);

  useEffect(() => {
    setNome(saved.cliente_nome || "");
    setPn(saved.cliente_pn || "");
    setMorada(saved.cliente_morada || "");
  }, [saved.cliente_nome, saved.cliente_pn, saved.cliente_morada]);

  const guardar = () => {
    const payload = {
      cliente_nome: nome.trim(),
      cliente_pn: pn.trim(),
      cliente_morada: morada.trim(),
    };
    if (
      payload.cliente_nome === (saved.cliente_nome || "") &&
      payload.cliente_pn === (saved.cliente_pn || "") &&
      payload.cliente_morada === (saved.cliente_morada || "")
    ) {
      return;
    }
    onSave(payload);
  };

  const preencher = async (raw) => {
    const conteudo = (raw || "").trim();
    if (conteudo.length < 5) {
      notify?.("Copia primeiro a ficha do cliente no Nexus.", "error");
      return;
    }
    setAColar(true);
    try {
      const dados = await api.extrairCliente(conteudo);
      setNome(dados.cliente_nome || "");
      setPn(dados.cliente_pn || "");
      setMorada(dados.cliente_morada || "");
      setTexto("");
      setMostrarTexto(false);
      onSave(dados);
    } catch (err) {
      notify?.(err.message);
    } finally {
      setAColar(false);
    }
  };

  const colar = async () => {
    try {
      await preencher(await navigator.clipboard.readText());
    } catch {
      setMostrarTexto(true);
      notify?.("O navegador não deu acesso à área de transferência — cola o texto abaixo.", "error");
    }
  };

  const onEnter = (event) => {
    if (event.key === "Enter") event.currentTarget.blur();
  };

  // Tira uma fotografia ao separador partilhado e lê os dados do cliente nela.
  const fotograma = async (capture) => {
    const video = document.createElement("video");
    video.muted = true;
    video.srcObject = new MediaStream(capture.getVideoTracks());
    await video.play();
    await new Promise((resolve) => setTimeout(resolve, 500)); // deixa chegar a imagem
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    video.pause();
    video.srcObject = null;
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  };

  const lerEcra = async () => {
    const capture = getCapture?.("cliente");
    if (!capture?.getVideoTracks?.().length) {
      notify?.("Liga o auscultador e escolhe o separador do Nexus para a app o poder ler.", "error");
      return;
    }
    setAColar(true);
    try {
      const dados = await api.lerEcra(await fotograma(capture));
      const achou = dados.cliente_nome || dados.cliente_pn || dados.cliente_morada;
      if (!achou) {
        notify?.("Não encontrei o nome, PN ou morada na imagem. Tenta com o separador à vista.", "error");
        return;
      }
      setNome(dados.cliente_nome || "");
      setPn(dados.cliente_pn || "");
      setMorada(dados.cliente_morada || "");
      onSave(dados);
    } catch (err) {
      notify?.(err.message);
    } finally {
      setAColar(false);
    }
  };

  const campo =
    "mt-0.5 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[12px] text-slate-200 placeholder:text-slate-600 focus:border-emerald-500/40 focus:outline-none disabled:opacity-60";

  return (
    <div className="mt-2 pt-2 border-t border-slate-800/80">
      <div className="flex items-center gap-2 mb-2">
        <Building2 className="w-3.5 h-3.5 text-slate-400" />
        <h2 className="text-[12px] font-semibold text-slate-200">Cliente (Nexus)</h2>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={lerEcra}
            disabled={aColar || busy}
            title="Lê a imagem do separador partilhado e preenche o nome, o PN e a morada"
            className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700 disabled:opacity-40"
          >
            <ScanLine className="w-3 h-3" />
            {aColar ? "A ler…" : "Ler do ecrã"}
          </button>
          <button
            type="button"
            onClick={colar}
            disabled={aColar || busy}
            title="Copia a ficha do cliente no Nexus e carrega aqui"
            className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700 disabled:opacity-40"
          >
            <ClipboardPaste className="w-3 h-3" />
            Colar do Nexus
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <label className="min-w-[130px] flex-1">
          <span className="block text-[10px] uppercase tracking-wide text-slate-500">Nome</span>
          <input
            value={nome}
            onChange={(event) => setNome(event.target.value)}
            onBlur={guardar}
            onKeyDown={onEnter}
            placeholder="titular do contrato"
            disabled={busy}
            className={campo}
          />
        </label>
        <label className="min-w-[110px] flex-1">
          <span className="block text-[10px] uppercase tracking-wide text-slate-500">PN</span>
          <input
            value={pn}
            onChange={(event) => setPn(event.target.value)}
            onBlur={guardar}
            onKeyDown={onEnter}
            placeholder="PT…"
            disabled={busy}
            className={`${campo} font-mono`}
          />
        </label>
        <label className="min-w-[160px] flex-[2]">
          <span className="block text-[10px] uppercase tracking-wide text-slate-500">Morada</span>
          <input
            value={morada}
            onChange={(event) => setMorada(event.target.value)}
            onBlur={guardar}
            onKeyDown={onEnter}
            placeholder="morada do ponto de entrega"
            disabled={busy}
            className={campo}
          />
        </label>
      </div>

      {mostrarTexto ? (
        <div className="mt-2">
          <textarea
            value={texto}
            onChange={(event) => setTexto(event.target.value)}
            rows={3}
            placeholder="Cola aqui o texto copiado da página do cliente no Nexus…"
            className={`${campo} resize-y`}
          />
          <div className="mt-1 flex gap-2">
            <button
              type="button"
              onClick={() => preencher(texto)}
              disabled={aColar || !texto.trim()}
              className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
            >
              {aColar ? "A ler…" : "Extrair dados"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMostrarTexto(false);
                setTexto("");
              }}
              className="rounded-lg px-2 py-1 text-[11px] text-slate-400 hover:text-slate-200"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setMostrarTexto(true)}
          className="mt-1 text-[10px] text-slate-500 hover:text-slate-300"
        >
          ou colar o texto à mão
        </button>
      )}
    </div>
  );
}
