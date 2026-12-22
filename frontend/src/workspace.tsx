import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  eventSchema,
  flightSchema,
  scheduleSchema,
  loopSchema,
  history,
  evidenceSchema,
  type FlightEvent,
} from "./contracts";
import { useRead, send, read } from "./api";

export function mergeEvents(prev: FlightEvent[], items: FlightEvent[]) {
  const map = new Map(prev.map((e) => [e.seq, e]));
  for (const e of items) {
    const prior = map.get(e.seq);
    if (prior && prior.seal !== e.seal) throw Error("Event seal changed");
    map.set(e.seq, e);
  }
  return [...map.values()].sort((a, b) => a.seq - b.seq).slice(-300);
}
export async function consume(
  stream: ReadableStream<Uint8Array>,
  onEvent: (e: FlightEvent) => void,
) {
  const reader = stream.getReader(),
    decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      if (buffer.length > 262144) throw Error("Oversized event");
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines)
        if (line.startsWith("data:"))
          onEvent(eventSchema.parse(JSON.parse(line.slice(5))));
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
async function replay(
  id: string,
  signal: AbortSignal,
  items: FlightEvent[] = [],
) {
  for (let i = 0; i < 60; i++) {
    const cursor = items.at(-1)?.seq ?? 0;
    const page = await read(
      `/v1/missions/${id}/flight?after=${cursor}`,
      flightSchema,
      signal,
    );
    if (page.missionId !== id) throw Error();
    items = mergeEvents(items, page.events);
    if (!page.next) return items;
    if ((items.at(-1)?.seq ?? 0) <= cursor) throw Error();
  }
  throw Error();
}
function useFlight(id: string, live: boolean) {
  const snapshot = useQuery({
    queryKey: [`/v1/missions/${id}/flight`],
    queryFn: ({ signal }) => replay(id, signal),
    enabled: !!id && !live,
    retry: false,
  });
  const [log, setLog] = useState<{ id: string; items: FlightEvent[] }>({
    id: "",
    items: [],
  });
  const [status, setStatus] = useState("Waiting"),
    [pulse, setPulse] = useState<string>();
  const client = useQueryClient();
  useEffect(() => {
    if (!id || !live) return;
    const abort = new AbortController(),
      { signal } = abort;
    let cursor = 0,
      list: FlightEvent[] = [],
      retry = 1000,
      timer: number,
      flash: number,
      throttle: number | undefined;
    const path = `/v1/missions/${id}`;
    function append(items: FlightEvent[]) {
      if (signal.aborted) return;
      list = mergeEvents(list, items);
      cursor = list.at(-1)?.seq ?? cursor;
      setLog({ id, items: list });
    }
    async function load() {
      try {
        setStatus("Connecting");
        append(await replay(id, signal, list));
        const response = await send(`${path}/stream?after=${cursor}`, signal);
        if (
          !response.body ||
          !response.headers.get("content-type")?.includes("text/event-stream")
        )
          throw Error();
        setStatus("Connected");
        retry = 1000;
        await consume(response.body, (event) => {
          if (signal.aborted || event.seq <= cursor) return;
          append([event]);
          if (event.kind === "agent.handoff") {
            setPulse(event.role);
            clearTimeout(flash);
            flash = window.setTimeout(() => setPulse(undefined), 1300);
          }
          if (!throttle)
            throttle = window.setTimeout(() => {
              throttle = undefined;
              void client.invalidateQueries({
                predicate: (q) => String(q.queryKey[0]).startsWith(path),
              });
            }, 300);
        });
      } catch {
        retry = Math.min(retry * 2, 30000);
      } finally {
        if (!signal.aborted) {
          setStatus("Reconnecting · stale");
          timer = window.setTimeout(load, retry);
        }
      }
    }
    void load();
    return () => {
      abort.abort();
      clearTimeout(timer);
      clearTimeout(flash);
      clearTimeout(throttle);
      setPulse(undefined);
    };
  }, [id, client, live]);
  if (!live)
    return {
      events: snapshot.isError ? [] : (snapshot.data ?? []),
      stream: !id
        ? "Waiting"
        : snapshot.isFetching
          ? "Connecting"
          : snapshot.isError
            ? "Snapshot unavailable"
            : "Snapshot",
      pulse: undefined,
    };
  return { events: log.id === id ? log.items : [], stream: status, pulse };
}
function useStore(admin: boolean, live: boolean) {
  const [cursor, setCursor] = useState<number[]>([]),
    [chosen, select] = useState(""),
    [shift, selectShift] = useState("");
  const page = useRead(
    `/v1/missions${cursor.length ? "?cursor=" + cursor.at(-1) : ""}`,
    history,
  );
  const id = chosen || page.data?.missions[0]?.id || "";
  const path = `/v1/missions/${id}`;
  const loopQuery = useRead(path + "/loop", loopSchema, !!id),
    packetQuery = useRead(path + "/evidence", evidenceSchema, !!id);
  const schedule = useRead(`/v1/schedules/${shift}`, scheduleSchema, !!shift);
  const packet =
    packetQuery.data?.missionId === id && !packetQuery.isError
      ? packetQuery.data
      : undefined;
  const data = loopQuery.data;
  const same =
    data &&
    packet &&
    data.missionId === id &&
    data.head === packet.flight.head &&
    data.evidenceHash === packet.sha256 &&
    data.classification === packet.classification;
  const loop = same && !loopQuery.error ? data : undefined;
  const error =
    loopQuery.error ??
    packetQuery.error ??
    (data && packet && !same
      ? Error("Snapshots differ. Refresh before acting.")
      : null);
  return {
    admin,
    page,
    id,
    select,
    shift,
    selectShift,
    schedule,
    loop,
    packet: loop ? packet : undefined,
    error,
    cursor,
    setCursor,
    ...useFlight(id, live),
  };
}
const Workspace = createContext<ReturnType<typeof useStore> | null>(null);
export const useWorkspace = () => useContext(Workspace)!;
export function Provider({
  children,
  admin,
  live,
}: {
  children: ReactNode;
  admin: boolean;
  live: boolean;
}) {
  return (
    <Workspace.Provider value={useStore(admin, live)}>
      {children}
    </Workspace.Provider>
  );
}
