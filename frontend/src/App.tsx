import { lazy, Suspense, useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Routes,
  Route,
  useLocation,
  useNavigate,
  Navigate,
} from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { Sigil } from "./Sigil";
import { motion } from "motion/react";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  Blocks,
  Settings2,
  GitBranch,
  Shield,
  ChevronsUpDown,
  ChevronRight,
  Command,
  FileCheck2,
  History,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  PanelLeft,
  RefreshCw,
  Search,
  Sunrise,
  Wrench,
} from "lucide-react";
import { Provider, useWorkspace } from "./workspace";
import { connect, forget } from "./api";
import {
  Button,
  IconButton,
  Modal,
  Notice,
  Skeleton,
  Status,
  human,
  short,
} from "./ui";
import Trust from "./Trust";
import "./desk.css";
import { uuid } from "./contracts";
const Mission = lazy(() => import("./features/Mission")),
  Agents = lazy(() => import("./features/Agents")),
  Live = lazy(() => import("./features/Live")),
  Repair = lazy(() => import("./features/Repair")),
  Quality = lazy(() => import("./features/Quality")),
  Recovery = lazy(() => import("./features/Recovery")),
  Analytics = lazy(() => import("./features/Analytics")),
  Briefing = lazy(() => import("./features/Briefing"));
const pages = [
  ["", "Mission Control", LayoutDashboard, Mission],
  ["agents", "Agent Studio", Blocks, Agents],
  ["live", "Live Execution", Activity, Live],
  ["repairs", "Repair Center", Wrench, Repair],
  ["quality", "Quality Center", FileCheck2, Quality],
  ["recovery", "Recovery Center", History, Recovery],
  ["analytics", "Intelligence Analytics", BarChart3, Analytics],
  ["briefing", "Morning Briefing", Sunrise, Briefing],
] as const;
function Brand() {
  return (
    <Link to="/" className="brand" aria-label="NightGuard AI home">
      <img src="/mark.svg" alt="" />
      <span>
        NightGuard <b>AI</b>
      </span>
    </Link>
  );
}
function Pair({ unlock }: { unlock: (admin: boolean) => void }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  return (
    <main className="pair">
      <div className="panel stack">
        <Brand />
        <div className="lock-track">
          <Shield />
          <i />
          <LockKeyhole />
          <i />
          <GitBranch />
        </div>
        <div className="eyebrow">Local access · nightguard-local</div>
        <h1>Connect your workspace</h1>
        <p>
          Start the local bridge, then paste the private pairing code from your
          terminal. This tab keeps it in memory only.
        </p>
        <code>
          cd frontend
          <br />
          npm run local
        </code>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const key = String(new FormData(form).get("code")).trim();
            form.reset();
            setBusy(true);
            setError(false);
            try {
              unlock((await connect(key)).admin);
            } catch {
              setError(true);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Local pairing code
            <input
              type="password"
              name="code"
              required
              autoComplete="off"
              maxLength={64}
            />
          </label>
          {error && (
            <Notice>
              Could not pair. Check the local server address and pairing code.
              Do not enter API credentials.
            </Notice>
          )}
          <Button primary disabled={busy}>
            {busy ? "Connecting…" : "Open Mission Control"}
            <ArrowRight size={16} />
          </Button>
        </form>
        <Link to="/">Return to overview</Link>
      </div>
    </main>
  );
}
function Palette({ close }: { close: () => void }) {
  const { page, select } = useWorkspace(),
    navigate = useNavigate(),
    [term, set] = useState("");
  const key = term.trim().toLowerCase();
  const results = [
    ...pages.map(([route, name]) => ({
      name,
      run: () => navigate("/app/" + route),
    })),
    {
      name: "Inspect evidence · Repair Passport",
      run: () => navigate("/app/quality"),
    },
    {
      name: "Execution settings · Engineering contract",
      run: () => navigate("/app?contract=1"),
    },
    ...(page.data?.missions ?? []).map((m) => ({
      name: `${m.target} · ${m.id}`,
      run: () => {
        select(m.id);
        navigate("/app");
      },
    })),
  ].filter((r) => r.name.toLowerCase().includes(key));
  if (uuid.safeParse(key).success)
    results.unshift({
      name: "Inspect mission by ID",
      run: () => {
        select(key);
        navigate("/app/quality");
      },
    });
  return (
    <Modal
      open
      close={close}
      title="Command center"
      description="Ctrl / ⌘ K · Open   ·   Esc · Dismiss"
    >
      <input
        aria-label="Search pages or missions"
        value={term}
        placeholder="Search screens, loaded missions or paste a UUID"
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) {
            results[0].run();
            close();
          }
        }}
      />
      <div className="commands">
        {results.map((r) => (
          <button
            key={r.name}
            onClick={() => {
              r.run();
              close();
            }}
          >
            {r.name}
            <ChevronRight size={15} />
          </button>
        ))}
        {!results.length && <p>No matches on this page.</p>}
      </div>
    </Modal>
  );
}
function LoopRail() {
  const { loop, packet } = useWorkspace();
  if (!loop) return null;
  const steps = [
    [
      "Predict",
      loop.findings.length
        ? `${loop.findings.length} finding${loop.findings.length === 1 ? "" : "s"}`
        : "No findings",
      "repairs",
    ],
    ["Compete", packet?.proof ? "One evidenced" : "No comparison", "repairs"],
    ["Prove", human(loop.classification), "quality"],
    ["Immunize", human(loop.memory.status), "analytics"],
    ["Evolve", human(loop.recommendation), "briefing"],
  ];
  return (
    <nav aria-label="Signature Intelligence Loop" className="rail">
      {steps.map(([label, detail, path], i) => {
        const mark = (
          [
            "tomorrow",
            "parallel",
            "passport",
            "immunity",
            "intelligence",
          ] as const
        )[i];
        return (
          <Link key={label} title={`${label} · ${detail}`} to={"/app/" + path}>
            <span className="rail-icon">
              <Sigil name={mark} size={22} />
            </span>
            <span>
              <b>{label}</b>
              <small>{detail}</small>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
function Shell({ logout }: { logout: () => void }) {
  const { page, admin, id, select, schedule, events, loop, error, stream } =
      useWorkspace(),
    client = useQueryClient(),
    location = useLocation();
  const current =
    pages.find((p) => "/app/" + p[0] === location.pathname) ?? pages[0];
  const [dialog, set] = useState(""),
    [collapsed, collapse] = useState(false);
  useEffect(() => {
    const hot = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        set("palette");
      }
    };
    window.addEventListener("keydown", hot);
    return () => window.removeEventListener("keydown", hot);
  }, []);
  useEffect(() => {
    document.title = current[1] + " · NightGuard AI";
    window.scrollTo(0, 0);
  }, [current]);
  const nav = (
    <nav aria-label="Workspace">
      {pages.map(([path, label, Icon], i) => (
        <div key={label}>
          {[0, 3, 6].includes(i) && (
            <small>
              {i === 0 ? "Orchestrate" : i === 3 ? "Evidence" : "Insights"}
            </small>
          )}
          <NavLink
            to={path ? "/app/" + path : "/app"}
            end
            title={label}
            aria-label={label}
            onClick={() => set("")}
          >
            {current[1] === label && (
              <motion.i
                layoutId="nav-beacon"
                aria-hidden="true"
                className="nav-beacon"
                transition={{ duration: 0.17 }}
              />
            )}
            <Icon size={17} />
            <span>{label}</span>
          </NavLink>
        </div>
      ))}
    </nav>
  );
  return (
    <div className={"shell " + (collapsed ? "fold" : "")}>
      <a href="#content" className="skip">
        Skip to content
      </a>
      <aside>
        <Brand />
        {nav}
        <footer>
          <button
            aria-label="Workspace settings"
            title="Workspace settings"
            onClick={() => set("settings")}
          >
            <Settings2 size={17} />
            <span>Workspace settings</span>
          </button>
          <div className="mono">LOCAL · {admin ? "ADMIN" : "READ ONLY"}</div>
          <button onClick={logout} aria-label="Lock workspace">
            <LogOut size={16} />
            <span>Lock workspace</span>
          </button>
        </footer>
      </aside>
      <div className="surface">
        <header className="toolbar">
          <button
            className="mobile icon"
            aria-label="Open menu"
            onClick={() => set("menu")}
          >
            <Menu />
          </button>
          <button
            className="desktop icon"
            aria-label="Toggle navigation"
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft size={18} />
          </button>
          <span className="crumb">
            <GitBranch size={16} />
            nightguard-local <ChevronRight size={14} />
          </span>
          <button
            className="switch-mission"
            aria-label="Switch mission"
            title={id || "Select mission"}
            onClick={() => set("missions")}
          >
            <span>{id ? short(id) : "Missions"}</span>
            <ChevronsUpDown size={15} />
          </button>
          <button
            className="search"
            onClick={() => set("palette")}
            aria-label="Open command palette"
          >
            <Search size={16} />
            <span>Search workspace</span>
            <kbd>
              <Command size={12} /> K
            </kbd>
          </button>
          <Status
            value={
              page.isError
                ? "Offline"
                : page.isPending
                  ? "Connecting"
                  : "Connected"
            }
          />
          <IconButton
            label="Refresh workspace"
            onClick={() => void client.invalidateQueries()}
          >
            <RefreshCw size={17} />
          </IconButton>
          <IconButton label="Operational events" onClick={() => set("events")}>
            <Bell size={17} />
          </IconButton>
        </header>
        <main id="content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {pages.indexOf(current) < 3
                  ? "Operations"
                  : pages.indexOf(current) < 6
                    ? "Evidence"
                    : "Intelligence"}{" "}
                <ChevronRight size={12} />{" "}
                {schedule.data
                  ? `${schedule.data.policy.mode} · ${schedule.data.state}`
                  : "Local workspace"}
              </div>
              <h1>{current[1]}</h1>
            </div>
            <div className="actions">
              {loop && <Status value={loop.state} />}
              <button
                className="scope"
                onClick={() => set("settings")}
                title="Trust & Security"
              >
                <Shield size={15} />
                {admin ? "Administrator" : "Read only"}
              </button>
            </div>
          </div>
          {page.error && (
            <Notice>
              {page.error.message} Check the ledger and bridge.{" "}
              <button onClick={logout}>Reconnect</button>
            </Notice>
          )}
          {error && (
            <Notice>
              {error.message}{" "}
              <button onClick={() => void client.invalidateQueries()}>
                Refresh evidence
              </button>
            </Notice>
          )}
          <LoopRail />
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            <Suspense fallback={<Skeleton />}>
              <Routes>
                {pages.map(([route, , , Screen]) => (
                  <Route path={route || "/"} key={route} element={<Screen />} />
                ))}
                <Route path="*" element={<Navigate to="/app" replace />} />
              </Routes>
            </Suspense>
          </motion.div>
          <p className="footnote">
            NightGuard AI · Local workspace · Live acceptance pending ·
            Automatic merge disabled
          </p>
        </main>
      </div>
      {dialog === "settings" && (
        <Modal
          open
          title="Workspace settings"
          description="Local session and selected mission"
          close={() => set("")}
        >
          <Trust close={() => set("")} />
        </Modal>
      )}
      {dialog === "missions" && (
        <Modal
          open
          title="Switch mission"
          description="Select from this history page without leaving the current view."
          close={() => set("")}
        >
          <div className="commands">
            {page.data?.missions.map((m) => (
              <button
                key={m.id}
                aria-pressed={m.id === id}
                onClick={() => {
                  select(m.id);
                  set("");
                }}
              >
                <span>
                  {human(m.target)} · {short(m.id)}
                </span>
                <Status value={m.state} />
              </button>
            ))}
          </div>
          {!page.data?.missions.length && (
            <Notice>
              {page.isError
                ? "History unavailable. Check your connection."
                : "No missions on this page."}
            </Notice>
          )}
          <Link className="btn" to="/app" onClick={() => set("")}>
            Browse mission history <ArrowRight size={16} />
          </Link>
        </Modal>
      )}
      {dialog === "palette" && <Palette close={() => set("")} />}
      {dialog === "menu" && (
        <Modal
          title="Workspace"
          description="nightguard-local"
          open
          close={() => set("")}
        >
          <div className="mobile-nav">{nav}</div>
          <Button onClick={() => set("settings")}>Workspace settings</Button>
          <Button onClick={logout}>Lock workspace</Button>
        </Modal>
      )}
      {dialog === "events" && (
        <Modal
          title="Operational events"
          description="Latest observed events for the selected mission"
          open
          close={() => set("")}
        >
          {events
            .slice(-8)
            .reverse()
            .map((e) => (
              <p key={e.seq}>
                <code>{e.utc.slice(11, 19)} UTC</code> · {e.kind}
              </p>
            ))}
          {!events.length && (
            <p>
              {stream === "Snapshot unavailable"
                ? "Flight unavailable. Refresh the workspace."
                : "No events available."}
            </p>
          )}
          <Link onClick={() => set("")} to="/app/live">
            Inspect execution →
          </Link>
        </Modal>
      )}
    </div>
  );
}
export default function App() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 60000 } },
      }),
  );
  const [admin, unlock] = useState<boolean>();
  const { pathname } = useLocation();
  useEffect(
    () => () => {
      forget();
      client.clear();
    },
    [client],
  );
  return admin === undefined ? (
    <Pair unlock={unlock} />
  ) : (
    <Tooltip.Provider delayDuration={300}>
      <QueryClientProvider client={client}>
        <Provider admin={admin} live={pathname === "/app/live"}>
          <Shell
            logout={() => {
              forget();
              client.clear();
              unlock(undefined);
            }}
          />
        </Provider>
      </QueryClientProvider>
    </Tooltip.Provider>
  );
}
