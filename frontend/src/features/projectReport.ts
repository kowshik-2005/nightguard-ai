import { z } from "zod";
import { evidenceSchema, hash, uuid } from "../contracts";
import type { Chapter, Entry, Publication, RecordPoint } from "./publication";

const unavailable = "unavailable";
const n = z.int().nonnegative(),
  positive = n.positive(),
  utc = z.iso.datetime();
const revision = z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/);
const rule = z.enum(["invalid-json", "missing-name", "invalid-version"]);
const role = z.enum(["investigator", "repair", "guardian"]);
const memoryKind = z.enum(["history", "failure", "knowledge"]);
const state = z.enum([
  "ready",
  "investigating",
  "preparing",
  "checking",
  "clean",
  "awaiting_artifact",
  "pending_approval",
  "rejected",
  "review_required",
  "failed",
]);
const decision = z.enum(["none", "approve", "deny"]);
const usage = z.object({ inputTokens: n, outputTokens: n, costMicros: n });
const optimization = z
  .object({
    encoding: z.literal("o200k_base"),
    baselineTokens: n,
    inputTokens: n,
    inputBytes: n,
    outputReserve: n,
    tokenLimit: n,
    omitted: n,
  })
  .refine((o) => o.inputTokens <= o.tokenLimit);
const model = z.object({
  provider: z.literal("tirion-openai"),
  model: z
    .string()
    .regex(/^[a-zA-Z0-9][\w.-]{0,95}$/)
    .refine(
      (x) =>
        !/(?:^(?:sk-|gh[pousr]_|github_pat_|AKIA))|secret|password|token/i.test(x),
    ),
  requests: z.literal(1),
  latencyMs: z.number().nonnegative(),
  fallback: z.boolean(),
  usage: usage.nullable(),
  optimization: optimization.optional(),
});

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("Conflicting report evidence");
}
async function digest(text: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

// The server seals the original JSON in insertion order. Verify that first, then
// export only known fields, never the passthrough packet, trace IDs or prompts.
const passport = evidenceSchema
  .transform(async (packet) => {
    const { sha256, ...body } = packet;
    check((await digest(JSON.stringify(body))) === sha256);
    return packet;
  })
  .pipe(
    z.object({
      missionId: uuid,
      state,
      revision: revision.nullable(),
      currentRevision: revision.nullish(),
      terminal: z.boolean().optional(),
      freshness: z.enum(["unknown", "current", "stale"]),
      flight: z.object({
        head: hash.nullable(),
        integrity: z.enum(["legacy", "partial", "chained", "missing"]),
        count: n,
      }),
      trace: z.object({ traceHash: hash, workflowRunHash: hash }).nullish(),
      classification: z.enum([
        "incomplete",
        "invalid",
        "fixture_only",
        "stale",
        "unbound",
        "pending_review",
        "denied",
        "verified_live",
      ]),
      mergeAllowed: z.literal(false),
      sha256: hash,
      proof: z
        .object({
          proof: hash,
          base: hash,
          candidate: hash,
          patch: hash,
          issue: rule,
          cause: z.literal("release-version-invalid"),
          scope: z.literal("version-only"),
          replacement: z
            .string()
            .regex(/^\d+\.\d+\.\d+$/)
            .max(64),
          decision,
          signatureVerified: z.boolean(),
          regression: z.object({
            beforeFailures: n,
            afterFailures: n,
            tests: n,
            skipped: n,
            suite: hash,
            beforeOutput: hash.nullish(),
            afterOutput: hash.nullish(),
          }),
          sonar: z.object({
            source: z.enum(["fixture", "live"]),
            gate: z.literal("OK"),
            analysisHash: hash,
            taskHash: hash,
          }),
          delegation: z.object({ request: hash, response: hash }).nullish(),
        })
        .nullable(),
    }),
  );
const flight = z.object({
  seq: positive,
  utc,
  kind: state.or(
    z.enum([
      "created",
      "revision.bound",
      "intent",
      "read",
      "completed",
      "agent.handoff",
      "reuse",
      "dispatch.unconfirmed",
      "review.approve",
      "review.deny",
      "fixture.submission",
      "cloud.upload-intent",
      "cloud.submission",
      "cloud.verified",
      "memory.captured",
      "checkpoint",
      "workflow.started",
      "workflow.superstep.started",
      "workflow.step.started",
      "workflow.step.retrying",
      "workflow.step.waiting",
      "workflow.step.finished",
      "workflow.step.failed",
      "workflow.model.stream",
      "workflow.checkpointed",
      "workflow.subgraph.checkpointed",
      "workflow.waiting",
      "workflow.finished",
      "workflow.failed",
    ]),
  ),
  role: role.optional(),
  artifactHash: hash.optional(),
});
const summary = z.object({
  id: uuid,
  target: z.enum([
    "repository",
    "fixture",
    "candidate",
    "rejected",
    "malformed",
    "clean",
    "contract",
    "tirion",
    "proof",
  ]),
  state,
  decision,
  integrity: z.enum([
    "incomplete",
    "invalid",
    "stale",
    "unbound",
    "verified",
    "fixture_only",
    "legacy_fixture_unverified",
    "pending_review",
    "denied",
  ]),
  revision: revision.nullish(),
  passport: passport.nullish(),
  flight: z.array(flight).optional(),
  base: hash.optional(),
  candidate: hash.optional(),
  patch: hash.optional(),
  proof: hash.optional(),
  analysis: z
    .string()
    .regex(/^[\w-]{1,128}$/)
    .transform(digest)
    .optional(),
  reason: z
    .enum([
      "docker-check-failed",
      "manifest-checks-only",
      "unresolved-or-out-of-scope",
      "live-sonar-not-configured",
      "fixture-proof-only",
      "proof-incomplete",
      "exact-analysis-and-regression",
    ])
    .optional(),
  beforeFailures: n.optional(),
  afterFailures: n.optional(),
  retries: n.optional(),
  reused: n.optional(),
  repairIntent: utc.optional(),
  findings: z
    .array(z.object({ rule, priority: n, path: z.literal("package.json") }))
    .max(3),
  memoryCapture: z
    .object({ kind: memoryKind, seq: positive, utc, episodeHash: hash })
    .nullish(),
  model: model.nullish(),
  mergeAllowed: z.literal(false).optional(),
});
type Row = z.infer<typeof summary>;
const daily = z.object({
  day: z.iso.date(),
  cutoff: utc,
  timezone: z.literal("UTC").optional(),
  truncated: z.boolean(),
  mergeAllowed: z.literal(false),
  nextPage: z.null().optional(),
  reportDigest: hash.optional(),
  rows: z.array(summary).max(100),
  counts: z.partialRecord(state, n).optional(),
  engineering: z.object({
    blocked: z.array(uuid),
    awaitingReview: z.array(uuid),
    verified: n,
    measuredRequests: n,
    findings: z.array(z.object({ rule, count: positive })),
    learning: z.object({ captured: n, reviewedKnowledge: n, failures: n }),
  }),
  spending: z
    .object({
      reservations: n,
      unresolved: n,
      costMicros: n.nullable(),
      providerTokens: n.nullable(),
    })
    .nullish(),
});
const task = z.enum(["repository", "impact", "adapters", "repair"]);
const shiftEvent = z.object({
  version: positive,
  utc,
  kind: z.enum([
    "configured",
    "pause",
    "start",
    "resume",
    "cancel",
    "approve",
    "mode:manual",
    "mode:assisted",
    "mode:auto",
    "mode:night",
    "intent",
    "linked",
    "receipt",
    "restart",
    "waiting",
    "pressure",
    "blocked",
    "approval-needed",
    "budget-exhausted",
    "interrupted",
    "failure",
    "dead-letter",
    "deadline",
  ]),
  task: task.optional(),
  missionId: uuid.optional(),
  receipt: hash.optional(),
});
const shift = z.object({
  id: uuid,
  head: hash,
  nextPage: z.null().optional(),
  reportDigest: hash.optional(),
  state: z.enum([
    "draft",
    "scheduled",
    "active",
    "paused",
    "cancelled",
    "completed",
    "review_required",
  ]),
  mergeAllowed: z.literal(false),
  policy: z.object({
    repository: z.literal("nightguard-local"),
    mode: z.enum(["manual", "assisted", "auto", "night"]),
    objective: z.enum(["inspect", "maintain"]),
    tasks: z.array(task),
    start: utc,
    hours: z.union([z.literal(6), z.literal(8), z.literal(12)]),
    risk: n.max(100),
    requests: n.max(1),
    costMicros: n.nullable(),
  }),
  elapsedMs: n,
  activeTaskMs: n,
  started: n.optional(),
  finished: n.optional(),
  deadline: n,
  lastHeartbeat: n.optional(),
  lastCheckpoint: hash.optional(),
  tasks: n,
  waitingSamples: n,
  blocked: n,
  restarts: n,
  remainingRequests: n,
  linkedMissions: n,
  findings: n,
  rejected: n,
  verified: n,
  pending: z.array(uuid),
  gate: z.literal("OK").nullable(),
  timeline: z.array(shiftEvent).optional(),
  recentMissions: z.array(summary).max(5),
  allMissions: z.array(summary).optional(),
  agentMeasuredMs: z.object({
    investigator: n.nullable(),
    repair: z.number().nonnegative().nullable(),
    guardian: n.nullable(),
  }),
  recentFixtureChecks: z
    .array(
      z.object({
        language: z.enum(["typescript", "javascript"]),
        rule: z.enum([
          "exclusive-quota-boundary",
          "expense-added-not-deducted",
        ]),
        baseHash: hash,
        candidateHash: hash,
        passed: z.boolean(),
      }),
    )
    .nullish(),
  route: model.nullish(),
  actualUsage: usage.nullish(),
  context: z.object({
    samples: n,
    savedLocalTokens: z.int().nullable(),
    latestProvenance: z
      .object({
        contextHash: hash,
        locations: z.array(z.object({ line: n, score: z.number() })).max(8),
        episodes: z
          .array(
            z.object({
              mission: uuid,
              kind: memoryKind,
              rule: rule.or(z.literal("no-finding")),
            }),
          )
          .max(12),
      })
      .nullish(),
  }),
});
type Shift = z.infer<typeof shift>;
const blocked = (r: Row) =>
  ["review_required", "rejected", "failed", "awaiting_artifact"].includes(
    r.state,
  );
const waiting = (r: Row) =>
  r.state === "pending_approval" && r.decision === "none";
const verified = (r: Row) => r.integrity === "verified";
// Async field validation can settle in different orders. Normalize object keys,
// not array order: journal position is meaningful. Never do this to a source seal.
function ordered(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(ordered);
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.keys(v)
        .sort((a, b) => a.localeCompare(b, "en"))
        .map((k) => [k, ordered((v as Record<string, unknown>)[k])]),
    );
  return v;
}
const same = (a: unknown, b: unknown) =>
  JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
const ids = (rows: Row[]) => rows.map((r) => r.id);
const occurrences = (rows: Row[]) =>
  rule.options
    .map((name) => ({
      rule: name,
      count: rows.filter((r) => r.findings.some((f) => f.rule === name)).length,
    }))
    .filter((f) => f.count);

function validateRow(r: Row) {
  const p = r.passport,
    proof = p?.proof;
  check(new Set(r.findings.map((f) => f.rule)).size === r.findings.length);
  if (r.flight) {
    check(r.flight.every((e, i, a) => !i || e.seq > a[i - 1].seq));
    if (p) check(p.flight.count === r.flight.length);
    const capture = r.flight.filter((e) => e.kind === "memory.captured").at(-1);
    check(
      capture?.seq === r.memoryCapture?.seq &&
        capture?.utc === r.memoryCapture?.utc &&
        capture?.artifactHash === r.memoryCapture?.episodeHash,
    );
    check(
      r.reused === undefined ||
        r.reused === r.flight.filter((e) => e.kind === "reuse").length,
    );
    if (r.repairIntent)
      check(
        r.flight.some(
          (e) =>
            e.kind === "intent" &&
            e.role === "repair" &&
            e.utc === r.repairIntent,
        ),
      );
    const reviews = r.flight.filter((e) => e.kind.startsWith("review."));
    check(
      r.decision === "none"
        ? !reviews.length
        : reviews.length === 1 && reviews[0].kind === `review.${r.decision}`,
    );
  }
  if (!p) {
    check(!["verified", "pending_review", "denied"].includes(r.integrity));
    return;
  }
  check(
    p.missionId === r.id &&
      (r.revision === undefined || r.revision === p.revision),
  );
  const classification = verified(r) ? "verified_live" : r.integrity;
  check(
    classification === p.classification ||
      (classification === "legacy_fixture_unverified" &&
        p.classification === "invalid"),
  );
  check(
    ["invalid", "stale", "unbound"].includes(r.integrity)
      ? r.state === "review_required"
      : r.state === p.state,
  );
  if (p.currentRevision !== undefined)
    check(
      p.freshness ===
        (!p.currentRevision || !p.revision
          ? "unknown"
          : p.currentRevision === p.revision
            ? "current"
            : "stale"),
    );
  if (proof) {
    const test = proof.regression;
    check(
      proof.decision === r.decision &&
        proof.signatureVerified === (r.decision !== "none"),
    );
    for (const field of ["proof", "base", "candidate", "patch"] as const)
      check(r[field] === undefined || r[field] === proof[field]);
    check(
      (r.beforeFailures === undefined ||
        test.beforeFailures === r.beforeFailures) &&
        (r.afterFailures === undefined ||
          test.afterFailures === r.afterFailures),
    );
    check(r.analysis === undefined || r.analysis === proof.sonar.analysisHash);
    check(
      proof.issue === "invalid-version" &&
        r.findings.some((f) => f.rule === proof.issue),
    );
    check(
      test.beforeFailures === 1 &&
        test.afterFailures === 0 &&
        test.skipped === 0 &&
        test.tests === 2,
    );
    check(
      proof.sonar.source === "fixture"
        ? r.target === "proof" &&
            p.classification === "fixture_only" &&
            r.decision === "none"
        : r.target === "tirion",
    );
  } else check(["incomplete", "invalid"].includes(p.classification));
  if (
    ["verified_live", "pending_review", "denied"].includes(p.classification)
  ) {
    check(
      proof?.sonar.source === "live" &&
        p.state === "pending_approval" &&
        p.terminal &&
        p.trace &&
        p.currentRevision === p.revision,
    );
    check(
      p.freshness === "current" &&
        p.revision &&
        p.flight.integrity === "chained" &&
        p.flight.head &&
        p.flight.count,
    );
    check(
      r.decision ===
        (verified(r) ? "approve" : r.integrity === "denied" ? "deny" : "none"),
    );
    if (r.flight) {
      const submitted = r.flight.find((e) => e.kind === "cloud.submission");
      const accepted = r.flight.find((e) => e.kind === "cloud.verified");
      const review = r.flight.find((e) => e.kind.startsWith("review."));
      check(
        submitted &&
          accepted &&
          submitted.seq < accepted.seq &&
          (!review || accepted.seq < review.seq),
      );
    }
  }
}

function validateDay(d: z.infer<typeof daily>) {
  const { rows, engineering: e, spending } = d;
  check(
    same(e.blocked, ids(rows.filter(blocked))) &&
      same(e.awaitingReview, ids(rows.filter(waiting))),
  );
  check(
    e.verified === rows.filter(verified).length &&
      e.measuredRequests === rows.filter((r) => r.model).length,
  );
  const patterns = occurrences(rows);
  check(
    e.findings.length === patterns.length &&
      patterns.every((f) => e.findings.some((g) => same(f, g))),
  );
  check(
    e.learning.captured === rows.filter((r) => r.memoryCapture).length &&
      e.learning.failures ===
        rows.filter((r) => r.memoryCapture?.kind === "failure").length &&
      e.learning.reviewedKnowledge ===
        rows.filter((r) => verified(r) && r.memoryCapture?.kind === "knowledge")
          .length,
  );
  if (d.counts)
    for (const name of state.options)
      check(
        (d.counts[name] ?? 0) === rows.filter((r) => r.state === name).length,
      );
  if (spending)
    check(
      spending.unresolved <= spending.reservations &&
        ((spending.reservations && !spending.unresolved) ||
          (spending.costMicros === null && spending.providerTokens === null)),
    );
}
const blockers = [
  "blocked",
  "failure",
  "dead-letter",
  "pressure",
  "approval-needed",
];
function validateShift(s: Shift, rows: Row[]) {
  const repairs = rows.filter((r) => r.target === "tirion"),
    latest = repairs.at(-1);
  check(
    rows.length === s.linkedMissions &&
      s.findings === rows.reduce((n, r) => n + r.findings.length, 0),
  );
  check(
    s.rejected === repairs.filter((r) => r.state === "rejected").length &&
      s.verified === repairs.filter(verified).length &&
      same(s.pending, ids(repairs.filter(waiting))),
  );
  check(s.gate === (latest && verified(latest) ? "OK" : null));
  check(
    same(s.route ?? null, latest?.model ?? null) &&
      same(s.actualUsage ?? null, s.route?.usage ?? null),
  );
  check(
    s.remainingRequests <= s.policy.requests &&
      s.deadline === Date.parse(s.policy.start) + s.policy.hours * 3600000,
  );
  check(
    s.elapsedMs ===
      (s.started
        ? (s.finished ?? s.lastHeartbeat ?? s.started) - s.started
        : 0),
  );
  if (s.allMissions) check(same(s.recentMissions, rows.slice(-5)));
  if (s.timeline) {
    const t = s.timeline;
    check(t.every((e, i) => e.version === i + 1));
    check(
      same(
        [
          ...new Set(
            t.filter((e) => e.kind === "linked").map((e) => e.missionId),
          ),
        ],
        ids(rows),
      ),
    );
    check(
      s.tasks === t.filter((e) => e.kind === "receipt").length &&
        s.blocked === t.filter((e) => blockers.includes(e.kind)).length,
    );
    check(
      s.restarts === t.filter((e) => e.kind === "restart").length &&
        s.waitingSamples === t.filter((e) => e.kind === "waiting").length,
    );
  }
}

const entry = (
  label: string,
  value: string | number | null | undefined,
  ref: string,
): Entry => ({ label, value: String(value ?? unavailable), ref });
const time = (ms?: number) =>
  ms === undefined ? unavailable : new Date(ms).toISOString();
const ms = (value?: number | null) =>
  value == null ? unavailable : `${value} ms`;
function mission(r: Row): Publication["missions"][number] {
  const p = r.passport,
    proof = p?.proof,
    test = proof?.regression,
    sonar = proof?.sonar;
  const fact = (label: string, value?: string | number | null) =>
    entry(label, value, r.id);
  const capture = r.memoryCapture;
  const entries = [
    fact(
      "Findings",
      r.findings
        .map((f) => `P${f.priority} · ${f.path} · ${f.rule}`)
        .join("; ") || (r.base ? "None reported" : unavailable),
    ),
    fact("Cause", proof?.cause),
    fact("Guardian verdict", r.reason),
    fact("Patch scope", proof && `${proof.scope} · ${proof.replacement}`),
    fact(
      "Failures · baseline → candidate",
      `${r.beforeFailures ?? test?.beforeFailures ?? unavailable} → ${r.afterFailures ?? test?.afterFailures ?? unavailable}`,
    ),
    fact(
      "Regression",
      test &&
        `${test.tests} tests · ${test.skipped} skipped · suite ${test.suite}`,
    ),
    fact("Sonar gate", sonar && `${sonar.gate} · ${sonar.source}`),
    fact("Task SHA-256", sonar?.taskHash),
    fact("Analysis SHA-256", sonar?.analysisHash ?? r.analysis),
    fact("Revision", r.revision ?? p?.revision),
    fact("Base SHA-256", r.base ?? proof?.base),
    fact("Candidate SHA-256", r.candidate ?? proof?.candidate),
    fact("Patch SHA-256", r.patch ?? proof?.patch),
    fact("Proof SHA-256", r.proof ?? proof?.proof),
    fact("Passport SHA-256", p?.sha256),
    fact("Passport status", p && `${p.classification} · ${p.freshness}`),
    fact(
      "Review",
      `${r.decision} · signature ${proof ? (proof.signatureVerified ? "verified by source" : "not verified") : unavailable}`,
    ),
    fact(
      "Flight chain",
      p &&
        `${p.flight.integrity} · ${p.flight.count} events · ${p.flight.head ?? unavailable}`,
    ),
    fact(
      "Memory capture",
      capture &&
        `${capture.kind} · ${capture.utc} · #${capture.seq} · ${capture.episodeHash}`,
    ),
    fact(
      "Read retries / reused receipts",
      `${r.retries ?? unavailable} / ${r.reused ?? unavailable}`,
    ),
  ];
  if (proof?.delegation)
    entries.push(
      fact("Request SHA-256", proof.delegation.request),
      fact("Response SHA-256", proof.delegation.response),
    );
  if (test)
    entries.push(
      fact("Baseline output SHA-256", test.beforeOutput),
      fact("Candidate output SHA-256", test.afterOutput),
    );
  return {
    id: r.id,
    target: r.target,
    state: r.state,
    integrity: r.integrity,
    entries,
  };
}

function chronology(rows: Row[], s?: Shift): RecordPoint[] {
  const points: RecordPoint[] = (s?.timeline ?? []).map((e) => ({
    utc: e.utc,
    kind: e.kind,
    ref: `${s!.id} · v${e.version}`,
    detail: ["Shift", e.task, e.missionId, e.receipt]
      .filter(Boolean)
      .join(" · "),
  }));
  for (const r of rows) {
    for (const e of r.flight ?? [])
      points.push({
        utc: e.utc,
        kind: e.kind,
        ref: `${r.id} · #${e.seq}`,
        detail: [r.target, e.role, e.artifactHash].filter(Boolean).join(" · "),
      });
    if (!r.flight) {
      if (r.repairIntent)
        points.push({
          utc: r.repairIntent,
          kind: "intent",
          ref: r.id,
          detail: "Repair",
        });
      const c = r.memoryCapture;
      if (c)
        points.push({
          utc: c.utc,
          kind: "memory.captured",
          ref: `${r.id} · #${c.seq}`,
          detail: c.kind,
        });
    }
  }
  return points.sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc));
}

function decisions(rows: Row[], s?: Shift) {
  const list: Entry[] = [];
  if (s && (s.blocked || s.state === "review_required"))
    list.push(
      entry(
        "P0 · Reconcile shift",
        `${s.blocked} blocker events. Inspect the last checkpoint and any uncertain intent before further work.`,
        s.head,
      ),
    );
  for (const r of rows) {
    if (
      ["failed", "review_required"].includes(r.state) ||
      r.integrity === "denied" ||
      r.decision === "deny"
    )
      list.push(
        entry(
          "P0 · Hold repair",
          `${r.state} · ${r.integrity}. Reconcile evidence and the review record. Do not redispatch.`,
          r.id,
        ),
      );
    else if (r.state === "rejected")
      list.push(
        entry(
          "P1 · Inspect rejection",
          r.reason ?? "Review the Guardian receipt and candidate scope.",
          r.id,
        ),
      );
    else if (r.state === "awaiting_artifact")
      list.push(
        entry(
          "P1 · Request a candidate",
          "Check the finding and permitted scope before supplying an artifact.",
          r.id,
        ),
      );
    else if (waiting(r))
      list.push(
        entry(
          "P1 · Review evidence",
          r.integrity === "pending_review"
            ? "Inspect the proof and make an independent review decision."
            : "No verified live decision. Inspect missing checks or fixture limits.",
          r.id,
        ),
      );
    else if (verified(r))
      list.push(
        entry(
          "P2 · Review handoff",
          "Approval recorded. Check the current revision before any separate release decision.",
          r.id,
        ),
      );
  }
  return list.sort((a, b) => a.label.charCodeAt(1) - b.label.charCodeAt(1));
}

type Day = z.infer<typeof daily>;
function chapters(rows: Row[], ref: string, s?: Shift, d?: Day): Chapter[] {
  const result: Chapter[] = [];
  const add = (title: string, intro: string, entries: Entry[]) =>
    result.push({ title, intro, entries });
  const fact = (label: string, value?: string | number | null) =>
    entry(label, value, ref);
  const tally = (key: "reused" | "retries") =>
    rows.every((r) => r[key] != null)
      ? rows.reduce((n, r) => n + r[key]!, 0)
      : null;
  const count = (kind: string) =>
    s?.timeline?.filter((e) => e.kind === kind).length;
  const patterns = occurrences(rows),
    candidates = rows.filter((r) => r.candidate),
    captured = rows.filter((r) => r.memoryCapture);
  const handoffs = (name: z.infer<typeof role>) => [
    fact(
      "Recorded handoffs",
      rows.every((r) => r.flight)
        ? rows
            .flatMap((r) => r.flight!)
            .filter((e) => e.kind === "agent.handoff" && e.role === name).length
        : null,
    ),
    fact(
      name === "repair"
        ? "Model latency"
        : name === "guardian"
          ? "Adapter check time"
          : "Impact analysis time",
      ms(s?.agentMeasuredMs[name]),
    ),
  ];
  add(
    "Investigator",
    "Manifest findings are grouped by rule. Counts do not establish root cause.",
    [
      ...handoffs("investigator"),
      fact("Baselines recorded", rows.filter((r) => r.base).length),
      ...patterns.map((f) => fact(f.rule, f.count)),
    ],
  );
  add(
    "Repair Agent",
    "An intent is not a receipt. A candidate is not a verified repair.",
    [
      ...handoffs("repair"),
      fact(
        "Repair intents recorded",
        rows.filter((r) => r.repairIntent).length,
      ),
      fact("Candidate hashes", candidates.length),
      fact("Patch hashes", rows.filter((r) => r.patch).length),
    ],
  );
  add(
    "Quality Guardian",
    "Fixture checks stay separate from signed live review.",
    [
      ...handoffs("guardian"),
      fact("Rejections", rows.filter((r) => r.state === "rejected").length),
      fact(
        "Fixture-only proofs",
        rows.filter((r) => r.integrity === "fixture_only").length,
      ),
      fact("Verified live", rows.filter(verified).length),
      ...(s?.recentFixtureChecks ?? []).map((c) =>
        entry(
          `Fixture · ${c.language}`,
          `${c.rule} · ${c.passed ? "passed" : "failed"}`,
          c.candidateHash,
        ),
      ),
    ],
  );
  add(
    "Engineering loop",
    "Recorded evidence by stage, not a claim that every mission completed the loop.",
    [
      fact(
        "Predict",
        `${patterns.reduce((n, f) => n + f.count, 0)} reported findings`,
      ),
      fact(
        "Compete",
        `${candidates.length} missions with candidates. Alternative comparisons ${unavailable}.`,
      ),
      fact(
        "Prove",
        `${rows.filter(verified).length} verified live · ${rows.filter(waiting).length} awaiting review`,
      ),
      fact("Immunize", `${captured.length} recorded memory captures`),
      fact(
        "Evolve",
        "Changes to learning policy are not evidenced by this report.",
      ),
    ],
  );
  add(
    "Reliability & recovery",
    "Recorded time is not continuous work. Wait samples do not measure idle duration.",
    [
      fact("Read retries", tally("retries")),
      fact("Reused receipts", tally("reused")),
      fact("Restarts", s?.restarts),
      fact("Interruptions", count("interrupted")),
      fact("Pressure samples", count("pressure")),
      fact("Waiting samples", s?.waitingSamples),
      fact("Dead letters", count("dead-letter")),
      fact("Last checkpoint", s?.lastCheckpoint),
      ...(s
        ? [
            fact("Last heartbeat", time(s.lastHeartbeat)),
            fact("Completed tasks", s.tasks),
            fact("Blocker events", s.blocked),
          ]
        : []),
    ],
  );
  const measured = rows.flatMap((r) =>
    r.model ? [{ receipt: r.model, id: r.id }] : [],
  );
  const inputs = measured.flatMap(({ receipt, id }) =>
    receipt.optimization ? [{ id, o: receipt.optimization }] : [],
  );
  add(
    "Token optimization",
    "Local encoding counts are not provider usage or billing savings.",
    [
      fact("Repair input samples", inputs.length),
      ...inputs.map(({ id, o }) =>
        entry(
          o.encoding,
          `${o.baselineTokens} baseline → ${o.inputTokens} input · ${o.tokenLimit} limit · ${o.outputReserve} output reserve · ${o.omitted} omitted`,
          id,
        ),
      ),
      fact("Shift context samples", s?.context.samples),
      fact("Local context tokens saved", s?.context.savedLocalTokens),
    ],
  );
  const provenance = s?.context.latestProvenance;
  add(
    "Context engineering",
    "Latest impact analysis only. No raw source, file contents or prompt is included.",
    [
      fact("Context SHA-256", provenance?.contextHash),
      fact("Ranked locations", provenance?.locations.length),
      fact("Recalled episodes", provenance?.episodes.length),
      ...(provenance?.episodes ?? []).map((e) =>
        entry("Recalled evidence", `${e.kind} · ${e.rule}`, e.mission),
      ),
    ],
  );
  add(
    "Intelligent model routing",
    "Only measured routes are listed. A missing receipt does not prove that no call was sent.",
    [
      fact("Missions with receipts", measured.length),
      ...measured.map(({ id, receipt: m }) =>
        entry(
          m.provider,
          `${m.model} · ${m.requests} request · ${ms(m.latencyMs)} · fallback ${m.fallback ? "yes" : "no"}`,
          id,
        ),
      ),
    ],
  );
  const cost = d?.spending;
  add(
    "Cost & resource management",
    s
      ? "Usage refers to the latest repair receipt, not total shift cost."
      : "UTC ledger reservations are separate from the missions active on this date.",
    [
      ...(s
        ? [
            fact(
              "Requests remaining",
              `${s.remainingRequests} of ${s.policy.requests}`,
            ),
            fact("Policy ceiling · micros", s.policy.costMicros),
            fact("Input tokens", s.actualUsage?.inputTokens),
            fact("Output tokens", s.actualUsage?.outputTokens),
            fact("Cost · micros", s.actualUsage?.costMicros),
          ]
        : [
            fact("Reservations", cost?.reservations),
            fact("Unresolved", cost?.unresolved),
            fact("Provider tokens", cost?.providerTokens),
            fact("Cost · micros", cost?.costMicros),
          ]),
    ],
  );
  add(
    "Trust & governance",
    "Unsigned snapshot. Only the source checks review signatures. No execution or automatic merge authority.",
    [
      fact("Merge allowed", "No"),
      fact(
        "Source approvals",
        rows.filter((r) => r.decision === "approve").length,
      ),
      fact("Denials", rows.filter((r) => r.decision === "deny").length),
      fact(
        "Stale or unbound proofs",
        rows.filter((r) => ["stale", "unbound"].includes(r.integrity)).length,
      ),
      fact("Missing passports", rows.filter((r) => !r.passport).length),
      ...(s
        ? [
            fact("Shift head", s.head),
            fact(
              "Policy",
              `${s.policy.mode} · risk ${s.policy.risk} · ${s.policy.tasks.join(", ")}`,
            ),
          ]
        : []),
    ],
  );
  add(
    "Engineering memory & recurrence",
    "Repeated findings in this snapshot are not proof of a regression or a successful prevention.",
    [
      fact("Captured observations", captured.length),
      fact(
        "Failure observations",
        captured.filter((r) => r.memoryCapture?.kind === "failure").length,
      ),
      fact(
        "Currently verified knowledge",
        captured.filter(
          (r) => r.memoryCapture?.kind === "knowledge" && verified(r),
        ).length,
      ),
      ...patterns
        .filter((f) => f.count > 1)
        .map((f) => fact(`Repeated · ${f.rule}`, `${f.count} missions`)),
    ],
  );
  return result;
}

export async function projectReport(
  scope: Publication["scope"],
  key: string,
  input: unknown,
): Promise<Publication> {
  const d = scope === "daily" ? await daily.parseAsync(input) : undefined;
  const s = scope === "shift" ? await shift.parseAsync(input) : undefined;
  check((d?.day ?? s?.id) === key);
  const rows = d?.rows ?? s!.allMissions ?? s!.recentMissions;
  check(new Set(ids(rows)).size === rows.length);
  rows.forEach(validateRow);
  if (d) validateDay(d);
  if (s) validateShift(s, rows);
  const revisions = new Set(
    rows.map((r) => r.revision ?? r.passport?.revision).filter(Boolean),
  );
  const heads = new Set(
    rows.map((r) => r.passport?.currentRevision).filter(Boolean),
  );
  check(heads.size <= 1);
  const bound =
    revisions.size > 1
      ? "Multiple revisions · see missions"
      : rows.every((r) => r.revision ?? r.passport?.revision)
        ? [...revisions][0]
        : undefined;
  const partial =
    !!d?.truncated ||
    !!(s && !s.timeline) ||
    rows.some((r) => !r.flight || !r.passport);
  const ref = s?.id ?? key;
  const verifiedCount = rows.filter(verified).length,
    pending = rows.filter(waiting).length,
    held = rows.filter(blocked).length;
  const metrics = [
    entry("Missions", rows.length, ref),
    entry(
      "Findings",
      rows.reduce((n, r) => n + r.findings.length, 0),
      ref,
    ),
    entry("Verified live", verifiedCount, ref),
    entry("Blocked missions", held, ref),
    entry("Awaiting review", pending, ref),
    entry("Denied", rows.filter((r) => r.decision === "deny").length, ref),
    entry("Rejected", rows.filter((r) => r.state === "rejected").length, ref),
    entry(
      "Recorded span",
      ms(s?.started === undefined ? undefined : s.elapsedMs),
      ref,
    ),
    entry("Completed task time", ms(s?.activeTaskMs), ref),
    entry("Unattended duration", "Not independently attested", ref),
  ];
  const outcome = s
    ? `Shift ${s.state} · ${s.tasks} completed tasks · ${s.blocked} blocker events`
    : !rows.length
      ? "No mission activity recorded"
      : held
        ? `${held} blocked · ${pending} awaiting review`
        : pending
          ? `${pending} awaiting review`
          : `${rows.length} missions · ${verifiedCount} verified live`;
  const events = chronology(rows, s);
  const evidence = ordered({ version: 1, scope, key, report: d ?? s });
  const id = await digest(JSON.stringify(evidence));
  return {
    id,
    sourceKey: key,
    scope,
    date:
      d?.day ??
      (s!.started === undefined ? s!.policy.start : time(s!.started)).slice(
        0,
        10,
      ),
    repository: s?.policy.repository ?? unavailable,
    revision: bound ?? unavailable,
    window: s
      ? `Scheduled ${s.policy.start} – ${time(s.deadline)} · started ${time(s.started)} · finished ${time(s.finished)}`
      : `${key} UTC · snapshot ${d!.cutoff}`,
    objective: s
      ? `${s.policy.objective} · ${s.policy.mode} mode. Linked mission histories include later reviews.`
      : `${d!.truncated ? "Latest 100 active missions only. " : ""}UTC activity, not a shift. Mission histories include events outside the selected day.`,
    partial,
    outcome,
    metrics,
    events,
    chapters: chapters(rows, ref, s, d),
    missions: rows.map(mission),
    decisions: decisions(rows, s),
    evidence,
    signed: false,
    mergeAllowed: false,
  };
}
