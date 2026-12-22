import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import * as Tabs from "@radix-ui/react-tabs";
import {
  ArrowUpRight,
  Fingerprint,
  ScanLine,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import { useWorkspace } from "../workspace";
import { uuid } from "../contracts";
import { human, short, Skeleton, Status, Notice } from "../ui";
import "./mission.css";
import Contract from "./Contract";
function EvidenceStack() {
  return (
    <svg
      className="ms-plates"
      viewBox="0 0 264 202"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
    >
      <path
        opacity=".27"
        strokeDasharray="3 5"
        d="M0 102 185 9M79 193l185-93M0 100l185 93M79 9l185 93M132 0v202M32 53v96M232 53v96"
      />
      {[44, 22, 0].map((y) => (
        <g key={y} transform={`translate(0 ${y})`}>
          <path d="M32 70v7l100 50 100-50v-7" fill="#10282b" />
          <path
            d="m32 70 100-50 100 50-100 50Z"
            fill={y ? "#153136" : "#1a4343"}
          />
          <path opacity=".6" d="m47 70 85-42 85 42-85 42ZM132 120v7" />
          <path d="m54 86 12 6m4 2 4 2" strokeWidth="2" />
        </g>
      ))}
      <path d="m92 69 40-20 40 20-40 20Z" fill="#102628" strokeWidth="2" />
      <path d="m115 69 17-8 17 8-17 8Z" fill="currentColor" />
      <path d="m80 54 16 8m72 14 16 8m-104 0 16-8m72-14 16-8" />
    </svg>
  );
}

export default function Mission() {
  const {
    id,
    loop,
    page,
    select,
    packet,
    shift,
    selectShift,
    schedule,
    cursor,
    setCursor,
    error,
  } = useWorkspace();
  const contract =
    !schedule.isError && schedule.data?.id === shift
      ? schedule.data
      : undefined;
  const [params, set] = useSearchParams(),
    [invalid, bad] = useState(false);
  return (
    <Tabs.Root
      className="stack"
      value={params.has("contract") ? "contract" : "overview"}
      onValueChange={(v) => set(v === "contract" ? { contract: "1" } : {})}
    >
      <Tabs.List aria-label="Mission view" className="tabline">
        <Tabs.Trigger value="overview">Overview</Tabs.Trigger>
        <Tabs.Trigger value="contract">Engineering contract</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="overview" className="stack">
        {page.isPending || (id && !loop && !error) ? (
          <Skeleton />
        ) : loop ? (
          <div className="ms-desk">
            <section className="panel ms-summary stack">
              <EvidenceStack />
              <div className="eyebrow">
                <ScanLine size={16} /> SELECTED MISSION
              </div>
              <div className="ms-identity">
                <h2>{human(loop.target)}</h2>
                <p className="mono">{id}</p>
                <div className="actions">
                  <Status value={loop.classification} />
                  <span>
                    {loop.findings.length} recorded{" "}
                    {loop.findings.length === 1 ? "finding" : "findings"}
                  </span>
                </div>
              </div>
              <dl className="ms-facts">
                <div>
                  <dt>Recommendation</dt>
                  <dd>{human(loop.recommendation)}</dd>
                </div>
                <div>
                  <dt>Decision</dt>
                  <dd>{human(loop.stages[3]?.status)}</dd>
                </div>
                <div>
                  <dt>Revision</dt>
                  <dd className="mono">{packet?.revision ?? "Not bound"}</dd>
                </div>
              </dl>
              <div className="actions">
                <Link className="btn primary" to="/app/repairs">
                  Inspect repair <ArrowUpRight size={15} />
                </Link>
                <Link className="btn" to="/app/live">
                  Execution log
                </Link>
              </div>
            </section>
            <section className="panel ms-receipts">
              <h2>Agent receipts</h2>
              {loop.stages.slice(0, 3).map((s) => (
                <div className="ms-step" key={s.stage}>
                  <Fingerprint size={18} />
                  <div>
                    <strong>{human(s.role ?? s.stage)}</strong>
                    <code>
                      {s.receipt ? `${short(s.receipt)}…` : "No receipt"}
                    </code>
                  </div>
                  <Status value={s.status} />
                </div>
              ))}
              <Link className="line" to="/app/quality">
                <span className="inline">
                  <ShieldCheck size={17} />
                  Repair Passport
                </span>
                <ChevronRight size={16} />
              </Link>
            </section>
          </div>
        ) : !page.error && !error ? (
          <section className="ms-summary ms-empty panel stack">
            <EvidenceStack />
            <div className="eyebrow">Mission history · empty</div>
            <h2>No missions yet.</h2>
            <p>
              Review the scope and budget for a first inspection. An operator
              starts the runner separately.
            </p>
            <div className="actions">
              <Link className="btn primary" to="/app?contract=1">
                Explore engineering contracts <ArrowUpRight size={15} />
              </Link>
            </div>
          </section>
        ) : null}
        {loop && (
          <div className="ms-strip">
            <Link to="/app?contract=1">
              <small>Engineering contract</small>
              {contract
                ? `${human(contract.policy.mode)} · ${human(contract.state)}`
                : shift
                  ? "Schedule unavailable"
                  : "Select schedule"}{" "}
              <ChevronRight size={14} />
            </Link>
            <div>
              <small>Request budget</small>
              {contract?.policy.requests !== undefined
                ? `${contract.reserved} / ${contract.policy.requests} reserved`
                : "No limit data"}
            </div>
            <Link to="/app/live">
              <small>Engineering Black Box</small>
              {packet
                ? `${packet.flight.count} recorded events`
                : "Unavailable"}{" "}
              <ChevronRight size={14} />
            </Link>
            <Link to="/app/quality">
              <small>Review signature</small>
              {packet?.proof?.signatureVerified
                ? "Checked"
                : "Not verified"}{" "}
              <ChevronRight size={14} />
            </Link>
          </div>
        )}
        {(!!page.data?.missions.length || cursor.length > 0) && (
          <section className="panel ms-history">
            <div className="line">
              <h2>Mission history</h2>
              <span className="mono">Page {cursor.length + 1}</span>
            </div>
            <div className="ms-columns" aria-hidden="true">
              <span>Target</span>
              <span>Mission ID</span>
              <span>State</span>
            </div>
            <div className="scroll-list">
              {page.data?.missions.map((m) => (
                <button
                  className="mission-row"
                  key={m.id}
                  aria-pressed={m.id === id}
                  onClick={() => select(m.id)}
                >
                  <span>{human(m.target)}</span>
                  <span className="mono">{m.id}</span>
                  <Status value={m.state} />
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
            <div className="actions">
              <button
                className="btn"
                disabled={!cursor.length}
                onClick={() => {
                  setCursor(cursor.slice(0, -1));
                  select("");
                }}
              >
                Previous
              </button>
              <button
                className="btn"
                disabled={!page.data?.next}
                onClick={() => {
                  setCursor([...cursor, page.data!.next!]);
                  select("");
                }}
              >
                Next
              </button>
            </div>
          </section>
        )}
      </Tabs.Content>
      <Tabs.Content value="contract" className="stack">
        <form
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault();
            const value = String(
              new FormData(e.currentTarget).get("schedule"),
            ).trim();
            bad(!uuid.safeParse(value).success);
            if (uuid.safeParse(value).success) selectShift(value);
          }}
        >
          <label>
            Open an existing schedule
            <input
              name="schedule"
              placeholder="Schedule UUID"
              key={shift}
              defaultValue={shift}
            />
          </label>
          <div className="actions">
            <button type="submit" className="btn">Load schedule</button>
            {schedule.data && (
              <Status
                value={schedule.data.stalled ? "Stalled" : schedule.data.state}
              />
            )}
          </div>
          {invalid && <Notice>Enter a valid schedule UUID.</Notice>}
        </form>
        <Contract />
      </Tabs.Content>
    </Tabs.Root>
  );
}
