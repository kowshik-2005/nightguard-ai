import { useState } from "react";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Hand,
  Moon,
  ShieldCheck,
  Workflow,
  Terminal,
  Check,
} from "lucide-react";
import { post, useRead } from "../api";
import { Sigil } from "../Sigil";
import { useWorkspace } from "../workspace";
import "./contract.css";

const modes = [
  ["manual", Hand, "Approve each task individually."],
  ["assisted", ShieldCheck, "Approve adapters and repair."],
  ["auto", Workflow, "Run checks once. Repair still needs approval."],
  ["night", Moon, "Repeat checks through the window. Repair stays gated."],
] as const;
const work = ["repository", "impact", "adapters", "repair"] as const;
const risks = { repository: 10, impact: 15, adapters: 20, repair: 70 };
const policy = z.object({
  repository: z.literal("nightguard-local"),
  objective: z.enum(["inspect", "maintain"]),
  mode: z.enum(["manual", "assisted", "auto", "night"]),
  tasks: z.array(z.enum(work)).min(1),
  start: z.iso.datetime(),
  hours: z.union([z.literal(6), z.literal(8), z.literal(12)]),
  risk: z.int().min(0).max(100),
  requests: z.int().min(0).max(1),
  costMicros: z.int().nonnegative().nullable(),
});
const schedule = z.object({
  id: z.uuid(),
  version: z.int().positive(),
  cursor: z.int().nonnegative().optional(),
  policy,
  approved: z.boolean(),
  reserved: z.int().nonnegative(),
  state: z.enum([
    "draft",
    "scheduled",
    "active",
    "paused",
    "cancelled",
    "completed",
    "review_required",
  ]),
  intent: z.enum(work).optional(),
  revision: z.string().optional(),
});
type Policy = z.infer<typeof policy>;
type Schedule = z.infer<typeof schedule>;
// Approval survives automatic checks until the runner consumes it at intent.
function approvalTarget({ cursor, policy: p, reserved }: Schedule) {
  if (cursor === undefined || new Set(p.tasks).size !== p.tasks.length) return;
  const start = p.mode === "night" ? cursor % p.tasks.length : cursor;
  const task = p.tasks
    .slice(start)
    .find(
      (t) =>
        p.mode === "manual" ||
        t === "repair" ||
        (p.mode === "assisted" && t === "adapters"),
    );
  if (task === "repair" && (reserved >= p.requests || p.costMicros !== null))
    return;
  return task;
}
type Review = {
  action: string;
  target?: Schedule;
  config: Policy;
  explanation: string;
};
const end = (p: Policy) => Date.parse(p.start) + p.hours * 3600000;
const explain: Record<string, string> = {
  configure: "Save a new draft. This does not schedule or launch work.",
  start: "Schedule this window. An operator must launch the runner separately.",
  resume:
    "Return to scheduled status. Check the runner separately; prior approval is cleared.",
  approve:
    "Authorize the next gated task. If repair is included, approval pins the current revision. This is not merge approval.",
  pause:
    "Pause scheduling and clear approval. Unresolved work can block resume.",
  cancel:
    "End this schedule permanently. Work already performed is not reverted.",
};
function Summary({ p }: { p: Policy }) {
  return (
    <div className="ct-summary">
      <strong>
        {p.repository} · {p.objective} / {p.mode}
      </strong>
      <span>{p.tasks.join(" → ")}</span>
      <span>
        {new Date(p.start).toLocaleString()} –{" "}
        {new Date(end(p)).toLocaleString()} ({p.hours}h local)
      </span>
      <span>
        Risk ≤ {p.risk} · Requests ≤ {p.requests} ·{" "}
        {p.costMicros === null ? "No cost cap" : `${p.costMicros} micros max`}
      </span>
      {p.tasks.includes("repair") && (
        <small>
          {p.costMicros !== null
            ? "A numeric cost cap blocks repair."
            : "Repair requires separate operator authorization, approval and a matching revision."}
        </small>
      )}
    </div>
  );
}
function Modes({
  value,
  choose,
}: {
  value: Policy["mode"];
  choose: (mode: Policy["mode"]) => void;
}) {
  return (
    <div className="ct-modes">
      {modes.map(([mode, Icon, description]) => (
        <button
          key={mode}
          type="button"
          aria-pressed={value === mode}
          onClick={() => choose(mode)}
        >
          <Icon size={19} />
          <strong>{mode}</strong>
          {value === mode && <Check size={16} />}
          <small>{description}</small>
        </button>
      ))}
    </div>
  );
}
function Builder({
  review,
  disabled,
}: {
  review: (r: Review) => void;
  disabled: boolean;
}) {
  const [mode, choose] = useState<Policy["mode"]>("manual");
  const [tasks, setTasks] = useState<Policy["tasks"]>(["repository"]);
  const [objective, setObjective] = useState<Policy["objective"]>("inspect");
  const [risk, setRisk] = useState(20);
  const [cost, setCost] = useState("0");
  const [error, setError] = useState("");
  const repair = tasks.includes("repair");
  const issue = !tasks.length
    ? "Select at least one task."
    : tasks.some((t) => risks[t] > risk)
      ? "Increase the risk limit or remove tasks above it."
      : repair && (objective !== "maintain" || !tasks.includes("repository"))
        ? "Repair requires Maintain and Repository."
        : "";
  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const date = new Date(String(data.get("start")));
        if (!Number.isFinite(date.getTime()))
          return setError("Enter a valid local start time.");
        const parsed = policy.safeParse({
          repository: "nightguard-local",
          objective,
          mode,
          tasks,
          risk,
          start: date.toISOString(),
          hours: Number(data.get("hours")),
          requests: repair ? 1 : 0,
          costMicros: cost === "" ? null : Number(cost),
        });
        if (issue || !parsed.success || end(parsed.data) <= Date.now())
          return setError(
            issue || "Check the budget and choose a window that has not ended.",
          );
        setError("");
        review({
          action: "configure",
          config: parsed.data,
          explanation: explain["configure"]!,
        });
      }}
    >
      <h2>
        <Sigil name="contract" /> New engineering contract
      </h2>
      <fieldset disabled={disabled}>
        <Modes value={mode} choose={choose} />
        <div className="ct-fields">
          <label>
            Repository
            <input value="nightguard-local" readOnly />
          </label>
          <label>
            Objective
            <select
              value={objective}
              onChange={(e) =>
                setObjective(
                  e.target.value === "maintain" ? "maintain" : "inspect",
                )
              }
            >
              <option value="inspect">Inspect</option>
              <option value="maintain">Maintain</option>
            </select>
          </label>
          <label>
            Start · local time
            <input type="datetime-local" required name="start" />
          </label>
          <label>
            Window
            <select name="hours">
              {[6, 8, 12].map((h) => (
                <option key={h} value={h}>
                  {h} hours
                </option>
              ))}
            </select>
          </label>
        </div>
        <strong>Task scope · minimum risk</strong>
        <div className="ct-tasks">
          {work.map((task) => (
            <label key={task}>
              <input
                type="checkbox"
                checked={tasks.includes(task)}
                onChange={() =>
                  setTasks(
                    work.filter((t) =>
                      t === task ? !tasks.includes(t) : tasks.includes(t),
                    ),
                  )
                }
              />
              {task} <span>{risks[task]}</span>
            </label>
          ))}
        </div>
        <div className="ct-fields">
          <label>
            Risk limit · {risk}/100
            <input
              type="range"
              min={0}
              max={100}
              value={risk}
              onChange={(e) => setRisk(Number(e.target.value))}
            />
          </label>
          <label>
            Requests · set by scope
            <input readOnly value={repair ? 1 : 0} />
          </label>
          <label>
            Cost cap · micros
            <input
              type="number"
              min={0}
              max={Number.MAX_SAFE_INTEGER}
              step={1}
              placeholder="Uncapped"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
          </label>
        </div>
        <small>
          Leave cost blank for no cap. Any numeric cap, including zero, blocks
          repair. No mode permits merging.
        </small>
        {(issue || error) && <small role="alert">{issue || error}</small>}
        <button type="submit" className="btn primary" disabled={!!issue}>
          Review draft
        </button>
      </fieldset>
    </form>
  );
}

export default function Contract() {
  const { shift, selectShift, admin } = useWorkspace();
  const client = useQueryClient();
  const query = useRead(`/v1/schedules/${shift}`, schedule, !!shift);
  const s = shift && query.data?.id === shift ? query.data : undefined;
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const running = s?.state === "scheduled" || s?.state === "active";
  const editable = s?.state === "draft" || s?.state === "paused";
  const expired = s && end(s.policy) <= Date.now();
  const gate =
    s && running && !expired && !s.approved && !s.intent
      ? approvalTarget(s)
      : undefined;
  const stale =
    review?.target &&
    (query.isError ||
      s?.id !== review.target.id ||
      s?.version !== review.target.version ||
      (review.action === "approve" &&
        (!gate ||
          gate !== approvalTarget(review.target) ||
          s.cursor !== review.target.cursor ||
          s.policy.mode !== review.target.policy.mode)));
  function request(action: string) {
    if (!s || (action === "approve" && !gate)) return;
    const mode = modes.find(([name]) => action === `mode:${name}`)?.[0];
    setReview({
      action,
      target: s,
      config: mode ? { ...s.policy, mode } : s.policy,
      explanation:
        action === "approve"
          ? `Approval target: ${gate}. ${explain.approve}`
          : (explain[action] ??
            "Change the mode and clear approval. The window and budgets stay unchanged."),
    });
  }
  async function submit() {
    if (!admin || busy || !review || stale) return;
    const { target, action, config } = review;
    setBusy(true);
    setMessage("");
    try {
      const result = schedule.parse(
        target
          ? await post(`/v1/schedules/${target.id}/actions`, {
              action,
              expected: target.version,
            })
          : await post("/v1/schedules", config),
      );
      if (
        target &&
        (result.id !== target.id || result.version !== target.version + 1)
      )
        throw new Error();
      if (!target) selectShift(result.id);
      setMessage(
        `Recorded ${action} · ${result.id} · v${result.version} · ${result.state}`,
      );
    } catch {
      setMessage(
        "Could not verify the change. Check access and refresh the schedule before retrying; the version or policy may have changed.",
      );
    } finally {
      setReview(null);
      await client.invalidateQueries();
      setBusy(false);
    }
  }
  return (
    <div className="ct-root">
      {!admin && (
        <p>
          Read only · Administrator access is required to configure or change a
          schedule.
        </p>
      )}
      {message && (
        <div role="status" className="panel">
          {message}
        </div>
      )}
      {!shift ? (
        <small>
          Select a schedule to manage it, or create a new draft below.
        </small>
      ) : query.isError ? (
        <p role="alert">Schedule unavailable. Refresh before changing it.</p>
      ) : !s ? (
        <p>Loading schedule…</p>
      ) : (
        <section className="panel">
          <div className="ct-line">
            <h2>Selected contract</h2>
            <strong>
              {s.state} · v{s.version}
            </strong>
          </div>
          <div className="mono">{s.id}</div>
          <Summary p={s.policy} />
          <p>
            Approval: {s.approved ? "granted" : "not granted"} · Reserved
            requests: {s.reserved}/{s.policy.requests}
            {s.intent && ` · Open intent: ${s.intent}`}
          </p>
          {s.revision && <small>Recorded revision: {s.revision}</small>}
          {expired && <small>Window ended.</small>}
          <fieldset disabled={!admin || busy}>
            {editable && !expired && !s.intent && (
              <>
                <strong>Change mode</strong>
                <Modes
                  value={s.policy.mode}
                  choose={(m) => {
                    if (m !== s.policy.mode) request(`mode:${m}`);
                  }}
                />
              </>
            )}
            <div className="ct-actions">
              {editable &&
                !expired &&
                !s.intent &&
                (s.state === "draft" ? (
                  <button
                    className="btn primary"
                    onClick={() => request("start")}
                  >
                    Start schedule
                  </button>
                ) : (
                  <button
                    className="btn primary"
                    onClick={() => request("resume")}
                  >
                    Resume
                  </button>
                ))}
              {running && !expired && (
                <>
                  {gate && (
                    <button
                      className="btn primary"
                      onClick={() => request("approve")}
                    >
                      Approve
                    </button>
                  )}
                  <button className="btn" onClick={() => request("pause")}>
                    Pause
                  </button>
                </>
              )}
              {(editable || running) && (
                <button
                  className="btn ct-danger"
                  onClick={() => request("cancel")}
                >
                  Cancel schedule
                </button>
              )}
            </div>
          </fieldset>
          {(editable || running) && (
            <div className="ct-launch">
              <strong>
                <Terminal size={16} /> Operator launch
              </strong>
              <small>
                Start or resume only schedules the window. A local operator
                launches the runner separately when scheduled. The schedule
                becomes active when the runner records task intent.
              </small>
              <code>npm run shift -- run {s.id}</code>
            </div>
          )}
        </section>
      )}
      <Builder review={setReview} disabled={!admin || busy} />
      <Dialog.Root
        open={!!review}
        onOpenChange={(open) => {
          if (!open && !busy) setReview(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="ct-overlay" />
          <Dialog.Content className="ct-dialog panel">
            <Dialog.Title>
              Confirm {review?.action.replace(":", " → ")}
            </Dialog.Title>
            <Dialog.Description>{review?.explanation}</Dialog.Description>
            {review?.target && (
              <div className="mono">
                {review.target.id} · v{review.target.version}
              </div>
            )}
            {review && <Summary p={review.config} />}
            {stale && (
              <p role="alert">
                The selected version changed. Close and review again.
              </p>
            )}
            <div className="ct-actions">
              <Dialog.Close className="btn" disabled={busy}>
                Back
              </Dialog.Close>
              <button
                className="btn primary"
                disabled={!admin || busy || !!stale}
                onClick={submit}
              >
                {busy ? "Submitting…" : "Confirm"}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
