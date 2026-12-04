import React, { useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, LabelList, Cell, ResponsiveContainer } from "recharts";
import { ChartBar } from "@phosphor-icons/react";
import { euro } from "../lib/api";

const COLORS = ["#f59e0b", "#fb923c", "#f97316", "#ef4444", "#a855f7", "#64748b", "#475569"];

/**
 * Gráfico "onde gastas mais": soma dos gastos do mês por local.
 */
export default function SocioGastosChart({ items }) {
  const { data, total } = useMemo(() => {
    const map = new Map();
    items
      .filter((it) => it.kind !== "receita" && it.kind !== "transferencia")
      .forEach((it) => {
        const key = (it.place || "").trim() || "Sem local";
        map.set(key, (map.get(key) || 0) + (Number(it.amount) || 0));
      });
    const sorted = [...map.entries()]
      .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
      .sort((a, b) => b.value - a.value);
    const top = sorted.slice(0, 6);
    const rest = sorted.slice(6);
    if (rest.length) {
      top.push({ name: `Outros (${rest.length})`, value: Math.round(rest.reduce((s, r) => s + r.value, 0) * 100) / 100 });
    }
    return { data: top, total: sorted.reduce((s, r) => s + r.value, 0) };
  }, [items]);

  return (
    <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 mb-4" data-testid="socio-expenses-chart">
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <ChartBar size={16} weight="duotone" className="text-amber-500" />
          <h4 className="text-sm font-semibold text-slate-200">Onde gastas mais</h4>
        </div>
        <span className="text-xs text-slate-500">
          Total de gastos: <span className="text-rose-300 font-semibold">{euro(total)}</span>
        </span>
      </div>
      {data.length === 0 ? (
        <div className="text-xs text-slate-500 py-4 text-center" data-testid="socio-expenses-chart-empty">
          Sem gastos neste mês.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={Math.max(data.length * 42 + 16, 140)}>
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }}>
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="name"
              width={110}
              tick={{ fill: "#94a3b8", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ fill: "rgba(148,163,184,0.08)" }}
              contentStyle={{ background: "#0f172a", border: "1px solid #1e293b", borderRadius: 8, fontSize: 12 }}
              labelStyle={{ color: "#e2e8f0" }}
              formatter={(value) => [euro(value), "Gasto"]}
            />
            <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={18}>
              {data.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
              <LabelList dataKey="value" position="right" formatter={(v) => euro(v)} fill="#cbd5e1" fontSize={11} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
