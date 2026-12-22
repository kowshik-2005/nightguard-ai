import { Sigil } from "./Sigil";
import { Link } from "react-router-dom";
import {
  Fingerprint,
  KeyRound,
  Box,
  ShieldCheck,
  ScrollText,
  FileSignature,
  GitBranch,
  ScanLine,
} from "lucide-react";
import { useWorkspace } from "./workspace";
import { human } from "./ui";

export default function Trust({ close }: { close?: () => void }) {
  const { admin, schedule, shift, packet, events, stream, id } = useWorkspace();
  const contract =
    !schedule.isError && schedule.data?.id === shift
      ? schedule.data
      : undefined;
  const policy = contract?.policy;
  const proof = packet?.proof;
  const current = packet?.freshness === "current";
  const rows = [
    [
      KeyRound,
      "Session",
      "Authenticated",
      admin
        ? "Administrator · explicit confirmation required"
        : "Read only · administrator actions blocked",
    ],
    [
      Box,
      "Isolation",
      "Configured",
      "Offline Docker policy · runtime isolation not attested by this API",
    ],
    [
      GitBranch,
      "Agent permissions",
      "Configured",
      "Controlled repair uses a tool-denied CLI. No automatic merge.",
    ],
    [
      Box,
      "Filesystem scope",
      "Configured",
      "Controlled repair is limited to the package.json version field. No unrestricted checkout access through this view.",
    ],
    [
      Fingerprint,
      "Recovery safeguards",
      "Configured",
      "Replay is read only. An unresolved operation requires reconciliation before retry.",
    ],
    [
      ScrollText,
      "Engineering contract",
      contract ? human(contract.state) : "Unavailable",
      policy
        ? `${human(policy.mode)} · ${policy.tasks?.join(", ") ?? "Scope unavailable"} · step approval ${contract?.approved ? "recorded" : "not granted"}`
        : "Load a schedule to inspect its scope.",
    ],
    [
      ScanLine,
      "Resource limits",
      policy ? "Contract" : "Unavailable",
      policy
        ? `Risk ${policy.risk ?? "—"} / 100 · requests reserved ${contract?.reserved} / ${policy.requests ?? "—"} · cost ceiling ${policy.costMicros === null ? "none specified" : policy.costMicros === undefined ? "unknown" : `${policy.costMicros} µunits`}`
        : "No budget evidence selected.",
    ],
    [
      Fingerprint,
      "Flight integrity",
      packet ? human(packet.flight.integrity) : "Unavailable",
      packet
        ? `${packet.flight.count} events · ${human(packet.freshness)} revision`
        : "No consistent packet.",
    ],
    [
      FileSignature,
      "Human signature",
      proof?.signatureVerified
        ? "Verified"
        : proof
          ? "Incomplete"
          : "Unavailable",
      proof
        ? `Decision: ${human(proof.decision)} · ${current ? "current" : "not current"}`
        : "An external signed decision is required for approval.",
    ],
    [
      ShieldCheck,
      "SonarQube",
      proof
        ? `${human(proof.sonar.source)} · ${proof.sonar.gate}`
        : "Unavailable",
      "Mission evidence only. Not a main branch certification.",
    ],
  ] as const;
  return (
    <section className="trust-desk" aria-label="Trust & Security">
      <div className="line">
        <h2>
          <Sigil name="trust" size={26} /> Trust & Security
        </h2>
        <span className="mono">Merge blocked</span>
      </div>
      <dl>
        {rows.map(([Icon, title, state, detail]) => (
          <div key={title}>
            <dt>
              <Icon size={16} />
              {title}
            </dt>
            <dd>{detail}</dd>
            <dd data-status={state}>{state}</dd>
          </div>
        ))}
      </dl>
      <details>
        <summary>Audit history · recent flight events</summary>
        <p>
          {id || "No mission selected"} · {stream}
        </p>
        {events
          .slice(-8)
          .reverse()
          .map((e) => (
            <p className="mono" key={e.seq}>
              #{e.seq} · {e.utc} · {e.kind}
            </p>
          ))}
        {!events.length && <p>No flight records available.</p>}
        {packet?.flight.head && <code>Chain head · {packet.flight.head}</code>}
      </details>
      <div className="actions">
        <Link className="btn" onClick={close} to="/app?contract=1">
          Engineering contract
        </Link>
        <Link className="btn" onClick={close} to="/app/recovery">
          Inspect history
        </Link>
      </div>
    </section>
  );
}
