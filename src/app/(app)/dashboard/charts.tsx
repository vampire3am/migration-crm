"use client";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui";

const COLORS = ["#2563EB", "#16A34A", "#D97706", "#0284C7", "#7C3AED", "#DC2626", "#475569"];

export function TrendBarChart({ title, data, dataKey, color = "#2563EB", money = false }: {
  title: string; data: { label: string; value: number }[]; dataKey?: string; color?: string; money?: boolean;
}) {
  return (
    <Card className="p-4">
      <h2 className="mb-3 text-[14px] font-semibold text-fg">{title}</h2>
      {data.every((d) => d.value === 0) ? (
        <div className="flex h-48 items-center justify-center text-[13px] text-muted">No data for selected range.</div>
      ) : (
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={money ? 56 : 32} />
              <Tooltip
                contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", fontSize: 12 }}
                formatter={(v: number) => (money ? `$${v.toLocaleString("en-AU")}` : v)}
              />
              <Bar dataKey={dataKey || "value"} fill={color} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function BreakdownChart({ title, data }: { title: string; data: { name: string; value: number }[] }) {
  return (
    <Card className="p-4">
      <h2 className="mb-3 text-[14px] font-semibold text-fg">{title}</h2>
      {data.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-[13px] text-muted">No records yet.</div>
      ) : (
        <div className="flex h-48 items-center gap-4">
          <div className="h-full w-1/2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius={36} outerRadius={64} paddingAngle={2}>
                  {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="w-1/2 space-y-1.5 overflow-y-auto max-h-44">
            {data.map((d, i) => (
              <div key={d.name} className="flex items-center justify-between text-[12px]">
                <span className="flex items-center gap-1.5 truncate text-fg">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                  <span className="truncate">{d.name}</span>
                </span>
                <span className="font-medium text-muted">{d.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
