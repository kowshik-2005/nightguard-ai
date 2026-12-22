// @vitest-environment node
import { request } from "node:http";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

type Bridge = Awaited<ReturnType<typeof import("../local.js").serve>>;

beforeAll(() => {
  const cwd = process.cwd();
  process.chdir(fileURLToPath(new URL("../../", import.meta.url)));
  return () => process.chdir(cwd);
});

function probe(
  bridge: Bridge,
  overrides: Record<string, string | null> = {},
  method = "GET",
  path = "/session",
) {
  const headers: Record<string, string> = {
    "x-nightguard-session": bridge.code,
    "sec-fetch-site": "same-origin",
    origin: bridge.origin,
  };
  const body = method === "POST" ? "{}" : undefined;
  if (body) {
    headers["content-type"] = "application/json";
    headers["content-length"] = String(Buffer.byteLength(body));
  }
  for (const [name, value] of Object.entries(overrides)) {
    if (value === null) delete headers[name];
    else headers[name] = value;
  }
  return new Promise<{ status: number | undefined; body: string }>(
    (resolve, reject) => {
      const req = request(
        bridge.origin + path,
        { method, headers, agent: false },
        (res) => {
          let text = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            text += chunk;
          });
          res.on("error", reject);
          res.on("end", () => resolve({ status: res.statusCode, body: text }));
        },
      );
      req.on("error", reject);
      req.end(body);
    },
  );
}

for (const admin of [false, true]) {
  describe(admin ? "admin bridge" : "read-only bridge", () => {
    let bridge: Bridge;
    beforeAll(async () => {
      const { serve } = await import("../local.js");
      bridge = await serve(admin);
      return async () => {
        await Promise.all(
          [bridge.ui, bridge.backend].map(
            (server) =>
              new Promise<void>((resolve, reject) => {
                server.close((error) => (error ? reject(error) : resolve()));
                server.closeAllConnections();
              }),
          ),
        );
      };
    });

    it("reports the configured privilege only to a paired client", async () => {
      const response = await probe(bridge);
      expect(response.status).toBe(200);
      expect(JSON.parse(response.body)).toEqual({ admin });
    });

    it.each([
      ["host", "untrusted.invalid"],
      ["origin", "https://untrusted.invalid"],
      ["x-nightguard-session", null],
      ["x-nightguard-session", "x".repeat(64)],
      ["sec-fetch-site", null],
      ["sec-fetch-site", "cross-site"],
      ["cookie", "test=1"],
      ["authorization", "Bearer test"],
    ] as [string, string | null][])(
      "rejects %s = %s",
      async (header, value) => {
        expect((await probe(bridge, { [header]: value })).status).toBe(403);
      },
    );

    it("rejects unsupported methods even with a valid session", async () => {
      expect((await probe(bridge, {}, "DELETE")).status).toBe(405);
    });

    // This path passes bridge validation but has no backend operation. An authenticated
    // admin reaches the backend 404 without opening the ledger or executing an action.
    const path = "/v1/bridge-test";
    it("only forwards properly framed admin POSTs", async () => {
      expect((await probe(bridge, {}, "POST", path)).status).toBe(
        admin ? 404 : 403,
      );
      expect((await probe(bridge, { origin: null }, "POST", path)).status).toBe(
        403,
      );
      expect(
        (await probe(bridge, { "content-type": "text/plain" }, "POST", path))
          .status,
      ).toBe(403);
    });
  });
}
