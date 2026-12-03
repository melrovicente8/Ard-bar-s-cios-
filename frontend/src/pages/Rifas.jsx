import React, { useEffect, useState } from "react";
import api, { euro, formatApiErrorDetail, API } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import { Ticket, Plus, Trophy, VideoCamera, Trash, X, SpinnerGap, PencilSimple } from "@phosphor-icons/react";
import RaffleSellModal from "../components/RaffleSellModal";
import RaffleDraw from "../components/RaffleDraw";

const EMPTY = {
  name: "",
  prize: "",
  prize_image: null,
  total_numbers: 50,
  price: 1,
  points_price: 0,
  draw_mode: "manual",
  note: "",
};

export default function Rifas({ embedded = false }) {
  const { user } = useAuth();
  const canManage = ["admin", "tesoureiro", "presidente"].includes(user?.role);
  const [raffles, setRaffles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [selling, setSelling] = useState(null);
  const [drawing, setDrawing] = useState(null);
  const [videoOf, setVideoOf] = useState(null);

  const load = () => {
    api.get("/raffles")
      .then(({ data }) => setRaffles(data || []))
      .catch(() => setRaffles([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const uploadImage = (file) => {
    if (!file) return;
    if (file.size > 1_800_000) {
      toast.error("Fotografia demasiado grande (máx. 1,8 MB)");
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => setForm((f) => ({ ...f, prize_image: reader.result }));
    reader.readAsDataURL(file);
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        ...form,
        total_numbers: Number(form.total_numbers),
        price: Number(form.price),
        points_price: Number(form.points_price) || 0,
      };
      if (editing) {
        await api.put(`/raffles/${editing.id}`, payload);
        toast.success("Rifa atualizada");
      } else {
        await api.post("/raffles", payload);
        toast.success("Rifa lançada — os sócios já foram avisados");
      }
      setForm(null);
      setEditing(null);
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (r) => {
    setEditing(r);
    setForm({
      name: r.name || "",
      prize: r.prize || "",
      prize_image: r.prize_image || null,
      total_numbers: r.total_numbers,
      price: r.price,
      points_price: r.points_price || 0,
      draw_mode: r.draw_mode || "manual",
      note: r.note || "",
    });
  };

  const closeForm = () => { setForm(null); setEditing(null); };

  const toggleActive = async (r) => {
    const next = r.active === false;
    try {
      await api.put(`/raffles/${r.id}`, { active: next });
      toast.success(next ? "Rifa reativada — já se vende números" : "Rifa pausada — venda de números desativada");
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const remove = async (r) => {
    const msg = r.sold_count > 0
      ? `Apagar definitivamente a rifa «${r.name}»?\n\nTem ${r.sold_count} número(s) vendido(s). As vendas já lançadas ficam nas Transações (com o seu nº de transação) e no Audit Log, mas a rifa e a grelha desaparecem.`
      : `Apagar definitivamente a rifa «${r.name}»?`;
    if (!window.confirm(msg)) return;
    try {
      await api.delete(`/raffles/${r.id}`);
      toast.success("Rifa apagada");
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  return (
    <div className={embedded ? "animate-in" : "p-6 md:p-8 animate-in"} data-testid="rifas-page">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-6">
        {!embedded && (
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.25em] text-slate-500">Sorteios instantâneos</div>
            <h1 className="font-outfit text-3xl sm:text-4xl font-bold tracking-tight mt-1 flex items-center gap-3">
              <Ticket size={32} weight="duotone" className="text-amber-400" /> Rifas &amp; Sorteios
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Lança uma rifa, vende números ao balcão e sorteia com animação gravada para os sócios verem.
            </p>
          </div>
        )}
        {canManage && (
          <button
            data-testid="raffle-new"
            onClick={() => { setEditing(null); setForm({ ...EMPTY }); }}
            className={`px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold flex items-center gap-1.5 ${embedded ? "ml-auto" : ""}`}
          >
            <Plus size={15} weight="bold" /> Nova rifa
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-10 text-center text-slate-500 flex items-center justify-center gap-2">
          <SpinnerGap size={16} className="animate-spin" /> A carregar rifas…
        </div>
      ) : raffles.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-slate-800 rounded-2xl text-slate-500" data-testid="raffle-empty">
          <Ticket size={40} className="mx-auto text-slate-700 mb-3" weight="duotone" />
          Ainda não há rifas. {canManage ? "Cria a primeira com «Nova rifa»." : ""}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="raffle-list">
          {raffles.map((r) => {
            const pct = r.total_numbers ? Math.round((r.sold_count / r.total_numbers) * 100) : 0;
            return (
              <div key={r.id} data-testid={`raffle-card-${r.id}`} className="bg-slate-900/50 border border-slate-800 rounded-xl p-4 flex gap-4">
                {r.prize_image ? (
                  <img src={r.prize_image} alt={r.prize || r.name} className="h-24 w-24 rounded-lg object-cover border border-slate-800 shrink-0" />
                ) : (
                  <div className="h-24 w-24 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                    <Ticket size={32} weight="duotone" className="text-amber-400" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-outfit font-bold text-lg text-amber-200 truncate">{r.name}</div>
                      <div className="text-[12px] text-slate-400 truncate">{r.prize || "Prémio a anunciar"}</div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                      r.status !== "open"
                        ? "bg-slate-800 text-slate-400 border-slate-700"
                        : r.active === false
                          ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                          : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    }`}>
                      {r.status !== "open" ? "Sorteada" : r.active === false ? "Pausada" : "Aberta"}
                    </span>
                  </div>

                  <div className="mt-2 text-[11px] text-slate-400 flex flex-wrap gap-x-3">
                    <span>{euro(r.price)}/nº</span>
                    {r.points_price > 0 && <span>{r.points_price} pontos</span>}
                    <span>{r.draw_mode === "auto" ? "Sorteio automático" : "Sorteio manual"}</span>
                  </div>

                  <div className="mt-2">
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1">
                      {r.sold_count}/{r.total_numbers} vendidos · {r.available_count} livres
                    </div>
                  </div>

                  {r.winner && (
                    <div className="mt-2 text-[11px] text-emerald-300 flex items-center gap-1">
                      <Trophy size={12} weight="fill" /> nº {r.winner.number} · {r.winner.display}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    {canManage && (
                      <button
                        data-testid={`raffle-edit-${r.id}`}
                        onClick={() => openEdit(r)}
                        title="Editar dados da rifa (corrigir ou mudar preço)"
                        className="px-2 py-1.5 rounded-md bg-slate-800 text-slate-300 hover:text-amber-300"
                      >
                        <PencilSimple size={12} weight="bold" />
                      </button>
                    )}
                    {r.status === "open" && r.active !== false && (
                      <button
                        data-testid={`raffle-sell-${r.id}`}
                        onClick={() => setSelling(r)}
                        className="px-3 py-1.5 rounded-md bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 text-xs font-bold"
                      >
                        Vender números
                      </button>
                    )}
                    {r.status === "open" && canManage && (
                      <button
                        data-testid={`raffle-toggle-${r.id}`}
                        onClick={() => toggleActive(r)}
                        title={r.active === false ? "Voltar a vender números" : "Suspender a venda de números sem sortear"}
                        className={`px-3 py-1.5 rounded-md text-xs font-bold ${
                          r.active === false
                            ? "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                            : "bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                        }`}
                      >
                        {r.active === false ? "Reativar" : "Pausar"}
                      </button>
                    )}
                    {r.status === "open" && r.sold_count > 0 && (
                      <button
                        data-testid={`raffle-draw-${r.id}`}
                        onClick={() => setDrawing(r)}
                        className="px-3 py-1.5 rounded-md bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 text-xs font-bold flex items-center gap-1"
                      >
                        <Trophy size={12} weight="fill" /> Sortear agora
                      </button>
                    )}
                    {r.has_video && (
                      <button
                        data-testid={`raffle-video-${r.id}`}
                        onClick={() => setVideoOf(r)}
                        className="px-3 py-1.5 rounded-md bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 text-xs font-bold flex items-center gap-1"
                      >
                        <VideoCamera size={12} weight="fill" /> Vídeo
                      </button>
                    )}
                    {user?.role === "admin" && (
                      <button
                        data-testid={`raffle-delete-${r.id}`}
                        onClick={() => remove(r)}
                        title="Apagar rifa definitivamente"
                        className="px-2 py-1.5 rounded-md bg-slate-800 text-slate-400 hover:text-rose-300"
                      >
                        <Trash size={12} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Criar rifa */}
      {form && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4" onClick={closeForm} data-testid="raffle-create-modal">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-outfit text-xl font-bold text-amber-200">{editing ? "Editar rifa" : "Nova rifa"}</h3>
              <button onClick={closeForm} className="p-1.5 rounded bg-slate-800 text-slate-400"><X size={16} weight="bold" /></button>
            </div>
            <div className="space-y-3">
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Nome</span>
                <input data-testid="raffle-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Cabaz de Natal ARDN" className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white" />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Prémio</span>
                <input data-testid="raffle-prize" value={form.prize} onChange={(e) => setForm({ ...form, prize: e.target.value })} placeholder="Presunto Serrano" className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Nº de números</span>
                  <input data-testid="raffle-total" type="number" min={2} max={500} value={form.total_numbers} onChange={(e) => setForm({ ...form, total_numbers: e.target.value })} className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white" />
                  {editing && editing.sold_count > 0 && (
                    <span className="text-[10px] text-slate-500">Já vendidos {editing.sold_count} — não podes ficar com menos</span>
                  )}
                </label>
                <label className="block">
                  <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Preço por número (€)</span>
                  <input data-testid="raffle-price" type="number" min={0} step="0.5" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Preço em pontos (0 = não)</span>
                  <input data-testid="raffle-points" type="number" min={0} value={form.points_price} onChange={(e) => setForm({ ...form, points_price: e.target.value })} className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white" />
                </label>
                <label className="block">
                  <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Fecho</span>
                  <select data-testid="raffle-draw-mode" value={form.draw_mode} onChange={(e) => setForm({ ...form, draw_mode: e.target.value })} className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white">
                    <option value="manual">Manual</option>
                    <option value="auto">Automático (último número)</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Fotografia do prémio (opcional)</span>
                <input type="file" accept="image/*" onChange={(e) => uploadImage(e.target.files?.[0])} className="mt-1 w-full text-xs text-slate-400" />
                {form.prize_image && <img src={form.prize_image} alt="Prémio" className="mt-2 h-20 rounded-lg border border-slate-800" />}
              </label>
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Nota (opcional)</span>
                <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white" />
              </label>
            </div>
            <button
              data-testid={editing ? "raffle-edit-save" : "raffle-create"}
              onClick={save}
              disabled={saving || !form.name.trim()}
              className="mt-4 w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold"
            >
              {saving ? "A guardar…" : editing ? "Guardar alterações" : "Lançar rifa e avisar os sócios"}
            </button>
          </div>
        </div>
      )}

      {selling && (
        <RaffleSellModal
          raffle={selling}
          onClose={() => setSelling(null)}
          onDone={() => load()}
        />
      )}

      {drawing && (
        <RaffleDraw
          raffle={drawing}
          onClose={() => { setDrawing(null); load(); }}
          onDrawn={() => load()}
        />
      )}

      {videoOf && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/90 p-4" onClick={() => setVideoOf(null)} data-testid="raffle-video-modal">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-outfit font-bold text-amber-200">Vídeo do sorteio · {videoOf.name}</h3>
              <button onClick={() => setVideoOf(null)} className="p-1.5 rounded bg-slate-800 text-slate-400"><X size={16} weight="bold" /></button>
            </div>
            <video controls autoPlay src={`${API}/raffles/${videoOf.id}/video`} className="w-full rounded-lg bg-black" data-testid="raffle-video-player" />
          </div>
        </div>
      )}
    </div>
  );
}
