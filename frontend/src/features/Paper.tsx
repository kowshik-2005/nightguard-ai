import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Entry, Publication } from "./publication";
import "./paper.css";

const number = (n: number) => String(n).padStart(2, "0");

// An illustration, not a graph: the orbital lines do not encode activity.
function Nightfall() {
  return (
    <svg
      className="paper-night"
      viewBox="0 0 792 480"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="ng-horizon" cx="69%" cy="58%" r="53%">
          <stop stopColor="#217e73" />
          <stop offset="1" stopColor="#0a2227" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ng-moon" x2="0" y2="1">
          <stop stopColor="#e7ffed" />
          <stop offset="1" stopColor="#60d9b0" />
        </linearGradient>
      </defs>
      <path fill="url(#ng-horizon)" d="M0 0h792v480H0z" />
      <g stroke="#92efd6" strokeWidth="0.8">
        {[115, 152, 198, 253].map((r) => (
          <circle
            key={r}
            cx="568"
            cy="252"
            r={r}
            strokeOpacity=".35"
            strokeDasharray={r === 198 ? "2 6" : undefined}
          />
        ))}
        <path
          d="M568 38v321M242 252h550"
          strokeOpacity=".4"
          strokeDasharray="3 5"
        />
      </g>
      <circle cx="568" cy="252" r="83" fill="url(#ng-moon)" />
      <g fill="#d0ffec">
        <path d="m404 106 3 12 12 3-12 3-3 12-3-12-12-3 12-3zM717 51l2 8 8 2-8 2-2 8-2-8-8-2 8-2z" />
        <circle cx="568" cy="100" r="3" />
        <circle cx="766" cy="252" r="4" />
        <circle cx="252" cy="211" r="2.5" />
      </g>
      <path
        d="M0 244C117 196 190 347 326 314S534 224 646 265Q734 297 792 205V480H0Z"
        fill="#0a2227"
      />
      {Array.from({ length: 32 }, (_, i) => (
        <path
          key={i}
          stroke={i % 5 === 0 ? "#8bf3cb" : "#3ab797"}
          strokeOpacity={1 - i / 33}
          strokeWidth={i % 5 === 0 ? 1.4 : 0.85}
          d={`M0 ${244 + 7 * i} C117 ${196 + 10 * i} 190 ${347 + i} 326 ${314 + 4 * i} S534 ${224 + 9 * i} 646 ${265 + 5 * i} Q734 ${297 + 4 * i} 792 ${205 + 8 * i}`}
        />
      ))}
    </svg>
  );
}

function Cover({ report: r }: { report: Publication }) {
  return (
    <div className="paper-front">
      <Nightfall />
      <div className="paper-title">
        <div className="paper-caption">
          {r.scope === "daily" ? "Daily activity" : "Shift report"}
        </div>
        <h1>
          Morning
          <br />
          Intelligence
          <br />
          Report<span>.</span>
        </h1>
        <div className="paper-date">
          {r.date.length <= 30 ? r.date : "Date on page 02"}
        </div>
      </div>
      <div className="paper-summary">
        <div className="paper-caption">You sleep. We engineer.</div>
        <div className="paper-meta">
          {r.scope === "shift"
            ? `Shift ${r.sourceKey}`
            : "Daily activity · not an unattended shift"}{" "}
          · {r.repository}
          <br />
          {r.window}
          <br />
          Revision · {r.revision}
          <br />
          Competition acceptance pending ·{" "}
          {r.partial ? "Partial snapshot" : "Recorded snapshot"}
        </div>
        <div className="paper-outcome">
          {r.outcome.length > 94
            ? "See the executive summary on page 02."
            : r.outcome || "Not reported"}
        </div>
        <div className="paper-counts">
          {[
            [r.missions.length, "Missions listed"],
            [r.events.length, "Timeline entries"],
            [r.decisions.length, "Decisions listed"],
          ].map(([count, label]) => (
            <div key={label}>
              <strong>{count}</strong>
              {label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

type Block = { node: ReactNode; keep?: boolean };

// Bound each independent column before measuring. Even an unbroken identifier
// or thousands of explicit newlines must fit in pieces shorter than a sheet.
function pieces(text: string, limit: number) {
  const parts: string[] = [];
  let part = "",
    breaks = 0;
  for (const char of text.replace(/\r\n?/g, "\n")) {
    part += char;
    if (char === "\n") breaks++;
    if (
      part.length >= limit ||
      breaks === 8 ||
      (part.length > limit * 0.8 && /\s/.test(char))
    ) {
      parts.push(part);
      part = "";
      breaks = 0;
    }
  }
  if (part) parts.push(part);
  return parts;
}

function compose(r: Publication) {
  const blocks: Block[] = [];
  let section = 0;
  function heading(title: string) {
    const index = number(++section);
    for (const text of pieces(title || "Untitled", 180)) {
      blocks.push({
        keep: true,
        node: (
          <h2>
            <span>{index}</span>
            {text}
          </h2>
        ),
      });
    }
  }
  function row({ label, value, ref }: Entry, kind = "", keep = false) {
    const labels = pieces(label, 150);
    const values = pieces(value, 410);
    const refs = pieces(ref, 410);
    // Start the reference after the last value fragment, never before it.
    const offset = Math.max(values.length - 1, 0);
    const size = Math.max(
      labels.length,
      values.length,
      refs.length + offset,
      1,
    );
    for (let i = 0; i < size; i++) {
      const reference = refs[i - offset];
      blocks.push({
        keep: keep && i === size - 1,
        node: (
          <div className={`paper-record ${kind}`}>
            <div className="paper-label">
              {labels[i] || (i ? "Continued" : "")}
            </div>
            <div>
              {values[i]}
              {reference && <div className="paper-ref">{reference}</div>}
            </div>
          </div>
        ),
      });
    }
  }

  heading("Executive summary");
  for (const [label, value] of [
    ["Outcome", r.outcome],
    ["Objective", r.objective],
    ["Repository", r.repository],
    ["Revision", r.revision],
    ["Date", r.date],
    ["Window", r.window],
    ["Edition", r.id],
  ])
    row({ label, value, ref: "" });
  r.metrics.forEach((metric) => row(metric, "paper-metric"));

  heading("Execution chronology");
  if (r.events.length) {
    const times = r.events.map((e) => Date.parse(e.utc));
    const span = Math.max(1, times[times.length - 1] - times[0]);
    const bins = Array<number>(48).fill(0);
    for (const time of times)
      bins[Math.min(47, Math.floor(((time - times[0]) * 48) / span))]++;
    const peak = Math.max(1, ...bins);
    blocks.push({
      node: (
        <div className="paper-spectrum">
          <b>Event density · UTC</b> · {r.events.length} events · peak {peak}{" "}
          per interval
          <svg viewBox="0 0 576 60" width="100%" aria-hidden="true">
            {bins.map((v, i) => (
              <rect
                key={i}
                x={12 * i}
                y={59 - (v / peak) * 56}
                width="9"
                height={Math.max(1, (v / peak) * 56)}
                fill={v ? "#09745d" : "#879c9a"}
              />
            ))}
          </svg>
          {r.events[0].utc} → {r.events[r.events.length - 1].utc} · 48
          intervals, not work time
        </div>
      ),
    });
  }
  if (!r.events.length)
    row({
      label: "Timeline",
      value: "No timestamped events in this snapshot.",
      ref: "",
    });
  r.events.forEach((event) =>
    row(
      {
        label: event.utc,
        value: `${event.kind}\n${event.detail}`,
        ref: event.ref,
      },
      "paper-event",
    ),
  );

  heading("Intelligence desk");
  if (!r.chapters.length)
    row({ label: "Chapters", value: "No chapters in this snapshot.", ref: "" });
  for (const chapter of r.chapters) {
    row(
      { label: chapter.title, value: chapter.intro, ref: "" },
      "paper-chapter",
      !!chapter.entries.length,
    );
    chapter.entries.forEach((entry) => row(entry));
  }

  heading("Mission evidence");
  if (!r.missions.length)
    row({
      label: "Missions",
      value: "No mission evidence in this snapshot.",
      ref: "",
    });
  for (const mission of r.missions) {
    row(
      {
        label: mission.target,
        value: `${mission.state} · ${mission.integrity}`,
        ref: mission.id,
      },
      "paper-chapter",
      !!mission.entries.length,
    );
    mission.entries.forEach((entry) => row(entry));
  }

  heading("Founder decision brief");
  if (!r.decisions.length)
    row({
      label: "Decisions",
      value: "No decisions listed in this snapshot.",
      ref: "",
    });
  r.decisions.forEach((decision) => row(decision, "paper-decision"));
  return blocks;
}

// Pack actual typeset heights, including wrapped hashes, rather than estimating
// a fixed number of records per page. Keep headings with their first record.
function paginate(blocks: Block[], heights: number[], capacity: number) {
  const pages: Block[][] = [[]];
  let used = 0;
  blocks.forEach((block, i) => {
    let group = heights[i];
    for (let j = i; blocks[j]?.keep && j + 1 < blocks.length; j++) {
      group += heights[j + 1];
    }
    if (used && used + (group <= capacity ? group : heights[i]) > capacity) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1].push(block);
    used += heights[i];
  });
  return pages;
}

export default function Paper({ report }: { report: Publication }) {
  const root = useRef<HTMLDivElement>(null);
  const blocks = useMemo(() => compose(report), [report]);
  const [layout, setLayout] = useState<{
    source: Block[];
    pages: Block[][];
    ready: boolean;
  }>();
  const current = layout?.source === blocks ? layout : undefined;
  const pages = current?.pages ?? [blocks];

  useLayoutEffect(() => {
    const paper = root.current!;
    let live = true;
    function measure() {
      if (!live) return;
      const capacity = paper
        .querySelector(".paper-body")!
        .getBoundingClientRect().height;
      const heights = Array.from(
        paper.querySelectorAll(".paper-block"),
        (el) => el.getBoundingClientRect().height,
      );
      const ready = document.fonts?.status !== "loading";
      setLayout({
        source: blocks,
        pages: paginate(blocks, heights, capacity - 4),
        ready,
      });
      if (!ready) void document.fonts.ready.then(measure);
    }
    measure();
    return () => {
      live = false;
    };
  }, [blocks]);

  return (
    <div
      className="ng-paper"
      ref={root}
      data-print-ready={current?.ready ?? false}
    >
      {[null, ...pages].map((page, index) => (
        <section
          className={page ? "paper-page" : "paper-page paper-cover"}
          key={index}
        >
          <header>
            <div>
              <img src="/mark.svg" width="26" height="29" alt="" />
              NightGuard AI
            </div>
            <span>
              {report.partial && "Partial coverage · "}
              {report.scope === "daily"
                ? "Daily activity · UTC"
                : "Night shift"}
            </span>
          </header>
          {page ? (
            <div className="paper-body">
              {page.map((block, i) => (
                <div className="paper-block" key={i}>
                  {block.node}
                </div>
              ))}
            </div>
          ) : (
            <Cover report={report} />
          )}
          <footer>
            <span>Unsigned report · Automatic merge disabled</span>
            <b>
              Page {number(index + 1)} of {number(pages.length + 1)}
            </b>
          </footer>
        </section>
      ))}
    </div>
  );
}
