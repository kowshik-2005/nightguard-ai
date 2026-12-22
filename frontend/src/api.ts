import { reportPage } from "./reportPath";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
let pairing = "";
let generation = 0;
export class RequestError extends Error {
  constructor(public status: number) {
    super(
      (
        {
          400: "Request rejected. Check the supplied fields.",
          403: "Pairing expired or permission denied.",
          404: "No compatible record available.",
          405: "This workspace is read-only.",
          409: "Snapshot changed or operation blocked. Refresh evidence before continuing.",
          422: "Unexpected response. Data withheld.",
        } as Record<number, string>
      )[status] ?? "Local service unavailable. Check the bridge process.",
    );
  }
}
export async function send(
  path: string,
  signal?: AbortSignal,
  body?: unknown,
  key = pairing,
) {
  if (
    (!/^\/(?:session$|v1\/[a-z0-9/-]+(?:\?(?:after|cursor)=\d+)?$)/.test(path) &&
      !(body === undefined && reportPage.test(path))) ||
    !key
  )
    throw new RequestError(403);
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      "X-NightGuard-Session": key,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new RequestError(response.status);
  return response;
}
export async function parse<T>(
  res: Response,
  schema: z.ZodType<T>,
): Promise<T> {
  const check = schema.safeParse(await res.json().catch(() => undefined));
  if (!check.success) throw new RequestError(422);
  return check.data;
}
export async function connect(code: string) {
  const request = ++generation;
  const result = await parse(
    await send("/session", undefined, undefined, code),
    z.object({ admin: z.boolean() }),
  );
  if (request !== generation) throw new RequestError(403);
  pairing = code;
  return result;
}
export function forget() {
  generation++;
  pairing = "";
}
export async function read<T>(
  path: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
) {
  return parse(
    await send(
      path,
      AbortSignal.any([
        ...(signal ? [signal] : []),
        AbortSignal.timeout(15000),
      ]),
    ),
    schema,
  );
}
const schemas = new WeakMap<object, number>();
let seq = 0;
export function useRead<T>(path: string, schema: z.ZodType<T>, enabled = true) {
  if (!schemas.has(schema)) schemas.set(schema, ++seq);
  return useQuery<T, Error>({
    queryKey: [path, schemas.get(schema)],
    queryFn: ({ signal }) => read(path, schema, signal),
    enabled,
    staleTime: 8000,
    retry: false,
  });
}
export async function post(path: string, body: unknown): Promise<unknown> {
  return parse(await send(path, undefined, body), z.object({}).passthrough());
}
