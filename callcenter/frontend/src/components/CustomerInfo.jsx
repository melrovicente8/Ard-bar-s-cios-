import React, { useEffect, useRef, useState } from "react";
import { Building2, ClipboardPaste, ScanLine } from "lucide-react";
import { api } from "../lib/api";
import { fotograma } from "../lib/ecra";
import { eAgente, guardarAgente, lerAgente } from "../lib/agente";

// Junta o que já está guardado com o que foi lido. Devolve null quando não há nada
// de novo. Um PN diferente significa outro cliente: aí os três campos são trocados.
function juntarDados(atual, dados) {
  // O nome do agente (cabeçalho do Nexus/Talkdesk) nunca é o nome do cliente.
  if (eAgente(dados.cliente_nome)) dados = { ...dados, cliente_nome: "" };
  // Uma sigla lida por engano («TT») não conta como nome já preenchido.
  const guardado = atual.cliente_nome || "";
  const nome = /^[A-ZÀ-Ú]{1,3}$/.test(guardado) ? "" : guardado;
  const pn = atual.cliente_pn || "";
  const morada = atual.cliente_morada || "";
  const outroCliente = Boolean(dados.cliente_pn) && Boolean(pn) && dados.cliente_pn !== pn;
  const novo = {
    cliente_nome: nome && !outroCliente ? nome : dados.cliente_nome || nome,
    cliente_pn: pn && !outroCliente ? pn : dados.cliente_pn || pn,
    cliente_morada: morada && !outroCliente ? morada : dados.cliente_morada || morada,
  };
  if (
    novo.cliente_nome === nome &&
    novo.cliente_pn === pn &&
    novo.cliente_morada === morada
  ) {
    return null;
  }
  return novo;
}

// Dados do cliente copiados da aplicação Nexus (nome, PN, morada).
// O Nexus é uma página interna: a app não a abre, por isso os dados são copiados
// lá e colados aqui — a IA separa o nome, o PN e a morada.
export default function CustomerInfo({
  saved,
  onSave,
  onNumero,
  onIdChamada,
  busy,
  notify,
  getCapture,
}) {
  const [nome, setNome] = useState(saved.cliente_nome || "");
  const [pn, setPn] = useState(saved.cliente_pn || "");
  const [morada, setMorada] = useState(saved.cliente_morada || "");
  const [texto, setTexto] = useState("");
  const [mostrarTexto, setMostrarTexto] = useState(false);
  const [aColar, setAColar] = useState(false);
  const [estado, setEstado] = useState(""); // "" | "a-ler" | "lido"
  const [agente, setAgente] = useState(lerAgente());
  const savedRef = useRef(saved);
  const ocupadoRef = useRef(false);
  const numeroRef = useRef(onNumero);
  const idRef = useRef(onIdChamada);

  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);

  useEffect(() => {
    numeroRef.current = onNumero;
  }, [onNumero]);

  useEffect(() => {
    idRef.current = onIdChamada;
  }, [onIdChamada]);

  useEffect(() => {
    ocupadoRef.current = aColar || busy;
  }, [aColar, busy]);

  useEffect(() => {
    setNome(saved.cliente_nome || "");
    setPn(saved.cliente_pn || "");
    setMorada(saved.cliente_morada || "");
  }, [saved.cliente_nome, saved.cliente_pn, saved.cliente_morada]);

  // O separador do Nexus fica associado: enquanto estiver partilhado, a app lê-o
  // sozinha e preenche o nome, o PN e a morada sem ser preciso carregar em nada.
  useEffect(() => {
    let parado = false;
    let ocupadoAte = 0;
    const passo = async () => {
      if (parado || Date.now() < ocupadoAte || ocupadoRef.current) return;
      const capture = getCapture?.("cliente");
      if (!capture?.getVideoTracks?.().length) return; // auscultador desligado: espera por ele
      // Um pedido pendente não pode parar as leituras seguintes.
      ocupadoAte = Date.now() + 20000;
      setEstado("a-ler");
      try {
        const imagem = await fotograma(capture);
        // As regras primeiro; a IA só entra quando elas não chegam (ver a API).
        const dados = imagem ? await api.lerEcra(imagem) : null;
        // O número e o ID da chamada estão na app da Talkdesk, no mesmo ecrã.
        if (dados?.numero_contacto) numeroRef.current?.(dados.numero_contacto);
        if (dados?.talkdesk_call_id) idRef.current?.(dados.talkdesk_call_id);
        const novo = dados ? juntarDados(savedRef.current || {}, dados) : null;
        if (novo) {
          setNome(novo.cliente_nome);
          setPn(novo.cliente_pn);
          setMorada(novo.cliente_morada);
          onSave(novo);
          setEstado("lido");
        } else {
          setEstado("");
        }
      } catch {
        setEstado(""); // sem texto no ecrã ou OCR indisponível: tenta mais tarde
      }
    };
    const timer = setInterval(passo, 12000);
    passo();
    return () => {
      parado = true;
      clearInterval(timer);
    };
  }, [getCapture, onSave]);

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
      const lidos = await api.extrairCliente(conteudo);
      // O texto copiado traz o cabeçalho do Nexus: o nome do agente não é o do cliente.
      const dados = eAgente(lidos.cliente_nome) ? { ...lidos, cliente_nome: "" } : lidos;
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

  const lerEcra = async () => {
    const capture = getCapture?.("cliente");
    if (!capture?.getVideoTracks?.().length) {
      notify?.(
        "Liga o auscultador e partilha o ecrã (Nexus, EDP Contact, bloco de notas e Talkdesk) para a app o poder ler.",
        "error"
      );
      return;
    }
    setAColar(true);
    try {
      const imagem = await fotograma(capture);
      if (!imagem) {
        notify?.("Ainda não consigo ver o separador partilhado — tenta outra vez.", "error");
        return;
      }
      const lidos = await api.lerEcra(imagem, 1);
      const dados = eAgente(lidos.cliente_nome) ? { ...lidos, cliente_nome: "" } : lidos;
      if (dados.numero_contacto) numeroRef.current?.(dados.numero_contacto);
      if (dados.talkdesk_call_id) idRef.current?.(dados.talkdesk_call_id);
      const achou =
        dados.cliente_nome ||
        dados.cliente_pn ||
        dados.cliente_morada ||
        dados.numero_contacto ||
        dados.talkdesk_call_id;
      if (!achou) {
        notify?.("Não encontrei o nome, PN, morada nem o número na imagem. Tenta com o ecrã à vista.", "error");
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
        <h2 className="text-[12px] font-semibold text-slate-200">Cliente (Nexus / EDP)</h2>
        <span className="text-[10px] text-slate-500">
          {estado === "a-ler" ? "a ler o separador…" : estado === "lido" ? "lido do separador" : ""}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={lerEcra}
            disabled={aColar || busy}
            title="Lê a imagem do separador partilhado (Nexus ou EDP Contact, bloco de notas e Talkdesk) e preenche o nome, o PN, a morada e o número"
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
          <span className="block text-[10px] uppercase tracking-wide text-slate-500">
            PN (N.º P. N.)
          </span>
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

      <label className="mt-1.5 flex items-center gap-2">
        <span className="text-[10px] uppercase tracking-wide text-slate-500">Agente (eu)</span>
        <input
          value={agente}
          onChange={(event) => {
            setAgente(event.target.value);
            guardarAgente(event.target.value);
          }}
          placeholder="o teu nome — nunca conta como cliente"
          className="w-[220px] rounded-lg border border-slate-800 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300 placeholder:text-slate-600 focus:border-emerald-500/40 focus:outline-none"
        />
      </label>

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
