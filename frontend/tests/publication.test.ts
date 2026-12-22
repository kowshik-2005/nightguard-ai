// @vitest-environment node
import { createHash } from "node:crypto";
import { it, expect } from "vitest";
import { projectReport } from "../src/features/projectReport";

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const day = "2026-02-01",
  utc = day + "T01:00:00.000Z",
  id = "b08b2878-9012-4123-a2cc-454de1330011";
const revision = "c".repeat(40),
  head = sha("flight");
const empty = {
  day,
  cutoff: utc,
  truncated: false,
  timezone: "UTC",
  mergeAllowed: false,
  rows: [],
  spending: null,
  engineering: {
    blocked: [],
    awaitingReview: [],
    verified: 0,
    measuredRequests: 0,
    findings: [],
    learning: { captured: 0, reviewedKnowledge: 0, failures: 0 },
  },
};
const row = {
  id,
  target: "fixture",
  state: "awaiting_artifact",
  integrity: "incomplete",
  decision: "none",
  next: "PRIVATE_VALUE",
  findings: [{ rule: "invalid-version", priority: 1, path: "package.json" }],
  flight: [{ utc, seq: 1, kind: "created", raw: "PRIVATE_VALUE" }],
  reused: 0,
  retries: 0,
};
const blocked = {
  ...empty,
  rows: [row],
  engineering: {
    ...empty.engineering,
    blocked: [id],
    findings: [{ rule: "invalid-version", count: 1 }],
  },
};
const fixtureShift = {
  id,
  head,
  mergeAllowed: false,
  policy: {
    mode: "night",
    repository: "nightguard-local",
    objective: "inspect",
    tasks: ["repository"],
    start: utc,
    hours: 6,
    risk: 10,
    requests: 0,
    costMicros: null,
  },
  state: "paused",
  elapsedMs: 0,
  activeTaskMs: 0,
  deadline: Date.parse(utc) + 21600000,
  tasks: 0,
  waitingSamples: 0,
  blocked: 1,
  restarts: 0,
  remainingRequests: 0,
  linkedMissions: 0,
  findings: 0,
  rejected: 0,
  verified: 0,
  pending: [],
  gate: null,
  timeline: [
    { kind: "configured", utc, version: 1 },
    { kind: "pressure", utc, version: 2 },
  ],
  allMissions: [],
  recentMissions: [],
  agentMeasuredMs: { investigator: null, guardian: null, repair: null },
  context: { samples: 0, savedLocalTokens: null, latestProvenance: null },
  actualUsage: null,
  route: null,
};
const proof = {
  base: sha("base"),
  patch: sha("patch"),
  candidate: sha("candidate"),
  proof: sha("proof"),
  issue: "invalid-version",
  cause: "release-version-invalid",
  scope: "version-only",
  replacement: "1.0.0",
  decision: "approve",
  signatureVerified: true,
  regression: {
    beforeFailures: 1,
    afterFailures: 0,
    skipped: 0,
    tests: 2,
    suite: sha("suite"),
  },
  sonar: {
    source: "live",
    gate: "OK",
    analysisHash: sha("analysis"),
    taskHash: sha("task"),
  },
};
function success(overrides: object = {}) {
  const flight = [
    "created",
    "revision.bound",
    "cloud.submission",
    "cloud.verified",
    "review.approve",
  ].map((kind, i) => ({ seq: i + 1, utc, kind }));
  const packet = {
    missionId: id,
    state: "pending_approval",
    terminal: true,
    freshness: "current",
    revision,
    currentRevision: revision,
    trace: { traceHash: sha("trace"), workflowRunHash: sha("workflow") },
    flight: { integrity: "chained", head, count: flight.length },
    mergeAllowed: false,
    classification: "verified_live",
    proof,
    extra: "PRIVATE_VALUE",
    ...overrides,
  };
  const passport = { ...packet, sha256: sha(JSON.stringify(packet)) };
  return {
    ...blocked,
    engineering: { ...blocked.engineering, blocked: [], verified: 1 },
    rows: [
      {
        ...row,
        flight,
        passport,
        revision,
        target: "tirion",
        state: "pending_approval",
        decision: "approve",
        integrity: "verified",
        proof: proof.proof,
        base: proof.base,
        candidate: proof.candidate,
        patch: proof.patch,
        analysis: "analysis",
        beforeFailures: 1,
        afterFailures: 0,
      },
    ],
  };
}

it("distinguishes absence from zero and seals the allowlisted evidence, independent of input field order", async () => {
  const p = await projectReport("daily", day, empty);
  expect(p.outcome).toMatch(/No mission activity/);
  expect(p.events).toEqual([]);
  expect(p.missions).toEqual([]);
  expect(p.decisions).toEqual([]);
  expect(
    p.chapters
      .find((c) => c.title.includes("Cost"))
      ?.entries.every((e) => e.value === "unavailable"),
  ).toBe(true);
  expect(p.id).toBe(sha(JSON.stringify(p.evidence)));
  const reordered = Object.fromEntries(Object.entries(empty).reverse());
  expect(
    (
      await projectReport("daily", day, {
        ...reordered,
        credential: "PRIVATE_VALUE",
      })
    ).id,
  ).toBe(p.id);
});
it("preserves blocked evidence without echoing free text or inventing a passport", async () => {
  const p = await projectReport("daily", day, blocked);
  expect(p.partial).toBe(true);
  expect(p.decisions[0]).toMatchObject({
    ref: id,
    label: expect.stringContaining("Request a candidate"),
  });
  expect(p.events[0].utc).toBe(utc);
  expect(JSON.stringify(p)).not.toContain("PRIVATE_VALUE");
});
it("rejects credential prefixes and embedded sensitive words without blocking internal sk-", async () => {
  const report = (model: string) => projectReport("daily", day, {
    ...blocked,
    engineering: { ...blocked.engineering, measuredRequests: 1 },
    rows: [{ ...row, model: {
      provider: "tirion-openai", model, requests: 1, latencyMs: 12,
      fallback: false, usage: null,
    } }],
  });
  expect(JSON.stringify(await report("task-mini"))).toContain("task-mini");
  for (const name of ["sk-demo", "ghp_demo", "github_pat_demo", "AKIA-demo", "xSecret", "xPASSWORDy", "xToken"]) {
    await expect(report(name)).rejects.toThrow();
  }
});

it("does not count pressure samples as work or as attempted missions", async () => {
  const p = await projectReport("shift", id, fixtureShift);
  expect(p.events.map((e) => e.kind)).toEqual(["configured", "pressure"]);
  expect(p.metrics.find((m) => m.label === "Completed task time")?.value).toBe(
    "0 ms",
  );
  expect(p.decisions[0].ref).toBe(head);
  expect(p.missions).toEqual([]);
  await expect(
    projectReport("shift", id, { ...fixtureShift, linkedMissions: 1 }),
  ).rejects.toThrow();
});
it("renders a bound live passport without granting merge or signing the publication", async () => {
  const p = await projectReport("daily", day, success());
  expect(p).toMatchObject({
    partial: false,
    revision,
    mergeAllowed: false,
    signed: false,
  });
  expect(p.missions[0].entries).toContainEqual({
    label: "Task SHA-256",
    value: proof.sonar.taskHash,
    ref: id,
  });
  expect(p.missions[0].entries).toContainEqual({
    label: "Failures · baseline → candidate",
    value: "1 → 0",
    ref: id,
  });
  expect(JSON.stringify(p)).not.toContain("PRIVATE_VALUE");
});
it("rejects stale, misbound, conflicting and tampered evidence before publication", async () => {
  const bad = success();
  bad.rows[0].passport.sha256 = sha("altered");
  const mismatch = success();
  mismatch.rows[0].candidate = sha("other");
  for (const report of [
    bad,
    mismatch,
    success({ currentRevision: "b".repeat(40) }),
    success({ missionId: "b08b2878-9012-4123-a2cc-454de1330022" }),
    { ...blocked, mergeAllowed: true },
    { ...blocked, rows: [row, row] },
    { ...blocked, engineering: empty.engineering },
  ]) {
    await expect(projectReport("daily", day, report)).rejects.toThrow();
  }
  await expect(projectReport("daily", "2026-02-02", blocked)).rejects.toThrow();
});
