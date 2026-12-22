import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Download,
  Printer,
  ArrowUpRight,
  RefreshCw,
  ChevronDown,
} from "lucide-react";
import { z } from "zod";
import { read } from "../api";
import { useWorkspace } from "../workspace";
import { Sigil, type Mark } from "../Sigil";
import { Skeleton } from "../ui";
import type { Publication, Entry } from "./publication";
import { projectReport } from "./projectReport";
import Paper from "./Paper";
import "./reports.css";
import "./edition.css";

function download(r: Publication, json: boolean) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([json ? JSON.stringify(r, null, 2) : markdown(r)], {
      type: json ? "application/json" : "text/markdown;charset=utf-8",
    }),
  );
  a.download = `nightguard-${r.scope}-${r.id.slice(-16)}.${json ? "json" : "md"}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
// Treat evidence as quoted data, never Markdown links or embedded HTML.
function markdown(r: Publication) {
  const quote = (s: string) =>
    s
      .split(/\r?\n/)
      .map((l) => "    " + l)
      .join("\n");
  const entries = (items: Entry[]) =>
    items.map((t) => quote(`${t.label}: ${t.value} · ${t.ref}`)).join("\n");
  return [
    "# NightGuard AI · Morning Intelligence Report",
    quote(
      [
        r.id,
        r.date,
        r.scope,
        r.repository,
        r.revision,
        r.window,
        r.objective,
        r.outcome,
        r.partial ? "Partial scope" : "Snapshot",
        "Unsigned · no merge authority",
      ].join("\n"),
    ),
    entries(r.metrics),
    "## Chronology",
    ...r.events.map((e) =>
      quote(`${e.utc} · ${e.kind} · ${e.detail} · ${e.ref}`),
    ),
    ...r.chapters.flatMap((c, i) => [
      `## Section ${i + 1}`,
      quote(c.title + "\n" + c.intro),
      entries(c.entries),
    ]),
    "## Mission evidence",
    ...r.missions.flatMap((m) => [
      quote(`${m.id} · ${m.target} · ${m.state} · ${m.integrity}`),
      entries(m.entries),
    ]),
    "## Founder decisions",
    entries(r.decisions),
  ].join("\n\n");
}
function Ledger({ items }: { items: Entry[] }) {
  return (
    <dl className="ed-ledger">
      {items.map((e, i) => (
        <div key={i}>
          <dt>{e.label}</dt>
          <dd>{e.value}</dd>
          <dd className="mono">{e.ref}</dd>
        </div>
      ))}
    </dl>
  );
}
function Chronology({ events }: { events: Publication["events"] }) {
  const [index, set] = useState(0),
    event = events[index];
  if (!event) return <p>No timestamped events available for this snapshot.</p>;
  const start = Date.parse(events[0].utc),
    end = Date.parse(events[events.length - 1].utc);
  const buckets = Array<number>(48).fill(0);
  const bucket = (s: string) =>
    Math.max(
      0,
      Math.min(
        47,
        Math.floor(((Date.parse(s) - start) * 48) / Math.max(1, end - start)),
      ),
    );
  for (const e of events) buckets[bucket(e.utc)]++;
  const max = Math.max(...buckets, 1);
  return (
    <div className="ed-time">
      <div>
        <svg
          viewBox="0 0 480 88"
          role="img"
          aria-label={`${events.length} recorded events in 48 equal time intervals; peak ${max}. Gaps are not work.`}
        >
          {buckets.map((n, i) => (
            <rect
              key={i}
              x={i * 10}
              width="7"
              rx="2"
              y={84 - (78 * n) / max}
              height={n ? (78 * n) / max : 1}
              fill={
                i === bucket(event.utc) ? "#f8cd82" : n ? "#63e9bd" : "#526271"
              }
            >
              <title>{n} events</title>
            </rect>
          ))}
        </svg>
        <div className="ed-row">
          <small>{events[0].utc}</small>
          <small>{events[events.length - 1].utc}</small>
        </div>
        <label>
          Morning Time Machine · {index + 1} / {events.length}
          <input
            type="range"
            min={0}
            max={events.length - 1}
            value={index}
            onChange={(e) => set(Number(e.target.value))}
            aria-valuetext={`${event.utc} ${event.kind}`}
          />
        </label>
        <small>
          Bars count recorded events by time. Scrub in event order. Gaps do not
          establish activity or downtime.
        </small>
      </div>
      <motion.div
        className="ed-inspect"
        aria-live="polite"
        key={index}
        initial={{ y: 3 }}
        animate={{ y: 0 }}
      >
        <Sigil name="replay" />
        <time>{event.utc}</time>
        <h3>{event.kind}</h3>
        <p>{event.detail}</p>
        <code>{event.ref}</code>
      </motion.div>
    </div>
  );
}
const marks: [RegExp, Mark][] = [
  [/investig/i, "investigator"],
  [/guardian|quality/i, "guardian"],
  [/repair/i, "repair"],
  [/memory|learning/i, "immunity"],
  [/trust|security/i, "trust"],
  [/reliab|recovery/i, "immortal"],
  [/loop/i, "loop"],
  [/context|routing|token|resource/i, "intelligence"],
];
function Dawn() {
  return (
    <svg className="ed-dawn" viewBox="0 0 400 190" aria-hidden="true">
      <defs>
        <clipPath id="dawn">
          <path d="M0 0h400v150H0z" />
        </clipPath>
      </defs>
      <g fill="none" stroke="currentColor" clipPath="url(#dawn)">
        {Array.from({ length: 18 }, (_, i) => (
          <circle
            key={i}
            cx={212}
            cy={151}
            r={25 + 8 * i}
            opacity={1 - i * 0.05}
            strokeDasharray={i % 4 === 0 ? "2 4" : undefined}
          />
        ))}
        <path
          d="M212 2v152M0 149h400M112 50l200 200M312 50 112 250"
          opacity=".55"
        />
      </g>
      <path
        stroke="currentColor"
        d="M20 150h360m-300 8h240m-183 9h145m-96 9h49"
      />
      <path
        d="m212 42 4 14 14 4-14 4-4 14-4-14-14-4 14-4z"
        fill="currentColor"
      />
    </svg>
  );
}
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const cursor = z.number().int().nonnegative().nullable();
const root = z.looseObject({
  reportDigest: digest.optional(),
  nextPage: cursor.optional(),
});
const continuation = z.object({
  reportDigest: digest,
  next: cursor,
  rows: z.array(z.unknown()).optional(),
  timeline: z.array(z.unknown()).optional(),
  allMissions: z.array(z.unknown()).optional(),
  head: digest.optional(),
});
async function load(
  scope: Publication["scope"],
  key: string,
  signal: AbortSignal,
) {
  const path =
    scope === "daily" ? `/v1/reports/${key}` : `/v1/schedules/${key}/briefing`;
  const data = await read(path, root, signal);
  const fields = scope === "daily" ? ["rows"] : ["timeline", "allMissions"];
  let after: number | null | undefined = data.nextPage,
    size = 0;
  if (after === 0) {
    const hash = digest.parse(data.reportDigest);
    for (const name of fields) data[name] = [];
    for (let count = 0; after !== null; count++) {
      if (count >= 128 || typeof after !== "number")
        throw Error("Invalid continuation");
      const page: z.infer<typeof continuation> = await read(
        `${path}?after=${after}&digest=${hash}`,
        continuation,
        signal,
      );
      size += JSON.stringify(page).length;
      if (
        size > 12000000 ||
        page.reportDigest !== hash ||
        (scope === "shift" && page.head !== data.head) ||
        (page.next !== null && page.next <= after)
      )
        throw Error("Conflicting report");
      for (const name of fields) {
        const rows = page[name as "rows" | "timeline" | "allMissions"];
        if (!rows) throw Error("Missing page");
        (data[name] as unknown[]).push(...rows);
      }
      after = page.next;
    }
    if (scope === "shift")
      data.recentMissions = (data.allMissions as unknown[]).slice(-5);
    data.nextPage = null;
  } else if (typeof after === "number") throw Error("Invalid first page");
  if (data.reportDigest) {
    const { reportDigest, nextPage, ...body } = data;
    if (scope === "daily") delete body.cutoff;
    const bytes = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(JSON.stringify(body)),
    );
    const actual = Array.from(new Uint8Array(bytes), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    if (actual !== reportDigest) throw Error("Report digest mismatch");
  }
  return projectReport(scope, key, data);
}
export default function Briefing() {
  const { shift } = useWorkspace();
  const [scope, set] = useState<Publication["scope"]>(
    shift ? "shift" : "daily",
  );
  const [day, date] = useState(() => new Date().toISOString().slice(0, 10));
  const key = scope === "daily" ? day : shift;
  const valid =
    !!key &&
    (scope === "daily"
      ? /^\d{4}-\d\d-\d\d$/.test(key)
      : z.uuid().safeParse(key).success);
  const query = useQuery({
    queryKey: ["publication", scope, key],
    enabled: valid,
    queryFn: ({ signal }) => load(scope, key!, signal),
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const [printing, prepare] = useState<Publication>();
  const finishPrint = useCallback(() => prepare(undefined), []);
  const report =
    valid && !query.isFetching && !query.isError ? query.data : undefined;
  return (
    <div className="stack ng-report">
      <div className="report-row">
        <div className="report-actions">
          <button
            className="btn"
            aria-pressed={scope === "daily"}
            onClick={() => set("daily")}
          >
            Daily activity
          </button>
          <button
            className="btn"
            aria-pressed={scope === "shift"}
            onClick={() => set("shift")}
          >
            Shift briefing
          </button>
          {scope === "daily" ? (
            <label>
              UTC date
              <input
                type="date"
                value={day}
                onChange={(e) => date(e.target.value)}
              />
            </label>
          ) : (
            <small className="mono">{shift}</small>
          )}
          <button
            className="btn"
            disabled={!valid || query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw size={15} />
            Refresh report
          </button>
        </div>
        {report && (
          <div className="report-actions">
            <button className="btn" onClick={() => download(report, true)}>
              <Download size={15} />
              JSON
            </button>
            <button className="btn" onClick={() => download(report, false)}>
              Markdown
            </button>
            <button className="btn primary" onClick={() => prepare(report)}>
              <Printer size={16} />
              Print / Save PDF
            </button>
          </div>
        )}
      </div>
      {!valid ? (
        <p>
          {scope === "shift"
            ? "Select a shift to read its recorded briefing."
            : "Select a UTC date."}
        </p>
      ) : query.isError ? (
        <p role="alert">
          Report unavailable or evidence changed. Refresh the report before
          exporting.
        </p>
      ) : report ? (
        <>
          <Edition key={report.id} report={report} />
          {printing === report &&
            createPortal(
              <PrintEdition report={report} close={finishPrint} />,
              document.body,
            )}
        </>
      ) : (
        <Skeleton />
      )}
    </div>
  );
}
function PrintEdition({
  report,
  close,
}: {
  report: Publication;
  close: () => void;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let active = true;
    const ready = () => {
      if (
        !active ||
        !document.querySelector(".ng-paper[data-print-ready=true]")
      )
        return;
      observer.disconnect();
      requestAnimationFrame(() => {
        if (active && anchor.current?.isConnected) window.print();
      });
    };
    const observer = new MutationObserver(ready);
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-print-ready"],
    });
    window.addEventListener("afterprint", close, { once: true });
    ready();
    return () => {
      active = false;
      observer.disconnect();
      window.removeEventListener("afterprint", close);
    };
  }, [close]);
  return (
    <>
      <span ref={anchor} />
      <Paper report={report} />
    </>
  );
}
function Edition({ report: r }: { report: Publication }) {
  const { select } = useWorkspace();
  const nav = useRef<HTMLElement>(null);
  const jump = (id: string) =>
    nav.current?.querySelector<HTMLElement>(`#ed-${id}`)?.focus();
  return (
    <article className="edition" ref={nav}>
      <header className="ed-cover">
        <Dawn />
        <div className="ed-row">
          <b>
            <img src="/mark.svg" width="24" height="24" alt="" /> NIGHTGUARD AI
          </b>
          <span>{r.date}</span>
        </div>
        <h2>
          MORNING
          <br />
          INTELLIGENCE REPORT
        </h2>
        <p>You sleep. We engineer.</p>
        <strong className="edition-outcome">{r.outcome}</strong>
        <div className="ed-meta">
          <span>
            {r.scope === "daily" ? "UTC activity · not a shift" : "Night shift"}{" "}
            · {r.repository}
          </span>
          <span>{r.window}</span>
          <span>Revision · {r.revision}</span>
          <span>Edition · {r.id}</span>
          {r.scope === "shift" && <span>Shift · {r.sourceKey}</span>}
          <span>Unsigned snapshot · competition acceptance pending</span>
        </div>
      </header>
      <nav aria-label="Inside this report">
        {[
          ["brief", "Executive"],
          ["time", "Chronology"],
          ["insights", "Intelligence"],
          ["proof", "Missions"],
          ["actions", "Decisions"],
        ].map(([id, text], i) => (
          <button key={id} onClick={() => jump(id)}>
            0{i + 1} <b>{text}</b>
          </button>
        ))}
      </nav>
      <section id="ed-brief" tabIndex={-1}>
        <div className="ed-row">
          <span className="ed-tag">01 / Executive brief</span>
          {r.partial && <strong>Partial coverage</strong>}
        </div>
        <h3>{r.decisions[0]?.label ?? "Recorded outcomes"}</h3>
        <p>{r.objective}</p>
        <div className="ed-metrics">
          {r.metrics.map((m, i) => (
            <details key={i}>
              <summary>
                <span>{m.label}</span>
                <strong>{m.value}</strong>
                <ChevronDown size={14} />
              </summary>
              <code>{m.ref}</code>
            </details>
          ))}
        </div>
        {r.decisions[0] && (
          <div className="ed-lead">
            <b>{r.decisions[0].label}</b> · {r.decisions[0].value}{" "}
            <code>{r.decisions[0].ref}</code>
          </div>
        )}
      </section>
      <section id="ed-time" tabIndex={-1}>
        <span className="ed-tag">02 / Execution chronology · read only</span>
        <Chronology events={r.events} />
      </section>
      <section id="ed-insights" tabIndex={-1}>
        <span className="ed-tag">03 / Intelligence desk</span>
        <h3>Operational learning</h3>
        <div className="ed-loop">
          {r.chapters
            .find((c) => c.title === "Engineering loop")
            ?.entries.map((e, i) => (
              <div key={e.label}>
                <Sigil
                  name={
                    (
                      [
                        "tomorrow",
                        "parallel",
                        "passport",
                        "immunity",
                        "intelligence",
                      ] as const
                    )[i]
                  }
                />
                <b>{e.label}</b>
                <p>{e.value}</p>
              </div>
            ))}
        </div>
        {r.chapters.map((chapter, i) => (
          <details className="ed-fold" key={i} open={i === 0}>
            <summary>
              <Sigil
                name={
                  marks.find(([p]) => p.test(chapter.title))?.[1] ?? "recorder"
                }
              />
              <b>{chapter.title}</b>
              <ChevronDown size={16} />
            </summary>
            <p>{chapter.intro}</p>
            <Ledger items={chapter.entries} />
          </details>
        ))}
      </section>
      <section id="ed-proof" tabIndex={-1}>
        <span className="ed-tag">
          04 / Mission evidence · {r.missions.length}
        </span>
        {r.missions.length === 0 && (
          <p>No mission evidence in this snapshot.</p>
        )}
        {r.missions.map((m) => (
          <details className="ed-fold" key={m.id}>
            <summary>
              <Sigil name="passport" />
              <b>
                {m.target} · {m.state}
              </b>
              <span>{m.integrity}</span>
              <ChevronDown size={16} />
            </summary>
            <code>{m.id}</code>
            <Ledger items={m.entries} />
            <button className="btn" onClick={() => select(m.id)}>
              Select mission in workspace <ArrowUpRight size={15} />
            </button>
          </details>
        ))}
      </section>
      <section tabIndex={-1} id="ed-actions">
        <span className="ed-tag">05 / Founder decision brief</span>
        <Ledger items={r.decisions} />
        <p>
          Recommendations only. This unsigned report grants no execution or
          merge permission.
        </p>
      </section>
    </article>
  );
}
