import "./instruments.css";
import { motion, useReducedMotion } from "motion/react";

// A cut corner, a four-point beacon and a common 32-unit optical grid.
const geometry = {
  loop: "M6 10 16 4l10 6v12l-10 6-10-6V10m0 0 6 3m14-3-6 3m-4 15v-7M13 16l3-4 3 4-3 4z",
  tomorrow:
    "M3 22h26M6 18a10 10 0 0 1 20 0M16 4v4m-9 2-3-3m21 3 3-3M11 26h10m-8-7 8-7-4 7z",
  parallel: "M4 16h4l6-9h10m-4-4 5 4-5 4M8 16l6 9h10m-4-4 5 4-5 4M14 16h13",
  passport: "M6 5h17l4 4v18H6zM11 5v22m4-6h7m-6-7 3-4 4 4-4 4z",
  immunity:
    "M16 3 27 9v13l-11 7-11-7V9zM11 9c0 7 10 7 10 14m0-14c0 7-10 7-10 14m2-12h6m-6 10h6",
  immortal:
    "M6 10a12 12 0 0 1 21 3m1-6-1 6-5-2M26 22A12 12 0 0 1 5 19m-1 6 1-6 5 2M10 16l6-5 6 5-6 5z",
  recorder:
    "M4 10 16 4l12 6v13l-12 6-12-6zm0 0 12 6 12-6M16 16v13M8 17v3m4-2v5m8-3 4-2",
  contract:
    "M7 28V4h13l5 5v7M19 4v7h6M11 14h6m-6 5h4m-8 9h5m4-1 1-5 8-6 3 3-8 7z",
  replay: "M4 12a12 12 0 1 1 2 12M4 6v7h7m5-4v8l6 3M3 18h7m-5 4h7",
  intelligence: "M3 16 10 5h12l7 11-7 11H10zM4 16h6l3-4 4 9 3-6 2 1h6",
  trust:
    "M16 3 27 8v8q-1 8-11 13Q6 24 5 16V8zM12 14v-2a4 4 0 0 1 8 0v2m-9 0h10v7H11zm5 3v1",
  investigator:
    "M3 12V6l5-3h7M3 18v6l5 3h6m6-24 6 4v7m-4 1a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 8 8M12 15h6m-3-3v6",
  repair: "M3 10 13 4l5 3-8 5 6 4 9-6 3 3-3 7-7 1-9 8-5-5 9-8M7 24l2 2",
  guardian: "M16 3 28 9l-3 12-9 8-9-8L4 9zM4 9l12 4 12-4M16 3v10m-5 4 4 4 6-6",
} as const;
export type Mark = keyof typeof geometry;
type Tone =
  | "active"
  | "inactive"
  | "selected"
  | "running"
  | "verified"
  | "blocked"
  | "failed";
export function Sigil({
  name,
  size = 22,
  state = "active",
}: {
  name: Mark;
  size?: number;
  state?: Tone;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.svg
      aria-hidden="true"
      className="ng-sigil"
      data-mark={name}
      data-tone={state}
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      animate={{ scale: !reduced && state === "selected" ? 1.09 : 1 }}
      transition={{ duration: 0.16 }}
    >
      <path d={geometry[name]} />
      {state === "running" && (
        <motion.circle
          r="2"
          cx="26"
          cy="5"
          fill="currentColor"
          animate={reduced ? {} : { opacity: [1, 0.35, 1] }}
          transition={{ duration: 0.8, repeat: 2 }}
        />
      )}
      {["verified", "blocked", "failed"].includes(state) && (
        <g>
          <circle cx="25" cy="24" r="6" fill="var(--surface-deep,#0c1015)" />
          <path
            d={
              state === "verified"
                ? "M22 24l2 2 4-4"
                : state === "blocked"
                  ? "M22 24h6"
                  : "M23 22l4 4m0-4-4 4"
            }
          />
        </g>
      )}
    </motion.svg>
  );
}
export function agentMark(name: Mark) {
  return function AgentMark({
    size = 22,
    state,
  }: {
    size?: number;
    state?: Tone;
  }) {
    return <Sigil name={name} size={size} state={state} />;
  };
}
