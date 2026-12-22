import { it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import App from "../src/App";
import { createHash } from "node:crypto";
import { connect, forget, parse, send } from "../src/api";
import { mergeEvents } from "../src/workspace";
import { history, evidenceSchema } from "../src/contracts";
import { Status } from "../src/ui";
import Landing from "../src/Landing";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("renders public storytelling without reading privileged data", () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
    "tonight",
  );
  expect(fetch).not.toHaveBeenCalled();
});
it("rejects cross-origin and unpaired requests before fetch", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(send("//untrusted.invalid")).rejects.toMatchObject({
    status: 403,
  });
  await expect(send("/v1/missions")).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});
it("allows only sealed read-only report continuations", async () => {
  const fetch = vi.fn(async () => Response.json({}));
  vi.stubGlobal("fetch", fetch);
  const tail = `?after=0&digest=${"a".repeat(64)}`;
  const daily = `/v1/reports/2026-12-18${tail}`;
  await send(daily, undefined, undefined, "test");
  await send(`/v1/schedules/${crypto.randomUUID()}/briefing${tail}`, undefined, undefined, "test");
  for (const path of [daily.slice(0, -1), daily + "&after=1", `/v1/missions${tail}`, `//example.invalid${daily}`]) {
    await expect(send(path, undefined, undefined, "test")).rejects.toMatchObject({ status: 403 });
  }
  await expect(send(daily, undefined, {}, "test")).rejects.toMatchObject({ status: 403 });
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("cannot restore pairing after lock while a session response is pending", async () => {
  const fetch = vi.fn(async () => Response.json({ admin: true }));
  vi.stubGlobal("fetch", fetch);
  const request = connect("test");
  forget();
  await expect(request).rejects.toMatchObject({ status: 403 });
  await expect(send("/v1/missions")).rejects.toMatchObject({ status: 403 });
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("preserves the passport digest through validation and JSON export", () => {
  const packet = {
    missionId: "11111111-1111-4111-8111-111111111111",
    state: "clean",
    terminal: true,
    trace: null,
    revision: null,
    currentRevision: null,
    freshness: "unknown",
    flight: { count: 0, head: null, integrity: "missing" },
    mergeAllowed: false,
    classification: "incomplete",
    proof: null,
  };
  const digest = (value: unknown) =>
    createHash("sha256").update(JSON.stringify(value)).digest("hex");
  const validated = evidenceSchema.parse({ ...packet, sha256: digest(packet) });
  expect(
    evidenceSchema.safeParse({ ...validated, classification: "verified_live" })
      .success,
  ).toBe(false);
  const { sha256, ...exported } = JSON.parse(
    JSON.stringify(validated, null, 2),
  );
  expect(digest(exported)).toBe(sha256);
});
it("rejects malformed responses and unsubstantiated verified state", async () => {
  await expect(
    parse(
      Response.json({ missions: [], mergeAllowed: true, next: null }),
      history,
    ),
  ).rejects.toMatchObject({ status: 422 });
  expect(
    evidenceSchema.safeParse({ classification: "verified_live", proof: null })
      .success,
  ).toBe(false);
});
it("bounds and deduplicates event replay and rejects conflicting seals", () => {
  const events = Array.from({ length: 320 }, (_, i) => ({
    seq: i + 1,
    utc: new Date().toISOString(),
    seal: null,
    kind: "read",
  }));
  const merged = mergeEvents(events, [events[319]]);
  expect(merged).toHaveLength(300);
  expect(merged[0].seq).toBe(21);
  expect(() =>
    mergeEvents(merged, [{ ...merged[0], seal: "different" }]),
  ).toThrow();
});
it("reports invalid pairing and does not persist input", async () => {
  const persist = vi.fn();
  vi.stubGlobal("localStorage", { setItem: persist });
  vi.stubGlobal("sessionStorage", { setItem: persist });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 403 })),
  );
  const u = userEvent.setup();
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  await u.type(screen.getByLabelText("Local pairing code"), "example");
  await u.click(screen.getByRole("button", { name: "Open Mission Control" }));
  expect(await screen.findByText(/Could not pair/)).toBeTruthy();
  expect(persist).not.toHaveBeenCalled();
  expect(
    (screen.getByLabelText("Local pairing code") as HTMLInputElement).value,
  ).toBe("");
});
it("does not conflate pending, invalid or fixture statuses with live verification", () => {
  for (const value of [
    "pending_review",
    "fixture_only",
    "invalid",
    "blocked",
  ]) {
    const { container } = render(<Status value={value} />);
    expect(container.querySelector(".green")).toBeNull();
  }
});
