import { createServer, request, type Server } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync, realpathSync, existsSync } from "node:fs";
import { extname, join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { once } from "node:events";
import { reportPage } from "./src/reportPath.js";
import { control } from "../scripts/control.js";

const random = () => randomBytes(32).toString("hex");
const types: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".html": "text/html",
  ".ttf": "font/ttf",
};
const root = fileURLToPath(new URL("../", import.meta.url));
export async function serve(adminEnabled = false) {
  const dist = realpathSync(join(root, "frontend/dist"));
  if (!existsSync(join(dist, "index.html")))
    throw Error("Build the frontend first");
  const read = random(),
    admin = adminEnabled ? random() : undefined;
  const backend = control(read, admin);
  await once(backend, "listening");
  const port = (s: Server) => (s.address() as { port: number }).port;
  const code = random();
  const expires = Date.now() + 8 * 3600000;
  const ui = createServer(
    { maxHeaderSize: 8192, requestTimeout: 12000 },
    (req, res) => {
      const host = `127.0.0.1:${port(ui)}`;
      const path = req.url ?? "";
      const deny = (status = 403) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end("{}");
      };
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
      );
      if (
        req.socket.remoteAddress !== "127.0.0.1" ||
        req.headers.host !== host ||
        req.headersDistinct.host?.length !== 1 ||
        (req.headers.origin && req.headers.origin !== `http://${host}`)
      )
        return deny();
      if (path.startsWith("/v1/") || path === "/session") {
        const key = Buffer.from(
          String(req.headers["x-nightguard-session"] ?? ""),
        );
        if (
          Date.now() > expires ||
          key.length !== code.length ||
          !timingSafeEqual(key, Buffer.from(code)) ||
          req.headers["sec-fetch-site"] !== "same-origin" ||
          req.headers.cookie ||
          req.headers.authorization
        )
          return deny();
        const write = req.method === "POST";
        if (!write && req.method !== "GET") return deny(405);
        if (path === "/session" && !write) {
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ admin: adminEnabled }));
          return;
        }
        if (!/^\/v1\/[a-z0-9/-]+(?:\?(?:cursor|after)=\d+)?$/.test(path) &&
          (write || !reportPage.test(path)))
          return deny(404);
        if (
          write &&
          (!admin ||
            req.headers.origin !== `http://${host}` ||
            req.headers["content-type"] !== "application/json" ||
            !Number(req.headers["content-length"]) ||
            Number(req.headers["content-length"]) > 4096 ||
            req.headers["transfer-encoding"])
        )
          return deny();
        if (
          !write &&
          (req.headers["content-length"] || req.headers["transfer-encoding"])
        )
          return deny();
        const upstream = request(
          {
            host: "127.0.0.1",
            port: port(backend),
            method: req.method,
            path,
            headers: {
              authorization: `Bearer ${write ? admin : read}`,
              ...(write
                ? {
                    "content-type": "application/json",
                    "content-length": req.headers["content-length"],
                  }
                : {}),
            },
          },
          (r) => {
            res.writeHead(r.statusCode ?? 502, {
              "Content-Type": r.headers["content-type"] ?? "application/json",
            });
            r.on("error", () => res.destroy());
            r.pipe(res);
          },
        );
        upstream.on("error", () =>
          res.headersSent ? res.destroy() : deny(502),
        );
        res.on("close", () => upstream.destroy());
        req.pipe(upstream);
        return;
      }
      if (req.method !== "GET") return deny(405);
      const file = /^\/(?:assets\/[\w.-]+|mark.svg)$/.test(path)
        ? path.slice(1)
        : "index.html";
      try {
        const actual = realpathSync(join(dist, file));
        if (!actual.startsWith(dist + sep) || !types[extname(actual)])
          return deny();
        res.setHeader("Content-Type", types[extname(actual)]);
        res.end(readFileSync(actual));
      } catch {
        deny(404);
      }
    },
  );
  ui.maxConnections = 24;
  ui.listen(0, "127.0.0.1");
  await once(ui, "listening");
  return { ui, backend, origin: `http://127.0.0.1:${port(ui)}`, code };
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  process.chdir(root);
  for (const key of [
    "NIGHTGUARD_WORKER_KEY",
    "NIGHTGUARD_SCAN_TOKEN",
    "SONAR_TOKEN",
    "NIGHTGUARD_ADMIN_TOKEN",
    "NIGHTGUARD_CONTROL_TOKEN",
  ])
    delete process.env[key];
  const { origin, code } = await serve(process.argv.includes("--admin"));
  console.log(
    `${origin}\nLocal pairing code (private, valid for this process up to 8 hours): ${code}`,
  );
}
