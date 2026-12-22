import { Sigil } from "../Sigil";
import { useWorkspace } from "../workspace";
import { recoverySchema } from "../contracts";
import { useRead } from "../api";
import { Fields, Status, Notice, Skeleton, human } from "../ui";
import Timeline, { Worker } from "./Timeline";
export default function Recovery() {
  const { id } = useWorkspace(),
    r = useRead(`/v1/missions/${id}/recovery`, recoverySchema, !!id),
    d = r.data;
  return (
    <div className="stack">
      <div className="line">
        <h2>
          <Sigil name="immortal" /> Immortal Mission
        </h2>
        <Status value="Read only" />
      </div>
      <Notice>
        Read-only replay. An uncertain operation must be reconciled, never
        replayed against a provider.
      </Notice>
      {!id || r.error ? (
        <Notice>{r.error?.message ?? "Select a mission first."}</Notice>
      ) : !d ? (
        <Skeleton />
      ) : (
        <section className="panel wb-grid">
          <div className="stack">
            <div className="eyebrow">Next step</div>
            <h2>{human(d.next)}</h2>
            <Fields
              entries={{
                Cause: human(d.cause),
                Affected: d.affected,
                Checkpoint: d.lastCheckpoint,
                "Retry count": d.retries,
                "Reused receipts": d.reused,
                "Remaining budget": `${d.remainingMs} ms`,
                "Human intervention": d.intervention
                  ? "Required"
                  : "Not requested",
                "Automatic redispatch": "Disabled",
              }}
            />
          </div>
          <div className="inspector stack">
            <h3>Operation history</h3>
            {d.operations.length ? (
              <ol className="wb-history">
                {d.operations.map((op, index) => (
                  <li key={`${op.role}-${index}`}>
                    <div className="line">
                      <span>{human(op.role)}</span>
                      <Status value={op.status} />
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p>No operations recorded for this mission.</p>
            )}
          </div>
        </section>
      )}
      <Timeline replay key={id} />
      {d && !r.error && <Worker />}
    </div>
  );
}
