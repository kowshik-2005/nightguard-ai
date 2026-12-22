import { test, expect, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { AxeBuilder } from "@axe-core/playwright";
let child: ChildProcess, origin: string, key: string;
const pages = [
  "Mission Control",
  "Agent Studio",
  "Live Execution",
  "Repair Center",
  "Quality Center",
  "Recovery Center",
  "Intelligence Analytics",
  "Morning Briefing",
];
test.beforeAll(async () => {
  child = spawn(process.execPath, ["--import", "tsx", "local.ts"], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise<void>((resolve, reject) => {
    let data = "";
    child.stdout!.on("data", (chunk) => {
      data += String(chunk);
      const m = data.match(
        /(http:\/\/127\.0\.0\.1:\d+)[\s\S]*: ([0-9a-f]{64})/,
      );
      if (m) {
        origin = m[1];
        key = m[2];
        resolve();
      }
    });
    child.on("exit", () => reject(Error("Bridge startup failed")));
  });
});
test.afterAll(() => child?.kill());
test.beforeEach(async ({ page }, info) => {
  const issues: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", e => {
      console.info("CSP event", e.effectiveDirective, e.blockedURI.match(/^(?:inline|eval|wasm-eval|[a-z-]+:)/)?.[0] ?? "other", e.lineNumber, e.sourceFile?.split("/").pop()?.split("?")[0]?.replace(/[a-f0-9-]{32,}/gi, "[id]"));
    });
  });
  let aborted = 0;
  page.on("console", (msg) => {
    if (msg.text().startsWith("CSP event")) console.log(msg.text());
    if (msg.type() === "error") issues.push(msg.text().includes("script-src") ? "CSP script-src fallback" : "console error");
  });
  page.on("pageerror", () => issues.push("uncaught exception"));
  page.on("requestfailed", (req) => {
    const code = req.failure()?.errorText;
    if (code === "net::ERR_ABORTED") {
      aborted++;
      console.log("cancelled", new URL(req.url()).pathname.replace(/[a-f0-9-]{32,}/gi, "[id]"));
    }
    else issues.push(`${req.resourceType()} ${code}`);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) issues.push(`HTTP ${res.status()}`);
  });
  page.on("close", () => console.log(info.title, { issues, aborted }));
});
async function pair(page: Page) {
  await page.getByLabel("Local pairing code").fill(key);
  await page.getByRole("button", { name: "Open Mission Control" }).click();
  await expect(
    page.getByRole("heading", { name: "Mission Control", exact: true }),
  ).toBeVisible();
}
async function capture(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: `screenshots/${process.env.NG_BASELINE === "1" ? "before/" : process.env.NG_BASELINE === "2" ? "before-symbols/" : ""}${name}.png`,
    animations: "disabled",
  });
}
async function audit(page: Page, name: string) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  console.log(
    name,
    "axe",
    result.passes.length,
    "passed rules",
    result.violations.map((v) => [
      v.id,
      v.nodes
        .slice(0, 2)
        .map((n) => n.target)
        .join(";"),
    ]),
  );
  expect.soft(result.violations.map((v) => v.id)).toEqual([]);
}
const id = "b08b2878-9012-4123-a2cc-454de1330011",
  hash = "a".repeat(64);
async function fixture(page: Page) {
  const state = {
    missionId: id,
    terminal: true,
    state: "awaiting_artifact",
    mergeAllowed: false,
  };
  const stages = ["investigate", "repair", "verify", "review", "learn"].map(
    (stage, i) => ({
      stage,
      role: ["investigator", "repair", "guardian"][i] ?? null,
      status: ["done", "done", "not_started", "none", "proposed"][i],
      receipt: i < 2 ? hash : null,
    }),
  );
  const common = {
    day: "2026-01-01",
    cutoff: "2026-01-01T01:00:00.000Z",
    truncated: false,
    mergeAllowed: false,
    spending: null,
  };
  const rows: Record<string, unknown> = {
    missions: {
      missions: [{ id, target: "fixture", state: state.state }],
      next: null,
      mergeAllowed: false,
    },
    loop: {
      ...state,
      version: 1,
      target: "fixture",
      head: hash,
      evidenceHash: hash,
      classification: "incomplete",
      currentBase: true,
      stages,
      findings: [
        {
          rule: "invalid-version",
          priority: 1,
          cause: "release-version-invalid",
          strategies: [
            "restore-reviewed-version",
            "tirion-version-replacement",
          ],
        },
      ],
      memory: {
        status: "proposed",
        episode: null,
        episodeHash: null,
        comparable: 0,
        failures: 0,
        verified: 0,
        references: [],
      },
      recommendation: "request-candidate",
      reasons: ["incomplete"],
      checks: { before: null, after: null, gate: null, analysisHash: null },
      model: null,
    },
    evidence: {
      ...state,
      sha256: hash,
      revision: null,
      freshness: "unknown",
      flight: { head: hash, integrity: "chained", count: 4 },
      proof: null,
      classification: "incomplete",
    },
    flight: {
      missionId: id,
      events: ["created", "intent", "checkpoint", "agent.handoff"].map(
        (kind, i) => ({
          seq: i + 1,
          utc: `2026-01-01T00:00:0${i}.000Z`,
          kind,
          seal: hash,
          role: "investigator",
        }),
      ),
      next: null,
      mergeAllowed: false,
    },
    recovery: {
      ...state,
      revision: null,
      freshness: "unknown",
      flight: { head: hash, integrity: "chained", count: 4 },
      operations: stages.slice(0, 3),
      reused: 0,
      retries: 0,
      affected: null,
      remainingMs: 0,
      intervention: true,
      cause: "checkpoint-or-revision",
      lastCheckpoint: "finished",
      expired: true,
      next: "manual_review",
      redispatchAllowed: false,
    },
    [id]: { id, next: "Review the repair request", mergeAllowed: false },
  };
  await page.route("**/v1/**", (route) => {
    const url = new URL(route.request().url());
    const name = url.pathname.split("/").at(-1)!;
    if (url.pathname.includes("/reports/"))
      return route.fulfill({
        json: {
          ...common,
          day: name,
          rows: [
            {
              id,
              target: "fixture",
              state: state.state,
              integrity: "incomplete",
              next: "Inspect fixture",
              findings: [
                { rule: "invalid-version", priority: 1, path: "package.json" },
              ],
              flight: ["created", "intent", "checkpoint", "agent.handoff"].map(
                (kind, i) => ({
                  kind,
                  utc: `${name}T00:00:0${i}.000Z`,
                  seq: i + 1,
                }),
              ),
              decision: "none",
            },
          ],
          engineering: {
            blocked: [id],
            awaitingReview: [],
            verified: 0,
            measuredRequests: 0,
            findings: [{ rule: "invalid-version", count: 1 }],
            learning: { captured: 0, reviewedKnowledge: 0, failures: 0 },
          },
        },
      });
    if (url.pathname.includes("/analytics/"))
      return route.fulfill({
        json: {
          ...common,
          version: 1,
          day: name,
          repairs: {
            intents: 0,
            verified: 0,
            withoutReceipt: 0,
            verifiedFraction: null,
          },
          gateway: { receipts: 0, meanLatencyMs: null, fallbacks: 0 },
          localEncoding: {
            encoding: "o200k_base",
            samples: 0,
            inputTokens: null,
            savedTokens: null,
          },
        },
      });
    if (name === "stream")
      return route.fulfill({
        contentType: "text/event-stream",
        body: ": heartbeat\n\n",
      });
    if (name in rows) return route.fulfill({ json: rows[name] });
    return route.fulfill({ status: 404, json: {} });
  });
}

test("normal motion: keyboard navigation, stage feedback and frame sampling", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await fixture(page);
  await page.setViewportSize({ width: 1440, height: 940 });
  await page.goto(origin + "/app");
  await pair(page);
  const nav = page.getByRole("navigation", { name: "Workspace" });
  const studio = nav.getByRole("link", { name: "Agent Studio" });
  await studio.focus();
  await page.keyboard.press("Enter");
  const node = page.locator(".as-station").nth(1);
  await expect(node).toBeVisible();
  await node.focus();
  await page.evaluate(() => {
    const frames: number[] = [];
    Object.assign(window, { framesSample: frames });
    function tick(t: number) {
      frames.push(t);
      if (frames.length < 31) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  await page.keyboard.press("Enter");
  await expect(node).toHaveAttribute("aria-pressed", "true");
  await expect(node.locator("[data-mark=repair]")).toBeVisible();
  await page.waitForFunction(() => (window as any).framesSample.length === 31);
  console.log(
    "agent selection · 30 frame intervals (ms)",
    await page.evaluate(() => {
      const times: number[] = (window as any).framesSample;
      const intervals = times.slice(1).map((t, i) => t - times[i]);
      return { mean: (times[30] - times[0]) / 30, max: Math.max(...intervals) };
    }),
  );
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("landing and authenticated read-only workspace", async ({ page }) => {
  await page.addInitScript(() => {
    const metrics = { lcp: 0, shift: 0 };
    Object.assign(window, { metrics });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) metrics.lcp = e.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & {
        hadRecentInput: boolean;
        value: number;
      })[])
        if (!e.hadRecentInput) metrics.shift += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(origin);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Discover",
  );
  await capture(page, "landing-desktop");
  await audit(page, "landing");
  console.log(
    "landing sample",
    await page.evaluate(() => ({
      ...Reflect.get(window, "metrics"),
      paint: performance.getEntriesByName("first-contentful-paint")[0]
        ?.startTime,
      transfer: performance
        .getEntriesByType("resource")
        .reduce((n, e) => n + (e as PerformanceResourceTiming).transferSize, 0),
    })),
  );
  for (const width of [1920, 1280, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const sections = page.getByRole("navigation", {
      name: "Page sections",
      includeHidden: true,
    });
    if (width <= 940)
      await expect(page.locator(".landing header nav")).toBeHidden();
    else await expect(sections).toBeVisible();
    await capture(page, `landing-${width}`);
  }
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 940 });
    for (const name of ["Agent Studio", "Repair Passport", "Time Machine"]) {
      await page.getByRole("button", { name, exact: true }).click();
      const image = page.getByRole("img", {
        name: `${name} with illustrative mission evidence`,
      });
      await expect(image).toBeVisible();
      await expect
        .poll(() =>
          image.evaluate((el) => (el as HTMLImageElement).naturalWidth),
        )
        .toBe(width);
      if (name === "Repair Passport") {
        await page
          .locator("#proof")
          .evaluate((el) => el.scrollIntoView({ block: "start" }));
        await capture(page, `showcase-${width}`);
      }
    }
  }
  await page.getByText("Launch Mission Control").first().click();
  await capture(page, "pairing");
  await pair(page);
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Engineering contract" }).click();
  await expect(
    page.getByRole("button", { name: "Review draft" }),
  ).toBeDisabled();
  await capture(page, "read-only-contract");
});
for (const width of [1440, 390, 768, 1280, 1920])
  test(`fixture workspace ${width}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await fixture(page);
    await page.setViewportSize({ width, height: 940 });
    await page.goto(origin + "/app");
    await pair(page);
    for (const [index, name] of pages.entries()) {
      if (index) {
        if (width <= 860)
          await page.getByRole("button", { name: "Open menu" }).click();
        await page
          .getByRole("navigation", { name: "Workspace" })
          .getByRole("link", { name, exact: true })
          .click();
      }
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(
        page.getByText("Reading evidence…").first(),
      ).not.toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Signature Intelligence Loop" }),
      ).toBeVisible();
      if (index === 0) {
        await page.getByRole("button", { name: "Switch mission" }).click();
        await expect(page.getByRole("dialog")).toContainText(
          "Browse mission history",
        );
        await page.keyboard.press("Escape");
        await page
          .getByRole("button", { name: "Read only", exact: true })
          .click();
        const settings = page.getByRole("dialog");
        await expect(settings).toContainText("Trust & Security");
        await expect(settings).toContainText("administrator actions blocked");
        await settings.getByText(/Audit history/).click();
        await capture(page, `settings-${width}`);
        if (width === 1440) await audit(page, "Trust & Security");
        await page.keyboard.press("Escape");
      }
      if (index === 4)
        await expect(
          page.getByRole("region", { name: "Trust & Security" }),
        ).toBeVisible();
      if (index === 1 || index === 2) {
        await expect(page.locator(".react-flow__node:visible")).toHaveCount(4);
        await expect(page.locator(".react-flow__edge")).toHaveCount(3);
        const node = page.locator(".as-station").nth(1);
        await node.click();
        await expect(node).toHaveAttribute("aria-pressed", "true");
        const size = () =>
          node.evaluate((el) => el.getBoundingClientRect().width);
        const before = await size();
        await page.getByRole("button", { name: /zoom in/i }).click();
        await expect.poll(size).toBeGreaterThan(before);
        await page.getByRole("button", { name: /fit view/i }).click();
        await expect
          .poll(() =>
            page.locator(".as-canvas").evaluate((el) => {
              const area = el.getBoundingClientRect();
              return [...el.querySelectorAll(".as-station")].every((n) => {
                const b = n.getBoundingClientRect();
                return (
                  b.left >= area.left &&
                  b.right <= area.right &&
                  b.top >= area.top &&
                  b.bottom <= area.bottom
                );
              });
            }),
          )
          .toBe(true);
      }
      if ([2, 3, 5].includes(index)) {
        const split = page.getByRole("separator", { name: /width/ });
        if (width > 1040) {
          const start = Number(await split.getAttribute("aria-valuenow"));
          await split.press("ArrowLeft");
          await expect(split).toHaveAttribute(
            "aria-valuenow",
            String(start - 2),
          );
          await split.press("Enter");
          await expect(split).toHaveAttribute("aria-valuenow", String(start));
        } else await expect(split).toBeHidden();
      }
      if (index === 2) {
        const filter = page.getByLabel("Filter by event kind");
        await filter.selectOption("intent");
        await expect(page.locator(".wb-trace .event")).toHaveCount(1);
        await page.getByRole("button", { name: "Clear filters" }).click();
        await expect(page.locator(".wb-trace .event")).toHaveCount(4);
        await page.getByLabel("Filter by agent").selectOption({ index: 1 });
        await expect(page.locator(".wb-trace .event").first()).toBeVisible();
        await page.getByRole("button", { name: "Clear filters" }).click();
        await page.evaluate(() => scrollTo(0, 0));
        await capture(page, `trace-${width}`);
      }
      if (index === 5) {
        await page.getByRole("slider").fill("1");
        await expect(page.getByText("Replay position 2 / 4")).toBeVisible();
      }
      if (index === 6) {
        await expect(page.getByText("Mean gateway latency")).toBeVisible();
        await page
          .getByRole("heading", { name: "Local preparation benchmark" })
          .scrollIntoViewIfNeeded();
        await capture(page, `fixture-chart-${width}`);
        await page.evaluate(() => scrollTo(0, 0));
      }
      if (index === 7)
        await expect(page.getByText("Operational learning")).toBeVisible();
      if (index === 7) await expect(page.locator(".edition")).toBeVisible();
      await capture(page, `fixture-${width}-${index}`);
      if (width === 1440) await audit(page, name);
      if (
        process.env.NG_CAPTURE_PUBLIC === "1" &&
        [1440, 390].includes(width) &&
        [1, 4, 5].includes(index)
      ) {
        await expect(
          page.getByRole("button", { name: "Switch mission" }),
        ).toHaveAttribute("title", id);
        await page.screenshot({
          path: `src/preview-${width}-${index}.png`,
          animations: "disabled",
        });
      }
      if (index === 3) {
        await page
          .getByRole("button", { name: "View illustrative fixture diff" })
          .click();
        await expect(page.locator(".monaco-diff-editor").first()).toBeVisible();
        await page
          .locator(".monaco-diff-editor")
          .first()
          .scrollIntoViewIfNeeded();
        await capture(page, `fixture-diff-${width}`);
      }
    }
    expect(errors).toEqual([]);
  });
test("Morning publication · one snapshot, three exports", async ({ page }) => {
  await fixture(page);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto(origin + "/app");
  await pair(page);
  const start = performance.now();
  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByText("Morning Briefing")
    .click();
  const edition = page.locator(".edition");
  await expect(edition).toBeVisible();
  console.log(
    "fixture report navigation to visible (ms)",
    Math.round(performance.now() - start),
  );
  await edition.getByRole("button", { name: /Chronology/ }).click();
  const slider = edition.getByRole("slider");
  await slider.focus();
  await slider.press("End");
  await expect(edition.locator(".ed-inspect")).toContainText("agent.handoff");
  await edition.locator(".ed-fold summary").last().click();
  await page
    .locator("#ed-time")
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await capture(page, "report-chronology");
  await audit(page, "Expanded morning report");
  async function exported(name: string) {
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name, exact: true }).click();
    const download = await pending;
    const stream = await download.createReadStream();
    let result = "";
    for await (const part of stream) result += part.toString();
    expect(result.includes(key)).toBe(false);
    return result;
  }
  const pack = JSON.parse(await exported("JSON"));
  expect(pack.signed).toBe(false);
  expect(pack.mergeAllowed).toBe(false);
  expect(pack.missions[0].id).toBe(id);
  const md = await exported("Markdown");
  expect(md).toContain(pack.id);
  expect(md).toContain(id);
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.requested = "yes";
    };
  });
  await page.getByRole("button", { name: "Print / Save PDF" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-requested", "yes");
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const pages = page.locator(".ng-paper .paper-page");
  await expect(pages.first()).toBeVisible();
  await expect(page.locator(".ng-paper")).toContainText(id);
  const geometry = await pages.evaluateAll((els) =>
    els.map((el) => [
      el.scrollHeight - el.clientHeight,
      el.scrollWidth - el.clientWidth,
    ]),
  );
  expect(geometry.every(([h, w]) => h <= 2 && w <= 2)).toBe(true);
  const pdf = await page.pdf({
    path: "screenshots/report-preview.pdf",
    format: "A4",
    preferCSSPageSize: true,
    printBackground: true,
  });
  expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
  console.log("fixture PDF sheets, bytes", geometry.length, pdf.length);
});
test("real read-only ledger through same-origin bridge", async ({ page }) => {
  await page.goto(origin + "/app");
  await pair(page);
  const nav = page.getByRole("navigation", { name: "Workspace" });
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  if (process.env.NG_REPORT_DAY) await expect(page.locator(".mission-row").first()).toBeVisible();
  if (await page.locator(".mission-row").count()) {
    await expect(page.locator(".ms-summary")).toBeVisible();
    await capture(page, "ledger-0");
    await nav.getByText("Agent Studio").click();
    await expect(page.locator(".react-flow__node:visible")).toHaveCount(4);
    await capture(page, "ledger-1");
    await nav.getByText("Repair Center").click();
    await expect(page.getByText("Repair hypotheses")).toBeVisible();
    await capture(page, "ledger-3");
    await nav.getByText("Recovery Center").click();
    await expect(page.locator(".wb-grid").first()).toBeVisible();
    await capture(page, "ledger-5");
    await expect(
      page.getByRole("navigation", { name: "Signature Intelligence Loop" }),
    ).toBeVisible();
    await nav.getByText("Quality Center").click();
    await expect(page.getByText("Packet SHA-256")).toBeVisible();
    await capture(page, "ledger-4");
    await expect(page.getByRole("button", { name: "Review capture" })).toBeDisabled();
    async function passport(format: string) {
      const pending = page.waitForEvent("download");
      await page.getByRole("button", { name: `Export ${format}`, exact: true }).click();
      const bytes = [];
      for await (const part of await (await pending).createReadStream()) bytes.push(part);
      return Buffer.concat(bytes).toString();
    }
    const { sha256, ...packet } = JSON.parse(await passport("JSON"));
    expect(createHash("sha256").update(JSON.stringify(packet)).digest("hex")).toBe(sha256);
    expect(await passport("MD")).toContain(sha256);
    await nav.getByText("Live Execution").click();
    await expect(page.getByText("Connected", { exact: true })).toHaveCount(2);
    await expect(page.locator(".react-flow__node:visible")).toHaveCount(4);
    await capture(page, "ledger-2");
    const replayed = await page.evaluate(async ({ key, id }) => {
      const response = await fetch(`/v1/missions/${id}/stream?after=0`, {
        headers: { "X-NightGuard-Session": key }, credentials: "omit", signal: AbortSignal.timeout(8000),
      });
      const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      try {
        while (!buffer.includes("\n\n") && buffer.length < 262144) {
          const part = await reader.read();
          if (part.done) break;
          buffer += part.value;
        }
        const frame = /^id: (\d+)\ndata: (.+)\n\n/.exec(buffer);
        return !!frame && Number(frame[1]) === JSON.parse(frame[2]).seq;
      } finally { await reader.cancel(); }
    }, { key, id: packet.missionId });
    expect(replayed).toBe(true);
  }
  await nav.getByText("Intelligence Analytics").click();
  await expect(page.getByText("Mean gateway latency")).toBeVisible();
  await capture(page, "ledger-6");
  await nav.getByText("Morning Briefing").click();
  if (process.env.NG_REPORT_DAY)
    await page.locator(".ng-report").getByLabel("UTC date").fill(process.env.NG_REPORT_DAY);
  await expect(
    page.getByText("Operational learning", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.locator(".edition")).toContainText("Unsigned snapshot");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "JSON", exact: true }).click();
  const download = await pending;
  let text = "";
  for await (const chunk of await download.createReadStream())
    text += chunk.toString();
  const report = JSON.parse(text);
  expect(report.scope).toBe("daily");
  if (process.env.NG_REPORT_DAY) {
    expect(report.date).toBe(process.env.NG_REPORT_DAY);
    expect(report.missions.length).toBeGreaterThan(0);
  }
  expect(report.signed).toBe(false);
  expect(text.includes(key)).toBe(false);
  await capture(page, "ledger-7");
  await page.getByRole("button", { name: "Shift briefing", exact: true }).click();
  await expect(page.getByRole("button", { name: "Refresh report" })).toBeDisabled();
  await page.getByRole("button", { name: "Daily activity", exact: true }).click();
  await page.getByRole("button", { name: "Refresh report" }).click();
  await expect(page.locator(".edition")).toBeVisible();
  console.log("read-only local ledger mission count", report.missions.length);
  if (process.env.NG_REPORT_DAY) {
    const path = `${origin}/v1/reports/${process.env.NG_REPORT_DAY}`;
    const headers = { "Sec-Fetch-Site": "same-origin", "X-NightGuard-Session": key };
    expect((await page.request.get(path)).status()).toBe(403);
    const overview = await (await page.request.get(path, { headers })).json();
    const url = `${path}?after=0&digest=${overview.reportDigest}`;
    const continuation = await page.request.get(url, { headers });
    expect(continuation.status()).toBe(200);
    expect((await continuation.json()).rows.length).toBeGreaterThan(0);
    expect((await page.request.get(url + "&after=0", { headers })).status()).toBe(404);
    expect((await page.request.post(url, { headers })).status()).toBe(404);
  }
});
test("empty, pending, disconnected", async ({ page }) => {
  let release!: () => void;
  const hold = new Promise<void>((r) => {
    release = r;
  });
  let offline = false;
  await page.route("**/v1/missions", async (route) => {
    await hold;
    if (offline) return route.abort();
    return route.fulfill({
      json: { missions: [], next: null, mergeAllowed: false },
    });
  });
  await page.goto(origin + "/app");
  await pair(page);
  await capture(page, "loading");
  release();
  await expect(page.getByText(/No missions yet/)).toBeVisible();
  await capture(page, "empty");
  offline = true;
  await page.getByRole("button", { name: "Refresh workspace" }).click();
  await expect(page.getByText("Offline", { exact: true })).toBeVisible();
  await capture(page, "offline");
  await page.getByRole("button", { name: "Reconnect" }).click();
  await expect(page.getByLabel("Local pairing code")).toBeVisible();
  await page.route("**/v1/missions", route => route.fulfill({ json: { mergeAllowed: true } }));
  await pair(page);
  await expect(page.getByText(/Unexpected response. Data withheld/).first()).toBeVisible();
  await capture(page, "invalid-response");
  await page.getByRole("button", { name: "Lock workspace" }).click();
  await expect(page.getByLabel("Local pairing code")).toBeVisible();
});
