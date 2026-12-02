import React, { useState } from "react";
import { Plus, Trash } from "@phosphor-icons/react";

/**
 * 🏆 Editores das secções do arquivo do clube (só direção).
 * Recebe o `draft` do ClubArchive e altera-o com setDraft.
 */

const inputCls = "w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/40";
const labelCls = "text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500";

function Field({ label, value, onChange, placeholder, textarea = false, rows = 2 }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {textarea ? (
        <textarea value={value || ""} onChange={(e) => onChange(e.target.value)} rows={rows} placeholder={placeholder} className={`${inputCls} mt-1`} />
      ) : (
        <input value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={`${inputCls} mt-1`} />
      )}
    </label>
  );
}

function RemoveBtn({ onClick, label = "Remover" }) {
  return (
    <button type="button" onClick={onClick} className="text-rose-400 hover:text-rose-300 text-[11px] font-bold flex items-center gap-1">
      <Trash size={12} /> {label}
    </button>
  );
}

function AddBtn({ onClick, children }) {
  return (
    <button type="button" onClick={onClick} className="text-xs font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1.5">
      <Plus size={12} weight="bold" /> {children}
    </button>
  );
}

const rowsOf = (obj, key) => (Array.isArray(obj?.[key]) ? obj[key] : []);

function IdentidadeEditor({ draft, setDraft }) {
  const identity = draft.identity || {};
  const setIdentity = (patch) => setDraft((d) => ({ ...d, identity: { ...(d.identity || {}), ...patch } }));
  const setList = (key, rows) => setDraft((d) => ({ ...d, [key]: rows }));
  const setRow = (key, i, field, value) => {
    const rows = [...rowsOf(draft, key)];
    rows[i] = { ...rows[i], [field]: value };
    setList(key, rows);
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Field label="Nome" value={identity.name} onChange={(v) => setIdentity({ name: v })} />
        <Field label="Nome curto" value={identity.short_name} onChange={(v) => setIdentity({ short_name: v })} />
        <Field label="Nome anterior" value={identity.former_name} onChange={(v) => setIdentity({ former_name: v })} />
        <Field label="NIF" value={identity.nif} onChange={(v) => setIdentity({ nif: v })} />
        <Field label="Fundação" value={identity.founded} onChange={(v) => setIdentity({ founded: v })} />
        <Field label="Morada da sede" value={identity.address} onChange={(v) => setIdentity({ address: v })} />
      </div>
      <Field label="Objetivo / estatutos" textarea rows={4} value={identity.purpose} onChange={(v) => setIdentity({ purpose: v })} />

      <div>
        <div className={`${labelCls} mb-1`}>Dados de identidade</div>
        <div className="space-y-1.5">
          {rowsOf(identity, "facts").map((f, i) => (
            <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-1.5 items-end">
              <Field label="Campo" value={f.label} onChange={(v) => {
                const facts = rowsOf(identity, "facts").map((x, j) => (j === i ? { ...x, label: v } : x));
                setIdentity({ facts });
              }} />
              <Field label="Valor" value={f.value} onChange={(v) => {
                const facts = rowsOf(identity, "facts").map((x, j) => (j === i ? { ...x, value: v } : x));
                setIdentity({ facts });
              }} />
              <RemoveBtn onClick={() => setIdentity({ facts: rowsOf(identity, "facts").filter((_, j) => j !== i) })} />
            </div>
          ))}
        </div>
        <AddBtn onClick={() => setIdentity({ facts: [...rowsOf(identity, "facts"), { label: "", value: "" }] })}>Adicionar dado</AddBtn>
      </div>

      <div>
        <div className={`${labelCls} mb-1`}>Apoios institucionais</div>
        <div className="space-y-2">
          {rowsOf(draft, "institutional").map((it, i) => (
            <div key={i} className="rounded-lg border border-slate-800 p-2 space-y-1.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <Field label="Título" value={it.title} onChange={(v) => setRow("institutional", i, "title", v)} />
                <Field label="Data" value={it.date} onChange={(v) => setRow("institutional", i, "date", v)} />
              </div>
              <Field label="Detalhe" textarea value={it.detail} onChange={(v) => setRow("institutional", i, "detail", v)} />
              <RemoveBtn onClick={() => setList("institutional", rowsOf(draft, "institutional").filter((_, j) => j !== i))} />
            </div>
          ))}
        </div>
        <AddBtn onClick={() => setList("institutional", [...rowsOf(draft, "institutional"), { title: "", date: "", detail: "" }])}>Adicionar apoio</AddBtn>
      </div>

      <div>
        <div className={`${labelCls} mb-1`}>Património e infraestruturas</div>
        <div className="space-y-2">
          {rowsOf(draft, "heritage").map((it, i) => (
            <div key={i} className="rounded-lg border border-slate-800 p-2 space-y-1.5">
              <div className="grid grid-cols-[70px_1fr] gap-1.5">
                <Field label="Emoji" value={it.emoji} onChange={(v) => setRow("heritage", i, "emoji", v)} />
                <Field label="Título" value={it.title} onChange={(v) => setRow("heritage", i, "title", v)} />
              </div>
              <Field label="Detalhe" textarea value={it.detail} onChange={(v) => setRow("heritage", i, "detail", v)} />
              <RemoveBtn onClick={() => setList("heritage", rowsOf(draft, "heritage").filter((_, j) => j !== i))} />
            </div>
          ))}
        </div>
        <AddBtn onClick={() => setList("heritage", [...rowsOf(draft, "heritage"), { emoji: "🏟️", title: "", detail: "" }])}>Adicionar património</AddBtn>
      </div>
    </div>
  );
}

function CronologiaEditor({ draft, setDraft }) {
  const rows = rowsOf(draft, "timeline");
  const setRows = (next) => setDraft((d) => ({ ...d, timeline: next }));
  return (
    <div className="space-y-2">
      {rows.map((it, i) => (
        <div key={i} className="grid grid-cols-1 sm:grid-cols-[150px_1fr_auto] gap-1.5 items-end">
          <Field label="Data" value={it.date} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, date: v } : x)))} />
          <Field label="Acontecimento" value={it.event} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, event: v } : x)))} />
          <RemoveBtn onClick={() => setRows(rows.filter((_, j) => j !== i))} />
        </div>
      ))}
      <AddBtn onClick={() => setRows([...rows, { date: "", event: "" }])}>Adicionar entrada na cronologia</AddBtn>
    </div>
  );
}

function PlanteisEditor({ draft, setDraft }) {
  const seasons = rowsOf(draft, "squads");
  const [idx, setIdx] = useState(Math.max(seasons.length - 1, 0));
  const season = seasons[Math.min(idx, seasons.length - 1)];
  const setSeasons = (next) => setDraft((d) => ({ ...d, squads: next }));
  const patch = (p) => setSeasons(seasons.map((s, i) => (i === idx ? { ...s, ...p } : s)));

  if (!season) {
    return <AddBtn onClick={() => { setSeasons([{ season: "", president: "", coach: "", staff: [], groups: [] }]); setIdx(0); }}>Adicionar primeira época</AddBtn>;
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {seasons.map((s, i) => (
          <button key={i} type="button" onClick={() => setIdx(i)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${i === idx ? "bg-amber-500/20 border-amber-500/50 text-amber-200" : "bg-slate-950/60 border-slate-800 text-slate-400"}`}>
            {s.season || "Sem época"}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
        <Field label="Época" value={season.season} onChange={(v) => patch({ season: v })} />
        <Field label="Presidente" value={season.president} onChange={(v) => patch({ president: v })} />
        <Field label="Treinador" value={season.coach} onChange={(v) => patch({ coach: v })} />
      </div>
      <Field label="Equipa técnica / direção (separado por ·)" value={(season.staff || []).join(" · ")} onChange={(v) => patch({ staff: v.split("·").map((s) => s.trim()).filter(Boolean) })} />
      <div className="space-y-2">
        {rowsOf(season, "groups").map((g, i) => (
          <div key={i} className="rounded-lg border border-slate-800 p-2 space-y-1.5">
            <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-1.5">
              <Field label="Posição / grupo" value={g.role} onChange={(v) => patch({ groups: rowsOf(season, "groups").map((x, j) => (j === i ? { ...x, role: v } : x)) })} />
              <Field label="Jogadores (separados por vírgula)" value={(g.players || []).join(", ")} onChange={(v) => patch({ groups: rowsOf(season, "groups").map((x, j) => (j === i ? { ...x, players: v.split(",").map((p) => p.trim()).filter(Boolean) } : x)) })} />
            </div>
            <RemoveBtn onClick={() => patch({ groups: rowsOf(season, "groups").filter((_, j) => j !== i) })} />
          </div>
        ))}
        <AddBtn onClick={() => patch({ groups: [...rowsOf(season, "groups"), { role: "", players: [] }] })}>Adicionar grupo de jogadores</AddBtn>
      </div>
      <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-slate-800">
        <AddBtn onClick={() => { setSeasons([...seasons, { season: "", president: "", coach: "", staff: [], groups: [] }]); setIdx(seasons.length); }}>Adicionar época</AddBtn>
        <RemoveBtn label="Remover esta época" onClick={() => { setSeasons(seasons.filter((_, j) => j !== idx)); setIdx(Math.max(idx - 1, 0)); }} />
      </div>
    </div>
  );
}

function ResultadosEditor({ draft, setDraft }) {
  const seasons = rowsOf(draft, "results");
  const [idx, setIdx] = useState(Math.max(seasons.length - 1, 0));
  const season = seasons[Math.min(idx, seasons.length - 1)];
  const setSeasons = (next) => setDraft((d) => ({ ...d, results: next }));
  const patch = (p) => setSeasons(seasons.map((s, i) => (i === idx ? { ...s, ...p } : s)));

  if (!season) {
    return <AddBtn onClick={() => { setSeasons([{ season: "", summary: "", matches: [] }]); setIdx(0); }}>Adicionar primeira época de resultados</AddBtn>;
  }
  const matches = rowsOf(season, "matches");
  const setMatch = (i, field, value) => patch({ matches: matches.map((m, j) => (j === i ? { ...m, [field]: value } : m)) });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {seasons.map((s, i) => (
          <button key={i} type="button" onClick={() => setIdx(i)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${i === idx ? "bg-amber-500/20 border-amber-500/50 text-amber-200" : "bg-slate-950/60 border-slate-800 text-slate-400"}`}>
            {s.season || "Sem época"}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        <Field label="Época" value={season.season} onChange={(v) => patch({ season: v })} />
        <Field label="Resumo" value={season.summary} onChange={(v) => patch({ summary: v })} />
      </div>
      <div className="space-y-1.5">
        {matches.map((m, i) => (
          <div key={i} className="grid grid-cols-2 sm:grid-cols-[80px_70px_1fr_80px_70px_auto] gap-1.5 items-end rounded-lg border border-slate-800 p-2">
            <Field label="Jornada" value={m.round} onChange={(v) => setMatch(i, "round", v)} />
            <label className="block">
              <span className={labelCls}>Casa/Fora</span>
              <select value={m.venue || "C"} onChange={(e) => setMatch(i, "venue", e.target.value)} className={`${inputCls} mt-1`}>
                <option value="C">Casa</option>
                <option value="F">Fora</option>
              </select>
            </label>
            <Field label="Adversário" value={m.opponent} onChange={(v) => setMatch(i, "opponent", v)} />
            <Field label="Resultado" value={m.score} onChange={(v) => setMatch(i, "score", v)} />
            <label className="block">
              <span className={labelCls}>V/E/D</span>
              <select value={m.result || "V"} onChange={(e) => setMatch(i, "result", e.target.value)} className={`${inputCls} mt-1`}>
                <option value="V">Vitória</option>
                <option value="E">Empate</option>
                <option value="D">Derrota</option>
              </select>
            </label>
            <RemoveBtn onClick={() => patch({ matches: matches.filter((_, j) => j !== i) })} />
          </div>
        ))}
      </div>
      <AddBtn onClick={() => patch({ matches: [...matches, { round: "", venue: "C", opponent: "", score: "", result: "V" }] })}>Adicionar jogo</AddBtn>
      <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-slate-800">
        <AddBtn onClick={() => { setSeasons([...seasons, { season: "", summary: "", matches: [] }]); setIdx(seasons.length); }}>Adicionar época</AddBtn>
        <RemoveBtn label="Remover esta época" onClick={() => { setSeasons(seasons.filter((_, j) => j !== idx)); setIdx(Math.max(idx - 1, 0)); }} />
      </div>
    </div>
  );
}

function TradicoesEditor({ draft, setDraft }) {
  const rows = rowsOf(draft, "traditions");
  const setRows = (next) => setDraft((d) => ({ ...d, traditions: next }));
  return (
    <div className="space-y-2">
      {rows.map((t, i) => (
        <div key={i} className="rounded-lg border border-slate-800 p-2 space-y-1.5">
          <div className="grid grid-cols-[70px_1fr] gap-1.5">
            <Field label="Emoji" value={t.emoji} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, emoji: v } : x)))} />
            <Field label="Título" value={t.title} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, title: v } : x)))} />
          </div>
          <Field label="Descrição" textarea value={t.detail} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, detail: v } : x)))} />
          <RemoveBtn onClick={() => setRows(rows.filter((_, j) => j !== i))} />
        </div>
      ))}
      <AddBtn onClick={() => setRows([...rows, { emoji: "🎉", title: "", detail: "" }])}>Adicionar tradição</AddBtn>
    </div>
  );
}

export default function ClubArchiveSectionEditor({ section, draft, setDraft }) {
  if (!draft) return null;
  if (section === "identidade") return <IdentidadeEditor draft={draft} setDraft={setDraft} />;
  if (section === "cronologia") return <CronologiaEditor draft={draft} setDraft={setDraft} />;
  if (section === "planteis") return <PlanteisEditor draft={draft} setDraft={setDraft} />;
  if (section === "resultados") return <ResultadosEditor draft={draft} setDraft={setDraft} />;
  if (section === "tradicoes") return <TradicoesEditor draft={draft} setDraft={setDraft} />;
  return null;
}


