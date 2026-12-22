import { useState, useEffect, useRef } from "react";
import { Sigil, agentMark } from "./Sigil";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowDown,
  ArrowUpRight,
  Fingerprint,
  History,
  ScanSearch,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import "./landing.css";

const stages = [
  [
    "Predict",
    "Rank known risks using repository signals and the impact of a change.",
  ],
  [
    "Compete",
    "Compare proposed strategies. Only a recorded patch counts as a candidate.",
  ],
  [
    "Prove",
    "Run independent checks on the original revision and the proposed fix.",
  ],
  [
    "Immunize",
    "Capture a reviewed observation for future investigations, not an executable test.",
  ],
  [
    "Evolve",
    "Review prior missions for recurring patterns before carrying lessons forward.",
  ],
] as const;

const agents = [
  {
    icon: agentMark("investigator"),
    name: "Investigator",
    role: "Traces a failure to a reproducible case on the current revision.",
  },
  {
    icon: agentMark("repair"),
    name: "Repair Agent",
    role: "Builds a focused candidate inside the mission’s permitted scope.",
  },
  {
    icon: agentMark("guardian"),
    name: "Quality Guardian",
    role: "Independently checks the repair and records the evidence for review.",
  },
];

// Deterministic particle positions keep the sky still across rerenders.
const fraction = (i: number) => Math.abs(Math.sin(i * 238.731) * 28471.39) % 1;
const sky = Array.from({ length: 650 }, (_, i) => (
  <circle
    key={i}
    cx={fraction(i) * 700}
    cy={fraction(i + 710) * 640}
    r={0.24 + fraction(i + 1430) ** 5 * 1.15}
    opacity={fraction(i + 2500) * 0.75}
  />
));
const threads = Array.from({ length: 72 }, (_, i) => {
  const phase = (i * Math.PI) / 36;
  const points = Array.from({ length: 181 }, (_, j) => {
    const t = (j * Math.PI) / 90;
    const radius =
      161 +
      32 * Math.sin(phase + t * 3) +
      14 * Math.cos(t * 5 - phase) +
      7 * Math.sin(phase * 2 + t * 2);
    return `${(radius * Math.cos(t)).toFixed(1)},${(radius * Math.sin(t)).toFixed(1)}`;
  });
  return (
    <polyline key={i} points={points.join(" ")} opacity={i % 6 ? 0.26 : 0.78} />
  );
});

function Orbit({
  active,
  select,
}: {
  active: number;
  select: (index: number) => void;
}) {
  const reduced = useReducedMotion();
  return (
    <div className="ng-orbit">
      <svg viewBox="0 0 700 640" aria-hidden="true">
        <defs>
          <radialGradient id="ng-halo">
            <stop stopColor="#061511" />
            <stop offset=".36" stopColor="#06201b" />
            <stop offset=".55" stopColor="#00d59d" stopOpacity=".33" />
            <stop offset="1" stopColor="#00b47f" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ng-silk" x2=".8" y2="1">
            <stop stopColor="#cefff6" />
            <stop offset=".4" stopColor="#27ffb1" />
            <stop offset=".72" stopColor="#00a88c" />
            <stop offset="1" stopColor="#89fff2" />
          </linearGradient>
        </defs>
        <g fill="#bbfce6">{sky}</g>
        <g transform="translate(350 320)">
          <circle r="288" fill="url(#ng-halo)" />
          <g fill="none" stroke="#79edc9" strokeWidth=".7">
            {[95, 104, 231, 253, 300].map((r) => (
              <circle
                key={r}
                r={r}
                opacity=".25"
                strokeDasharray={r === 253 ? "1 5" : undefined}
              />
            ))}
            <circle
              r="239"
              strokeDasharray="1 12"
              strokeWidth="5"
              opacity=".4"
            />
            {[-32, 37, 83].map((a) => (
              <ellipse
                key={a}
                rx="330"
                ry="119"
                transform={`rotate(${a})`}
                opacity=".34"
              />
            ))}
            <motion.g
              animate={reduced ? undefined : { rotate: 360 }}
              transition={{ duration: 95, repeat: Infinity, ease: "linear" }}
              stroke="url(#ng-silk)"
              strokeWidth=".85"
            >
              {threads}
            </motion.g>
          </g>
          {stages.map(([name], i) => (
            <g
              key={name}
              transform={`rotate(${72 * i}) translate(0 -231)`}
              fill="#75ffcd"
            >
              <circle r={active === i ? 15 : 8} opacity=".16" />
              <circle r={active === i ? 5 : 3} />
            </g>
          ))}
        </g>
      </svg>
      <img src="/mark.svg" alt="" />
      {stages.map(([name], i) => (
        <button
          type="button"
          key={name}
          aria-pressed={active === i}
          onClick={() => select(i)}
          style={{
            left: `${50 + 40 * Math.sin(i * Math.PI * 0.4)}%`,
            top: `${50 - 42 * Math.cos(i * Math.PI * 0.4)}%`,
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function Launch() {
  return (
    <Link className="ng-launch" to="/app">
      Launch Mission Control <ArrowUpRight size={18} />
    </Link>
  );
}

function Brand() {
  return (
    <a className="ng-brand" href="#top">
      <img src="/mark.svg" alt="" />
      NightGuard AI
    </a>
  );
}

const views = [
  [
    1,
    "Agent Studio",
    "Follow the handoff.",
    "See who investigated the issue, what reached the next agent and where human review begins.",
  ],
  [
    4,
    "Repair Passport",
    "A patch is not proof.",
    "Check scope, regression results and review signatures against the exact revision. Missing evidence stays visible.",
  ],
  [
    5,
    "Time Machine",
    "Rewind without rerunning.",
    "Inspect checkpoints after an interruption. An uncertain operation waits for reconciliation instead of running twice.",
  ],
] as const;
const captures = import.meta.glob<string>("./preview-*.png", {
  query: "?inline",
  import: "default",
});
function Showcase() {
  const [index, show] = useState(0);
  const [id, label, title, description] = views[index];
  const frame = useRef<HTMLElement>(null);
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const mobile = matchMedia("(max-width: 640px)");
    let active = true,
      visible = false,
      revision = 0;
    function load() {
      if (!visible) return;
      const version = ++revision;
      const asset =
        captures[`./preview-${mobile.matches ? 390 : 1440}-${id}.png`];
      setSrc("");
      asset?.()
        .then((url) => {
          if (active && version === revision) setSrc(url);
        })
        .catch(() => {});
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          visible = true;
          observer.disconnect();
          load();
        }
      },
      { rootMargin: "0px 0px -25% 0px" },
    );
    observer.observe(frame.current!);
    mobile.addEventListener("change", load);
    return () => {
      active = false;
      observer.disconnect();
      mobile.removeEventListener("change", load);
    };
  }, [id]);
  return (
    <section ref={frame} id="proof" className="ng-showcase">
      <div className="ng-kicker">
        <Fingerprint size={18} /> Inside NightGuard
      </div>
      <div className="ng-story" aria-live="polite">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <div className="ng-preview">
        <div className="ng-bar">
          <div role="group" aria-label="Product previews">
            {views.map(([key, name], i) => (
              <button
                key={key}
                aria-pressed={index === i}
                onClick={() => show(i)}
              >
                {name}
              </button>
            ))}
          </div>
          <small>
            Application screenshot · illustrative fixture, not live evidence
          </small>
        </div>
        <div className="ng-screen">
          {src ? (
            <img
              alt={`${label} with illustrative mission evidence`}
              src={src}
            />
          ) : (
            <span>{label} · preview unavailable</span>
          )}
        </div>
      </div>
    </section>
  );
}
export default function Landing() {
  const [active, select] = useState(2);
  return (
    <div className="landing" id="top">
      <header>
        <Brand />
        <nav aria-label="Page sections">
          <a href="#loop">Intelligence Loop</a>
          <a href="#agents">Agents</a>
          <a href="#proof">Proof of Repair</a>
        </nav>
        <Link to="/app">
          Mission Control <ArrowUpRight size={16} />
        </Link>
      </header>
      <main>
        <section className="ng-hero" id="loop">
          <div className="ng-copy">
            <div className="ng-kicker">
              <span /> You sleep. We engineer.
            </div>
            <h1>
              Discover
              <br />
              tomorrow’s
              <br />
              bugs <em>tonight.</em>
            </h1>
            <p>
              Three engineering agents investigate defects, propose scoped fixes
              and check the evidence independently. You decide what ships.
            </p>
            <div className="ng-actions">
              <Launch />
              <a href="#proof">
                See the proof <ArrowDown size={16} />
              </a>
            </div>
          </div>
          <div className="ng-figure">
            <Orbit active={active} select={select} />
            <div className="ng-caption" aria-live="polite">
              <b>
                <Sigil name="loop" /> Intelligence Loop &nbsp; / &nbsp; 0
                {active + 1} · {stages[active][0]}
              </b>
              {stages[active][1]} <small>Illustrative sequence</small>
            </div>
          </div>
        </section>
        <Showcase />
        <section id="agents" className="ng-section">
          <div className="ng-kicker">The night shift</div>
          <h2>Three agents. One chain of evidence.</h2>
          <div className="ng-agents">
            {agents.map(({ icon: Icon, name, role }) => (
              <div key={name}>
                <Icon size={28} />
                <h3>{name}</h3>
                <p>{role}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="ng-section ng-policy">
          <div>
            <div className="ng-kicker">
              <History size={16} /> Human oversight
            </div>
            <h2>
              Set the limits.
              <br />
              Keep the keys.
            </h2>
          </div>
          <dl>
            {[
              [
                "Engineering contracts",
                "Define what a repair must preserve. Review before-and-after evidence tied to the exact revisions.",
              ],
              [
                "Trust & Security",
                "Pair locally with read-only access by default. Approval and signature checks remain separate from administrator permissions. No automatic merge.",
              ],
              [
                "Recovery",
                "Inspect checkpoints after an interruption. Uncertain actions wait for review instead of running twice.",
              ],
              [
                "Optimization",
                "Compare context usage with reported model costs. Missing measurements stay unknown.",
              ],
              [
                "Integrations",
                "Omega runs the workflow. Tirion proposes scoped repairs. Docker and SonarQube check the result. Live acceptance pending.",
              ],
            ].map(([name, detail]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{detail}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="ng-end">
          <div className="ng-kicker">
            Local workspace · Live acceptance pending
          </div>
          <h2>
            You sleep. <em>We engineer.</em>
          </h2>
          <Launch />
        </section>
      </main>
      <footer>
        <Brand />
        <a href="#top">Back to top ↑</a>
      </footer>
    </div>
  );
}
