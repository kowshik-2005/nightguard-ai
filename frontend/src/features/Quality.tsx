import { Sigil } from "../Sigil";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Fingerprint } from "lucide-react";
import { z } from "zod";
import Trust from "../Trust";
import "./passport.css";
import { post } from "../api";
import { hash, uuid } from "../contracts";
import { useWorkspace } from "../workspace";
import { Fields, Status, Modal, Notice, Json, Export, human } from "../ui";
const signed = z.strictObject({
  action: z.enum(["approve", "deny"]),
  base: hash,
  candidate: hash,
  proof: hash,
  missionId: uuid,
  signature: z.string().regex(/^[A-Za-z0-9+/]{86}==$/),
  reviewer: hash,
  requestId: z.string().regex(/^[\w-]{1,64}$/),
  expires: z.number().int(),
});
export function Memory() {
  const { loop, id, admin } = useWorkspace(),
    client = useQueryClient(),
    [preview, set] = useState<typeof loop>(),
    [busy, wait] = useState(false),
    [message, notify] = useState("");
  const m = loop?.memory;
  async function save() {
    if (
      !admin ||
      !preview ||
      busy ||
      preview.head !== loop?.head ||
      preview.missionId !== id
    )
      return;
    wait(true);
    try {
      const result = z
        .object({
          head: hash,
          episodeHash: hash,
          changed: z.boolean(),
          mergeAllowed: z.literal(false),
        })
        .parse(
          await post(`/v1/missions/${id}/memory`, {
            head: preview.head,
            episodeHash: preview.memory.episodeHash,
          }),
        );
      if (result.episodeHash !== preview.memory.episodeHash) throw Error();
      notify(
        result.changed
          ? "Observation captured. Inspect memory.captured in the flight."
          : "Already captured.",
      );
    } catch {
      notify("Capture unconfirmed. Inspect the latest flight before retrying.");
    } finally {
      set(undefined);
      await client.invalidateQueries();
      wait(false);
    }
  }
  return (
    <section className="panel stack immunity-record">
      <div className="line">
        <h2>
          <Sigil name="immunity" /> Engineering Immunity
        </h2>
        <Status value={m?.status} />
      </div>
      <Fields
        entries={{
          "Comparable observations": m?.comparable,
          Failures: m?.failures,
          "Verified knowledge": m?.verified,
          "Next action": human(loop?.recommendation),
        }}
      />
      <p>
        Same target, base and rule · up to 256 revalidated observations. Memory
        is evidence, not executable regression protection.
      </p>
      {m?.references.length ? (
        <Json title="Related mission IDs" value={m.references} />
      ) : null}
      <button
        className="btn"
        disabled={
          !admin ||
          !loop?.head ||
          !m?.episodeHash ||
          m.status === "captured" ||
          busy
        }
        onClick={() => set(loop)}
      >
        Review capture
      </button>
      {!admin && <small>Administrator access required for capture.</small>}
      {message && <Notice>{message}</Notice>}
      {preview && (
        <Modal
          title="Capture this observation?"
          description="Commit the exact preview to local memory and append one audit event. This does not authorize repair."
          open
          close={() => !busy && set(undefined)}
        >
          <pre>{JSON.stringify(preview.memory.episode, null, 2)}</pre>
          <button
            className="btn primary"
            disabled={busy || preview.head !== loop?.head}
            onClick={() => void save()}
          >
            Confirm capture
          </button>
        </Modal>
      )}
    </section>
  );
}
export default function Quality() {
  const { packet: p, id, admin } = useWorkspace(),
    client = useQueryClient();
  const [input, set] = useState(""),
    [decision, review] = useState<z.infer<typeof signed>>(),
    [msg, notify] = useState(""),
    [busy, wait] = useState(false);
  if (!p)
    return (
      <div className="stack">
        <Notice>
          No consistent evidence packet. Select a mission or refresh. This is
          not a passing gate.
        </Notice>
        <Trust />
      </div>
    );
  const proof = p.proof,
    reg = proof?.regression;
  const current =
    admin &&
    decision &&
    proof &&
    decision.proof === proof.proof &&
    decision.candidate === proof.candidate &&
    decision.base === proof.base &&
    decision.missionId === id &&
    p.classification === "pending_review" &&
    p.freshness === "current";
  async function submit() {
    if (!current || !decision || busy) return;
    wait(true);
    try {
      z.object({
        action: z.literal(decision.action),
        missionId: z.literal(id),
        mergeAllowed: z.literal(false),
      }).parse(await post(`/v1/missions/${id}/decisions`, decision));
      notify("Review recorded. No merge permission granted.");
    } catch {
      notify(
        "Decision unconfirmed. Check the current passport before retrying.",
      );
    } finally {
      review(undefined);
      await client.invalidateQueries();
      wait(false);
    }
  }
  return (
    <div className="stack passport-page">
      <section className="panel passport stack" data-verdict={p.classification}>
        <div className="passport-face">
          <div className="stack">
            <div className="line">
              <span className="eyebrow">
                <Sigil
                  name="passport"
                  size={25}
                  state={
                    p.classification === "verified_live"
                      ? "verified"
                      : p.classification === "denied"
                        ? "blocked"
                        : p.classification === "invalid"
                          ? "failed"
                          : "inactive"
                  }
                />
                REPAIR PASSPORT
              </span>
              <Status value={p.classification} />
            </div>
            <h2>
              {p.classification === "verified_live"
                ? "Signed live proof"
                : human(p.classification) + " · not live verified"}
            </h2>
            <div className="passport-id mono">
              Mission · {id}
              <br />
              Revision · {p.revision ?? "Unknown"}
            </div>
            <p>Mission evidence only. Automatic merge disabled.</p>
            <div className="actions">
              <Export
                name={`${id}.json`}
                content={JSON.stringify(p, null, 2)}
              />
              <Export
                name={`${id}.md`}
                content={`# Repair Passport · ${id}\n\n${p.classification} · ${p.freshness}\n\nRevision: ${p.revision ?? "unknown"}\n\nGate: ${proof?.sonar.gate ?? "unknown"} (${proof?.sonar.source ?? "unknown"})\n\nBaseline failures: ${reg?.beforeFailures ?? "unknown"} → ${reg?.afterFailures ?? "unknown"}\n\nDigest: ${p.sha256}\n\nAutomatic merge disabled.`}
              />
            </div>
          </div>
          <div className="passport-stamp">
            <Fingerprint size={68} strokeWidth={1.15} aria-hidden="true" />
            <span>Signature</span>
            <strong>
              {proof?.signatureVerified ? "Checked" : "Not verified"}
            </strong>
          </div>
        </div>
        <Fields
          entries={{
            Freshness: p.freshness,
            "Flight integrity": p.flight.integrity,
            Decision: proof?.decision,
            "SonarQube gate": proof?.sonar.gate,
          }}
        />
        <div className="passport-id mono">Packet SHA-256 · {p.sha256}</div>
        <details>
          <summary>Patch and candidate fingerprints</summary>
          <Fields
            entries={{
              "Patch SHA-256": proof?.patch,
              "Candidate SHA-256": proof?.candidate,
            }}
          />
        </details>
        <Json value={p} title="Inspect evidence packet" />
      </section>
      <div className="split">
        <section className="panel stack">
          <h2>Independent checks</h2>
          <div className="passport-delta">
            <span>Failures</span>
            <strong>
              {reg?.beforeFailures ?? "Unknown"} →{" "}
              {reg?.afterFailures ?? "Unknown"}
            </strong>
          </div>
          <Fields
            entries={{
              Comparison: "Baseline → candidate",
              Tests: reg?.tests,
              Skipped: reg?.skipped,
              "Suite digest": reg?.suite,
              Scope: proof?.scope,
            }}
          />
        </section>
        <section className="panel stack">
          <h2 className="inline">
            <ShieldCheck size={19} />
            SonarQube
          </h2>
          <Fields
            entries={{
              Source: proof?.sonar.source,
              "Recorded gate": proof?.sonar.gate,
              "Analysis digest": proof?.sonar.analysisHash,
            }}
          />
          <p>Mission evidence only. No claim about the current main branch.</p>
        </section>
      </div>
      {p.classification === "pending_review" && (
        <section className="panel stack">
          <h2>Signed decision</h2>
          <p>
            Administrator only. Paste an externally signed envelope, never a
            private key.
          </p>
          <textarea
            aria-label="Signed decision JSON"
            value={input}
            disabled={!admin}
            onChange={(e) => set(e.target.value)}
          />
          <button
            className="btn"
            disabled={!admin || !input}
            onClick={() => {
              try {
                const d = signed.parse(JSON.parse(input));
                if (
                  d.missionId !== id ||
                  d.proof !== proof?.proof ||
                  d.candidate !== proof.candidate ||
                  d.base !== proof.base
                )
                  throw Error();
                review(d);
                set("");
              } catch {
                notify("Envelope does not match this candidate.");
              }
            }}
          >
            Inspect signed decision
          </button>
        </section>
      )}
      {decision && (
        <Modal
          open
          title={`Confirm ${decision.action}`}
          description={`Mission ${id}. Verify the candidate digest. No automatic merge.`}
          close={() => !busy && review(undefined)}
        >
          <code>{decision.candidate}</code>
          {!current && (
            <Notice>
              Evidence changed. Close and review the current passport.
            </Notice>
          )}
          <button
            className="btn primary"
            disabled={busy || !current}
            onClick={() => void submit()}
          >
            Submit signed decision
          </button>
        </Modal>
      )}
      {msg && <Notice>{msg}</Notice>}
      <Memory key={id} />
      <Trust />
    </div>
  );
}
