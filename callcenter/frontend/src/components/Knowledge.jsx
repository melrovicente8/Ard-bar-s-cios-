import React, { useState } from "react";
import { BookOpen, Search } from "lucide-react";
import { api } from "../lib/api";

// Pesquisa na bibliografia de atendimento (procedimentos, valores, encaminhamentos).
export default function Knowledge() {
  const [query, setQuery] = useState("");
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const run = async (event) => {
    event.preventDefault();
    const value = query.trim();
    if (!value || loading) return;
    setLoading(true);
    try {
      const data = await api.searchKnowledge(value);
      setSections(data.secoes || []);
      setSearched(true);
    } catch {
      setSections([]);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
      <div className="flex items-center gap-2 mb-2">
        <BookOpen className="w-4 h-4 text-sky-400" />
        <h2 className="text-sm font-semibold text-slate-200">Bibliografia</h2>
      </div>

      <form onSubmit={run} className="flex gap-1.5">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Procurar: selagem, compensação, POPR…"
          className="flex-1 min-w-0 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-[12px] placeholder:text-slate-600 focus:outline-none focus:border-sky-500/50"
        />
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 px-2.5 text-slate-200"
          aria-label="Procurar na bibliografia"
        >
          <Search className="w-3.5 h-3.5" />
        </button>
      </form>

      {searched && sections.length === 0 && (
        <p className="mt-2 text-[11px] text-slate-500">Nada encontrado nesta bibliografia.</p>
      )}

      {sections.length > 0 && (
        <ul className="mt-2 space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
          {sections.map((section, index) => (
            <li key={index} className="rounded-lg border border-slate-800 bg-slate-950/50 px-2.5 py-2">
              <p className="text-[11px] font-semibold text-sky-300">{section.titulo}</p>
              {section.texto && (
                <p className="mt-1 text-[11px] leading-snug text-slate-300 whitespace-pre-line">
                  {section.texto}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
