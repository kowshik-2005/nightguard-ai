import { useState } from "react";
import { Memory } from "./Quality";
import { Sigil } from "../Sigil";
import { useWorkspace } from "../workspace";
import { CalendarDays, Database } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { z } from "zod";
import benchmark from "../../../docs/engine-benchmark.json";
import { useRead } from "../api";
import "./reports.css";

const n = z.number();
const metrics = z.object({
  version: z.literal(1),
  day: z.string(),
  cutoff: z.string(),
  truncated: z.boolean(),
  mergeAllowed: z.literal(false),
  spending: z
    .object({
      reservations: n,
      unresolved: n,
      costMicros: n.nullable(),
      providerTokens: n.nullable(),
    })
    .nullable(),
  repairs: z.object({
    intents: n,
    verified: n,
    verifiedFraction: n.nullable(),
    withoutReceipt: n,
  }),
  gateway: z.object({ receipts: n, meanLatencyMs: n.nullable(), fallbacks: n }),
  localEncoding: z.object({
    encoding: z.string(),
    samples: n,
    inputTokens: n.nullable(),
    savedTokens: n.nullable(),
  }),
});
const samples = benchmark.samples.map((s) => ({
  ...s,
  label: `${s.task.slice(8)} · ${s.round}`,
}));
const fmt = (value?: number | null) =>
  value == null
    ? "Unknown"
    : value.toLocaleString("en-US", { maximumFractionDigits: 2 });

function Share({ count, total }: { count: number; total: number }) {
  if (total <= 0 || count < 0 || count > total) return null;
  return (
    <div className="report-share" aria-hidden="true">
      <div style={{ width: `${(100 * count) / total}%` }} />
    </div>
  );
}

function DailyMetrics({ data }: { data: z.infer<typeof metrics> }) {
  const { repairs, gateway, localEncoding, spending } = data;
  return (
    <>
      <div className="report-cards">
        <section className="panel">
          <h2>Verified repairs</h2>
          <strong>
            {repairs.verifiedFraction == null
              ? "Unknown"
              : `${fmt(100 * repairs.verifiedFraction)}%`}
          </strong>
          <p>
            {repairs.verified} verified / {repairs.intents} Tirion intents ·{" "}
            {repairs.withoutReceipt} without receipt
          </p>
          <Share count={repairs.verified} total={repairs.intents} />
        </section>
        <section className="panel">
          <h2>Mean gateway latency</h2>
          <strong>
            {fmt(gateway.meanLatencyMs)}
            {gateway.meanLatencyMs != null && " ms"}
          </strong>
          <p>
            {gateway.receipts} receipts · {gateway.fallbacks} fallbacks
          </p>
        </section>
        <section className="panel">
          <h2>Provider tokens</h2>
          <strong>{fmt(spending?.providerTokens)}</strong>
          <p>
            Cost (micros): {fmt(spending?.costMicros)} ·{" "}
            {fmt(spending?.reservations)} reservations ·{" "}
            {fmt(spending?.unresolved)} unresolved
          </p>
        </section>
        <section className="panel">
          <h2>Local tokens saved</h2>
          <strong>{fmt(localEncoding.savedTokens)}</strong>
          <p>
            {fmt(localEncoding.inputTokens)} input · {localEncoding.samples}{" "}
            samples · {localEncoding.encoding}
          </p>
        </section>
      </div>
      <small>
        {data.truncated && "Partial report: latest 100 active missions only. "}
        Current states at {data.cutoff} · {data.day} UTC · No automatic merge
      </small>
    </>
  );
}

export default function Analytics() {
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10));
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(day);
  const { id, loop } = useWorkspace();
  const query = useRead(`/v1/analytics/${day}`, metrics, valid);
  return (
    <div className="stack ng-report">
      <div className="report-row">
        <div>
          <span className="report-kicker">
            <Sigil name="intelligence" /> Continuous Intelligence
          </span>
          <h2>Daily intelligence</h2>
        </div>
        <label>
          <CalendarDays size={16} /> UTC date{" "}
          <input
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
      </div>
      {!valid ? (
        <p>Select a UTC date.</p>
      ) : query.isError ? (
        <p role="alert">
          Daily metrics unavailable.{" "}
          <button className="btn" onClick={() => void query.refetch()}>
            Retry
          </button>
        </p>
      ) : query.data ? (
        <DailyMetrics data={query.data} />
      ) : (
        <p role="status">Reading daily metrics…</p>
      )}
      <section className="panel stack report-benchmark">
        <div className="report-row">
          <h2>Local preparation benchmark</h2>
          <span className="report-tag">
            <Database size={14} /> Historical recording
          </span>
        </div>
        <p>
          Independent of the selected day. {benchmark.equivalentPairs}{" "}
          equivalent pairs · {benchmark.encoding} · docs/engine-benchmark.json
        </p>
        <div className="report-plot">
          <div className="report-totals">
            <div>
              <strong>{fmt(benchmark.savedInputTokens)}</strong>
              Fewer input tokens
            </div>
            <span>
              Input tokens: {fmt(benchmark.baselineTokens)} →{" "}
              {fmt(benchmark.optimizedTokens)} (
              {fmt(benchmark.savedInputTokens)} fewer)
            </span>
            <span>
              Processing: {fmt(benchmark.baselineMs)} →{" "}
              {fmt(benchmark.optimizedMs)} ms
            </span>
          </div>
          <div>
            <div className="report-key">
              Preparation time (ms) <span>Baseline</span>
              <span>Optimized</span>
            </div>
            <div aria-hidden="true" style={{ height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={samples}
                  layout="vertical"
                  accessibilityLayer={false}
                >
                  <CartesianGrid horizontal={false} stroke="var(--line)" />
                  <XAxis type="number" stroke="var(--muted)" fontSize={12} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    stroke="var(--muted)"
                    width={92}
                    fontSize={12}
                    interval={0}
                  />
                  <Tooltip
                    cursor={{ fill: "#ffffff08" }}
                    contentStyle={{
                      background: "#090B10",
                      borderColor: "var(--line)",
                    }}
                  />
                  <Bar
                    unit=" ms"
                    name="Baseline"
                    dataKey="baselineMs"
                    fill="#8698bb"
                    isAnimationActive={false}
                  />
                  <Bar
                    unit=" ms"
                    name="Optimized"
                    dataKey="optimizedMs"
                    fill="#34D399"
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
        <details>
          <summary>Recorded samples · baseline → optimized</summary>
          {samples.map((s) => (
            <p key={s.label}>
              {s.label} · {fmt(s.baselineMs)} → {fmt(s.optimizedMs)} ms ·{" "}
              {s.baselineTokens} → {s.optimizedTokens} tokens ·{" "}
              {s.cacheHit ? "cache hit" : "cache miss"}
            </p>
          ))}
        </details>
        <small>
          Local indexing and context only. Provider usage, cost, model latency
          and live repair success are unknown for this benchmark.
        </small>
      </section>
      <Memory key={id} />
      <section className="panel stack">
        <h2>Selected mission · model route</h2>
        {loop?.model ? (
          <p>
            {loop.model.provider} / {loop.model.model} · fallback{" "}
            {loop.model.fallback ? "used" : "not used"} · {loop.model.latencyMs}{" "}
            ms
          </p>
        ) : (
          <p>No model receipt available.</p>
        )}
      </section>
    </div>
  );
}
