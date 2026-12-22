import { webcrypto, createHash } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import App from "../src/App";

const id = "b08b2878-9012-4123-a2cc-454de1330011";
const hash = "a".repeat(64);
const state = { missionId: id, terminal: true, state: "awaiting_artifact", mergeAllowed: false };
const stages = ["investigate", "repair", "verify", "review", "learn"].map((stage, i) => ({
  stage, role: ["investigator", "repair", "guardian"][i] ?? null,
  status: ["done", "done", "not_started", "none", "proposed"][i], receipt: i < 2 ? hash : null,
}));
const flight = { head: hash, integrity: "chained", count: 4 };
const events = ["created", "intent", "checkpoint", "agent.handoff"].map((kind, i) => ({
  seq: i + 1, utc: `2026-01-01T00:00:0${i}.000Z`, kind, seal: hash, role: "investigator",
}));
const packet = { ...state, sha256: hash, revision: null, freshness: "unknown", flight, proof: null, classification: "incomplete" };
const responses: Record<string, unknown> = {
  session: { admin: false },
  missions: { missions: [{ id, target: "fixture", state: state.state }], next: null, mergeAllowed: false },
  [id]: { id, next: "Review the repair request", mergeAllowed: false },
  loop: {
    ...state, version: 1, target: "fixture", head: hash, evidenceHash: hash,
    classification: "incomplete", currentBase: true, stages,
    findings: [{ rule: "invalid-version", priority: 1, cause: "release-version-invalid", strategies: ["restore-reviewed-version", "tirion-version-replacement"] }],
    memory: { status: "proposed", episode: null, episodeHash: null, comparable: 0, failures: 0, verified: 0, references: [] },
    recommendation: "request-candidate", reasons: ["incomplete"],
    checks: { before: null, after: null, gate: null, analysisHash: null }, model: null,
  },
  evidence: packet,
  flight: { missionId: id, events, next: null, mergeAllowed: false },
  recovery: {
    ...state, revision: null, freshness: "unknown", flight, operations: stages.slice(0, 3),
    reused: 0, retries: 0, affected: null, remainingMs: 0, intervention: true,
    cause: "checkpoint-or-revision", lastCheckpoint: "finished", expired: true,
    next: "manual_review", redispatchAllowed: false,
  },
};

function daily(day: string) {
  const utc = `${day}T00:00:00.000Z`;
  return {
    day, truncated: false, timezone: "UTC", mergeAllowed: false, spending: null,
    rows: [{ id, target: "fixture", state: state.state, integrity: "incomplete", decision: "none",
      next: "PRIVATE_VALUE", findings: [{ rule: "invalid-version", priority: 1, path: "package.json" }],
      flight: [{ utc, seq: 1, kind: "created" }], reused: 0, retries: 0 }],
    engineering: { blocked: [id], awaitingReview: [], verified: 0, measuredRequests: 0,
      findings: [{ rule: "invalid-version", count: 1 }], learning: { captured: 0, reviewedKnowledge: 0, failures: 0 } },
  };
}

async function open(route: string, overrides: Record<string, unknown> = {}) {
  const data = { ...responses, ...overrides };
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  const request = vi.fn(async (path: string, init?: RequestInit) => {
    const url = new URL(path, location.origin);
    const name = url.pathname.split("/").at(-1)!;
    if (name === "stream") return new Response(": heartbeat\n\n", { headers: { "Content-Type": "text/event-stream" } });
    if (path.includes("/reports/")) {
      const body = daily(name);
      const reportDigest = createHash("sha256").update(JSON.stringify(body)).digest("hex");
      if (url.searchParams.has("after")) return Response.json({ reportDigest, rows: body.rows, next: null, ...data.page as object });
      return Response.json({ ...body, cutoff: `${name}T01:00:00.000Z`, rows: [], reportDigest, nextPage: 0 });
    }
    if (path.includes("/analytics/")) return Response.json({
      version: 1, day: name, cutoff: `${name}T01:00:00.000Z`, truncated: false, mergeAllowed: false, spending: null,
      repairs: { intents: 0, verified: 0, verifiedFraction: null, withoutReceipt: 0 },
      gateway: { receipts: 0, meanLatencyMs: null, fallbacks: 0 },
      localEncoding: { encoding: "o200k_base", samples: 0, inputTokens: null, savedTokens: null },
    });
    if (init?.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    return Object.hasOwn(data, name) ? Response.json(data[name]) : new Response(null, { status: 404 });
  });
  vi.stubGlobal("fetch", request);
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={[`/app${route}`]}><Routes><Route path="/app/*" element={<App />} /></Routes></MemoryRouter>);
  await user.type(screen.getByLabelText("Local pairing code"), "example");
  await user.click(screen.getByRole("button", { name: "Open Mission Control" }));
  return { user, request };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps invalid schedule identifiers local and locks the paired workspace", async () => {
  const { user, request } = await open("");
  await screen.findByText("Agent receipts");
  await user.click(screen.getByRole("tab", { name: "Engineering contract" }));
  await user.type(screen.getByPlaceholderText("Schedule UUID"), "not-a-uuid");
  const load = screen.getByText("Load schedule");
  expect(load.getAttribute("type")).toBe("submit");
  await user.click(load);
  expect(screen.getByText("Enter a valid schedule UUID.")).toBeTruthy();
  expect(request.mock.calls.some(([path]) => path.includes("/schedules/"))).toBe(false);
  await user.click(screen.getByLabelText("Lock workspace"));
  expect(screen.getByLabelText("Local pairing code")).toBeTruthy();
});

it.each([
  ["agents", "Agent handoffs"],
  ["live", "Engineering Black Box"],
  ["repairs", "View illustrative fixture diff"],
  ["quality", "Independent checks"],
  ["recovery", "Automatic redispatch"],
  ["analytics", "Mean gateway latency"],
])("renders read-only %s without authorizing mutations", async (route, label) => {
  const { request } = await open(`/${route}`);
  await screen.findByText(label, {}, { timeout: 3000 });
  expect(screen.queryByLabelText("Signed decision JSON")).toBeNull();
  if (route === "analytics") expect(screen.getByText(/0 verified \/ 0 Tirion intents/)).toBeTruthy();
  if (route === "recovery") expect(screen.getByText("Disabled")).toBeTruthy();
  expect(request.mock.calls.filter(([url]) => url.startsWith("/v1/")).every(([, options]) => (options?.method ?? "GET") === "GET")).toBe(true);
});

it("filters checkpoint replay without changing recorded events or exceeding pane limits", async () => {
  const { user } = await open("/recovery");
  const kind = await screen.findByLabelText("Filter by event kind");
  await user.selectOptions(kind, "checkpoint");
  expect(screen.getByText(/1 \/ 4 events/)).toBeTruthy();
  await user.click(screen.getByText("Clear filters"));
  expect(screen.getByText(/4 \/ 4 events/)).toBeTruthy();
  const pane = screen.getByLabelText("Event list width");
  for (const [key, width] of [["Home", 44], ["ArrowLeft", 44], ["End", 66], ["ArrowRight", 66], ["Enter", 60]] as const) {
    fireEvent.keyDown(pane, { key });
    expect(pane.getAttribute("aria-valuenow")).toBe(String(width));
  }
});

it("prints only after pagination and removes the print copy on completion", async () => {
  const { user } = await open("/briefing");
  const button = await screen.findByText("Print / Save PDF");
  const print = vi.fn();
  vi.stubGlobal("print", print);
  const original = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains("paper-body")) return new DOMRect(0, 0, 700, 300);
    if (this.classList.contains("paper-block")) return new DOMRect(0, 0, 700, 50);
    return original.call(this);
  });
  await user.click(button);
  await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
  const paper = document.querySelector('.ng-paper[data-print-ready="true"]')!;
  expect(paper.querySelectorAll(".paper-body").length).toBeGreaterThan(1);
  expect(paper.textContent).not.toContain("PRIVATE_VALUE");
  fireEvent(window, new Event("afterprint"));
  expect(document.querySelector(".ng-paper")).toBeNull();
});

it("withholds the passport when the loop and evidence disagree", async () => {
  await open("/quality", { evidence: { ...packet, sha256: "b".repeat(64) } });
  await screen.findByText(/Snapshots differ/);
  expect(await screen.findByText(/No consistent evidence packet/)).toBeTruthy();
  expect(screen.queryByText("Independent checks")).toBeNull();
});

it("publishes only reassembled daily evidence and removes exports when scope is invalid", async () => {
  const { user } = await open("/briefing");
  await screen.findByText("Markdown", {}, { timeout: 3000 });
  expect(screen.getByLabelText("Inside this report")).toBeTruthy();
  expect(document.body.textContent).not.toContain("PRIVATE_VALUE");
  fireEvent.change(screen.getByLabelText("UTC date"), { target: { value: "" } });
  expect(screen.getByText("Select a UTC date.")).toBeTruthy();
  await user.click(screen.getByText("Shift briefing"));
  expect(screen.getByText(/Select a shift to read/)).toBeTruthy();
  expect(screen.queryByText("Markdown")).toBeNull();
});

it.each([{ next: 0 }, { reportDigest: hash }, { rows: [] }])("rejects conflicting report continuations: %o", async (page) => {
  const { request } = await open("/briefing", { page });
  await screen.findByText(/Report unavailable or evidence changed/);
  expect(request.mock.calls.filter(([url]) => url.includes("?after=0&digest="))).toHaveLength(1);
  expect(screen.queryByText("Markdown")).toBeNull();
});
