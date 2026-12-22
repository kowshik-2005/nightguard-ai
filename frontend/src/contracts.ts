import { z } from "zod";
export const uuid = z
  .string()
  .regex(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
export const hash = z.string().regex(/^[0-9a-f]{64}$/);
const str = z.string(),
  n = z.number().nonnegative(),
  nil = str.nullable(),
  safe = z.literal(false);
const classification = z.enum([
  "incomplete",
  "invalid",
  "fixture_only",
  "stale",
  "unbound",
  "pending_review",
  "denied",
  "verified_live",
]);
const mission = z.object({ id: uuid, target: str, state: str });
export const history = z.object({
  missions: z.array(mission).max(25),
  next: n.nullable(),
  mergeAllowed: safe,
});
export const stage = z.object({
  stage: str,
  role: nil,
  status: str,
  receipt: hash.nullable(),
});
export const loopSchema = z.object({
  version: z.literal(1),
  missionId: uuid,
  classification,
  state: str,
  target: str,
  terminal: z.boolean(),
  mergeAllowed: safe,
  head: hash.nullable(),
  evidenceHash: hash,
  currentBase: z.boolean(),
  stages: z.array(stage).length(5),
  findings: z.array(
    z.object({ rule: str, priority: n, cause: nil, strategies: z.array(str) }),
  ),
  recommendation: str,
  reasons: z.array(str),
  memory: z.object({
    status: str,
    episode: z
      .object({ kind: str, rule: str, mission: uuid, outcome: str })
      .passthrough()
      .nullable(),
    episodeHash: hash.nullable(),
    comparable: n,
    verified: n,
    failures: n,
    references: z.array(uuid),
  }),
  checks: z.object({
    before: n.nullable(),
    after: n.nullable(),
    gate: nil,
    analysisHash: nil,
  }),
  model: z
    .object({
      provider: str,
      model: str,
      latencyMs: n,
      fallback: z.boolean(),
      optimization: z.object({ tokenLimit: n, outputReserve: n }).optional(),
    })
    .nullable(),
});
export const eventSchema = z.object({
  seq: z.number().int().positive(),
  kind: str,
  utc: z.iso.datetime(),
  role: str.optional(),
  traceId: str.optional(),
  workflowRunId: str.optional(),
  nodeId: str.optional(),
  outcome: str.optional(),
  artifactHash: hash.optional(),
  seal: hash.nullable(),
  attempt: n.optional(),
  revision: str.optional(),
  taskId: str.optional(),
});
export const flightSchema = z.object({
  missionId: uuid,
  events: z.array(eventSchema).max(50),
  next: n.nullable(),
  mergeAllowed: safe,
});
const header = {
  missionId: uuid,
  state: str,
  revision: nil,
  freshness: str,
  mergeAllowed: safe,
  flight: z.object({ head: hash.nullable(), integrity: str, count: n }),
};
const evidenceFields = z
  .object({
    ...header,
    classification,
    sha256: hash,
    proof: z
      .object({
        proof: hash,
        base: hash,
        candidate: hash,
        patch: hash,
        issue: str,
        cause: str,
        replacement: str,
        scope: str,
        decision: str,
        signatureVerified: z.boolean(),
        regression: z
          .object({
            beforeFailures: n,
            afterFailures: n,
            tests: n,
            skipped: n,
            suite: str,
          })
          .passthrough(),
        sonar: z.object({
          source: str,
          gate: str,
          analysisHash: hash,
          taskHash: hash,
        }),
      })
      .passthrough()
      .nullable(),
  })
  .passthrough()
  .refine(
    (v) =>
      v.classification !== "verified_live" ||
      (v.freshness === "current" &&
        v.flight.integrity === "chained" &&
        v.proof?.signatureVerified &&
        v.proof.decision === "approve" &&
        v.proof.sonar.source === "live" &&
        v.proof.sonar.gate === "OK" &&
        v.proof.regression.afterFailures === 0),
  );
// Validate without reordering keys: the server hashes JSON.stringify(packet).
export const evidenceSchema = z.custom<z.infer<typeof evidenceFields>>(
  (value) => evidenceFields.safeParse(value).success,
);
export const recoverySchema = z.object({
  ...header,
  operations: z.array(z.object({ role: str, status: str })),
  reused: n,
  retries: n,
  affected: nil,
  remainingMs: n,
  intervention: z.boolean(),
  cause: str,
  lastCheckpoint: nil,
  expired: z.boolean(),
  next: str,
  redispatchAllowed: safe,
});
export const scheduleSchema = z.object({
  id: uuid,
  policy: z.object({
    mode: str,
    tasks: z.array(str).optional(),
    risk: n.optional(),
    requests: n.optional(),
    costMicros: n.nullable().optional(),
    hours: n.optional(),
  }),
  state: str,
  stalled: z.boolean(),
  heartbeat: n.optional(),
  intent: str.optional(),
  version: n,
  approved: z.boolean(),
  reserved: n,
});
export const rowSchema = z.object({
  id: uuid,
  base: str.optional(),
  patch: str.optional(),
  candidate: str.optional(),
  next: str,
  mergeAllowed: safe,
});
export type Loop = z.infer<typeof loopSchema>;
export type FlightEvent = z.infer<typeof eventSchema>;
export type Entry = z.infer<typeof mission>;
export type Packet = z.infer<typeof evidenceSchema>;
