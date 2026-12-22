import { lazy, Suspense, useState } from "react";
import { Split } from "./Split";
import { Sigil } from "../Sigil";
import { Link } from "react-router-dom";
import { useWorkspace } from "../workspace";
import { useRead } from "../api";
import { rowSchema } from "../contracts";
import { Notice, Fields, Status, Skeleton, human } from "../ui";
import "./workbench.css";
const Diff = lazy(() => import("./Diff"));
export default function Repair() {
  const { id, loop, packet, events } = useWorkspace(),
    [example, set] = useState(false);
  const row = useRead(`/v1/missions/${id}`, rowSchema, !!id);
  const proof = packet?.proof;
  return (
    <Split repair>
      <div className="stack">
        <section className="panel stack">
          <div className="eyebrow">
            <Sigil name="tomorrow" /> Tomorrow Engine
          </div>
          <h2>Observed defects</h2>
          {loop?.findings.map((f) => (
            <div key={f.rule} className="stack">
              <div className="line">
                <b>{human(f.rule)}</b>
                <Status
                  value={loop.currentBase ? "Detected" : "Recheck required"}
                />
              </div>
              <Fields
                entries={{
                  Cause: human(f.cause),
                  Priority: f.priority,
                  Scope: "package.json",
                }}
              />
            </div>
          ))}
          {!loop?.findings.length && (
            <p>
              {loop
                ? "No finding in this investigation."
                : "No investigation available."}
            </p>
          )}
          <p>
            Forecasts are not available. These are recorded manifest predicates,
            not predictions.
          </p>
        </section>
        <section className="panel stack">
          <div className="eyebrow">
            <Sigil name="parallel" /> Parallel Universe Engineering
          </div>
          <h2>Repair hypotheses</h2>
          <div className="hypotheses">
            {loop?.findings.flatMap((f) =>
              f.strategies.map((s, index) => (
                <details key={`${f.rule}:${s}:${index}`}>
                  <summary>{human(s)}</summary>
                  <p>Hypothesis · {human(f.rule)}</p>
                  <p>{human(f.cause)}</p>
                  <small>
                    Scope: package.json · No execution evidence for this
                    strategy
                  </small>
                </details>
              )),
            )}
          </div>
          <p>
            No competing live candidates returned. A strategy is not a generated
            patch.
          </p>
          <Link to="/app/quality" className="btn">
            Inspect Repair Passport →
          </Link>
        </section>
      </div>
      <section className="panel stack">
        <div className="line">
          <h2>Candidate inspection</h2>
          <Status value={packet?.classification} />
        </div>
        <div className="wb-file">
          <strong>package.json</strong>
          <span>version · read only</span>
        </div>
        {proof && loop?.currentBase ? (
          <>
            <p>
              Controlled manifest · version field only. Other source lines are
              not exposed.
            </p>
            <Suspense fallback={<Skeleton />}>
              <Diff version={proof.replacement} />
            </Suspense>
            <Fields
              entries={{
                "Baseline failures": proof.regression.beforeFailures,
                "Candidate failures": proof.regression.afterFailures,
                Scope: proof.scope,
              }}
            />
          </>
        ) : (
          <>
            <Notice>
              No current version-field proof. The API does not expose raw
              patches, repository-wide impact or complexity scores.
            </Notice>
            <button className="btn" onClick={() => set(!example)}>
              {example ? "Hide" : "View"} illustrative fixture diff
            </button>
            {example && (
              <>
                <strong>
                  Illustrative only · not this mission’s candidate
                </strong>
                <Suspense fallback={<Skeleton />}>
                  <Diff version="1.0.0" />
                </Suspense>
              </>
            )}
          </>
        )}
        <h3 className="wb-divider">Revision evidence</h3>
        {row.error && <Notice>{row.error.message}</Notice>}
        <Fields
          entries={{
            Mission: id || null,
            Revision: packet?.revision,
            Base: row.data?.base,
            Candidate: row.data?.candidate,
            Patch: row.data?.patch,
            "Guardian outcome": events.find(
              (e) => e.kind === "agent.handoff" && e.role === "guardian",
            )?.outcome,
            "Next step": row.data?.next,
          }}
        />
      </section>
    </Split>
  );
}
