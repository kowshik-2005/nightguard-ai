import { motion } from "motion/react";
import { Sigil } from "../Sigil";
import { Split } from "./Split";
import { useEffect, useRef, useState } from "react";
import "./workbench.css";
import { useWorkspace } from "../workspace";
import { Fields, Json, Notice, human } from "../ui";
import { useRead } from "../api";
import { z } from "zod";
const report = z.object({
  recentBlockers: z.array(z.unknown()),
  context: z.object({ latestProvenance: z.unknown() }),
});
export function Worker() {
  const { shift, schedule, loop } = useWorkspace();
  const result = useRead(`/v1/schedules/${shift}/briefing`, report, !!shift);
  return (
    <section className="panel stack">
      <h2>Execution signals</h2>
      <Fields
        entries={{
          "Selected schedule": shift || "None selected",
          Worker: schedule.data?.stalled ? "Stalled" : schedule.data?.state,
          Heartbeat: schedule.data?.heartbeat
            ? new Date(schedule.data.heartbeat).toISOString()
            : null,
          "Model route": loop?.model
            ? `${loop.model.provider} / ${loop.model.model}`
            : null,
          "Circuit state": "Not exposed by the API",
        }}
      />
      {result.data && (
        <>
          <Json
            title="Resource deferrals and blockers"
            value={result.data.recentBlockers}
          />
          <Json
            title="Context provenance"
            value={result.data.context.latestProvenance}
          />
        </>
      )}
    </section>
  );
}
export default function Timeline({ replay = false }: { replay?: boolean }) {
  const { events, id, stream } = useWorkspace();
  const [at, set] = useState<{ id: string; seq: number }>();
  const [kind, setKind] = useState("");
  const [agent, setAgent] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const filtered = events.filter(
    (e) =>
      (!kind || e.kind === kind) && (!agent || (e.role ?? "System") === agent),
  );
  const selected =
    at?.id === id ? filtered.findIndex((e) => e.seq === at.seq) : undefined;
  const i =
    selected === undefined || selected < 0 ? filtered.length - 1 : selected;
  const event = filtered[i];
  useEffect(() => {
    const container = list.current;
    const row = container?.querySelector<HTMLButtonElement>(
      '[aria-pressed="true"]',
    );
    if (!container || !row) return;
    const delta =
      row.getBoundingClientRect().top - container.getBoundingClientRect().top;
    if (delta < 0 || delta + row.offsetHeight > container.clientHeight)
      container.scrollTop +=
        delta - (container.clientHeight - row.offsetHeight) / 2;
  }, [event?.seq, i]);
  if (stream === "Snapshot unavailable")
    return (
      <Notice>Flight unavailable or incomplete. Refresh the workspace.</Notice>
    );
  if (!events.length)
    return (
      <Notice>
        No flight events available. Select a mission with a recorded flight.
      </Notice>
    );
  const start = Date.parse(events[0].utc);
  const offsets = events.map((e) => Date.parse(e.utc) - start);
  const min = Math.min(...offsets),
    span = Math.max(...offsets) - min;
  const relative = (ms: number) =>
    `${ms >= 0 ? "+" : ""}${(ms / 1000).toFixed(3)}s`;
  return (
    <section key={id} className="panel stack wb-trace">
      <div className="line">
        <h2>
          <Sigil name={replay ? "replay" : "recorder"} />{" "}
          {replay ? "Morning Time Machine" : "Execution timeline"}
        </h2>
        <span className="mono">
          {filtered.length} / {events.length} events ·{" "}
          {(span / 1000).toFixed(3)}s span
        </span>
      </div>
      <div className="wb-tools">
        <select
          aria-label="Filter by event kind"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            set(undefined);
          }}
        >
          <option value="">All event types</option>
          {[...new Set(events.map((e) => e.kind))].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select
          aria-label="Filter by agent"
          value={agent}
          onChange={(e) => {
            setAgent(e.target.value);
            set(undefined);
          }}
        >
          <option value="">All agents</option>
          {[...new Set(events.map((e) => e.role ?? "System"))].map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        {(kind || agent) && (
          <button
            className="btn"
            onClick={() => {
              setKind("");
              setAgent("");
              set(undefined);
            }}
          >
            Clear filters
          </button>
        )}
        <small>Relative to first buffered event · latest 300 maximum</small>
      </div>
      {!event ? (
        <Notice>
          No matching events. Clear filters to see the recorded flight.
        </Notice>
      ) : (
        <>
          {selected === -1 && (
            <Notice>
              Selected event left the buffer. Showing the latest event.
            </Notice>
          )}
          <label className="wb-scrub">
            {replay ? "Replay" : "Trace"} position {i + 1} / {filtered.length}
            <input
              type="range"
              min={0}
              max={filtered.length - 1}
              value={i}
              onChange={(e) =>
                set({ id, seq: filtered[Number(e.target.value)]!.seq })
              }
            />
          </label>
          <Split>
            <div>
              <div className="wb-row wb-head">
                <span>Offset</span>
                <span>Event / agent</span>
                <span>Waterfall</span>
              </div>
              <div ref={list} className="scroll-list">
                {filtered.map((ev, j) => (
                  <button
                    className="event wb-row"
                    key={ev.seq}
                    onClick={() => set({ id, seq: ev.seq })}
                    aria-pressed={i === j}
                  >
                    <time dateTime={ev.utc} title={ev.utc}>
                      {relative(Date.parse(ev.utc) - start)}
                    </time>
                    <span>
                      {ev.kind}
                      <small>{ev.role ?? "System"}</small>
                    </span>
                    <span aria-hidden="true" className="wb-track">
                      <i
                        style={{
                          left: `${(100 * (Date.parse(ev.utc) - start - min)) / (span || 1)}%`,
                        }}
                      />
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="inspector stack">
              <div className="eyebrow">Event inspector · #{event.seq}</div>
              <motion.h3
                key={event.seq}
                initial={{ y: 4 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.12 }}
              >
                {event.kind}
              </motion.h3>
              <Fields
                entries={{
                  Sequence: event.seq,
                  UTC: event.utc,
                  Agent: event.role ?? "System",
                  Outcome: human(event.outcome),
                  Attempt: event.attempt,
                  Receipt: event.artifactHash,
                  Seal: event.seal,
                }}
              />
              <Json title="Observable event" value={event} />
            </div>
          </Split>
        </>
      )}
    </section>
  );
}
