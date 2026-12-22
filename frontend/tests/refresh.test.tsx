import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { connect, forget } from "../src/api";
import { Provider, useWorkspace } from "../src/workspace";
import Contract from "../src/features/Contract";

const id = "11111111-1111-4111-8111-111111111111";
afterEach(() => {
  cleanup();
  forget();
  vi.unstubAllGlobals();
});
function Panel() {
  const { selectShift, select, events } = useWorkspace();
  return (
    <>
      <button onClick={() => selectShift(id)}>Schedule</button>
      <button onClick={() => select(id)}>Mission</button>
      <span>{events.at(-1)?.kind}</span>
      <Contract />
    </>
  );
}
async function setup(mode: string, cursor?: number) {
  let reads = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      if (path === "/session") return Response.json({ admin: true });
      if (path.includes("/flight?"))
        return Response.json({
          missionId: id,
          next: null,
          mergeAllowed: false,
          events: [
            {
              seq: 1,
              kind: `snapshot-${++reads}`,
              utc: new Date().toISOString(),
              seal: null,
            },
          ],
        });
      if (path.includes("/schedules/"))
        return Response.json({
          id,
          version: 3,
          cursor,
          state: "active",
          approved: false,
          reserved: 0,
          stalled: false,
          policy: {
            repository: "nightguard-local",
            objective: "maintain",
            mode,
            tasks: ["repository", "impact", "adapters", "repair"],
            start: new Date().toISOString(),
            hours: 6,
            risk: 80,
            requests: 1,
            costMicros: null,
          },
        });
      return new Response(null, { status: 404 });
    }),
  );
  await connect("test");
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <Provider admin live={false}>
        <Panel />
      </Provider>
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByText("Schedule"));
  await screen.findByText("Selected contract");
  return { user, client };
}
it.each([
  ["manual", 1, "impact"],
  ["assisted", 0, "adapters"],
  ["assisted", 3, "repair"],
  ["auto", 0, "repair"],
  ["night", 5, "repair"],
] as const)(
  "confirms the %s gate from cursor %i",
  async (mode, cursor, task) => {
    const { user } = await setup(mode, cursor);
    expect(screen.getByText("Review draft").getAttribute("type")).toBe("submit");
    await user.click(screen.getByText("Approve"));
    expect(screen.getByRole("dialog").textContent).toContain(
      `Approval target: ${task}.`,
    );
  },
);
it.each([undefined, 4])(
  "withholds approval for unknown or exhausted cursor %s",
  async (cursor) => {
    await setup("manual", cursor);
    expect(screen.queryByText("Approve")).toBeNull();
  },
);
it("refreshes snapshot replay on workspace and mutation invalidation", async () => {
  const { user, client } = await setup("manual", 0);
  await user.click(screen.getByText("Mission"));
  await screen.findByText("snapshot-1");
  await client.invalidateQueries();
  await screen.findByText("snapshot-2");
  await user.click(screen.getByText("Approve"));
  await user.click(screen.getByText("Confirm"));
  await screen.findByText("snapshot-3");
});
