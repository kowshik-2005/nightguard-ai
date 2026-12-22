import { useEffect, useRef, useState, useMemo } from "react";
import {
  Background,
  Controls,
  ControlButton,
  useReactFlow,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { motion } from "motion/react";
import { agentMark, Sigil } from "../Sigil";
import { UserRoundCheck, Cpu, Fingerprint, Maximize } from "lucide-react";
import { useWorkspace } from "../workspace";
import { human, Status } from "../ui";
import "@xyflow/react/dist/style.css";
import "./agents.css";

const roles = [
  {
    id: "investigator",
    name: "Investigator",
    icon: agentMark("investigator"),
    output: "Issue",
    policy:
      "Inspect the source for findings. Only an issue moves to Repair; a clean investigation stops here.",
  },
  {
    id: "repair",
    name: "Repair Agent",
    icon: agentMark("repair"),
    output: "Artifact",
    policy:
      "Prepare a candidate for the finding. Without a candidate artifact, the workflow waits rather than starting verification.",
  },
  {
    id: "guardian",
    name: "Quality Guardian",
    icon: agentMark("guardian"),
    output: "Accepted",
    policy:
      "Check the candidate independently. Rejection stops the workflow. Acceptance opens human review, never an automatic merge.",
  },
  {
    id: "review",
    name: "Human review",
    icon: UserRoundCheck,
    output: "",
    policy:
      "Record a decision against the review evidence. This workflow has no permission to merge.",
  },
];

type Station = Node<
  {
    index: number;
    input: Position;
    exit: Position;
    active: boolean;
    status: string;
    inspect: () => void;
  },
  "station"
>;
function StationNode({ data }: NodeProps<Station>) {
  const { index, input, exit, active, status, inspect } = data;
  const { icon: Icon, name, output } = roles[index]!;
  return (
    <>
      {index > 0 && <Handle type="target" position={input} />}
      <button
        className="as-station nodrag nopan"
        style={{ pointerEvents: "auto" }}
        aria-pressed={active}
        onClick={inspect}
      >
        <span className="as-index mono" aria-hidden="true">
          0{index + 1}
        </span>
        {index === 3 ? (
          <Icon size={23} aria-hidden="true" />
        ) : (
          <Sigil
            name={(["investigator", "repair", "guardian"] as const)[index]}
            size={27}
            state={
              status === "failed" ||
              status === "blocked" ||
              status === "running"
                ? status
                : active
                  ? "selected"
                  : "inactive"
            }
          />
        )}
        <strong>{name}</strong>
        <span className="mono">{human(status)}</span>
      </button>
      {output && <Handle type="source" position={exit} />}
    </>
  );
}
const nodeTypes = { station: StationNode };

function GraphControls() {
  const flow = useReactFlow();
  function fit() {
    // Apply the current bounds directly, even when no node resize is pending.
    const bounds = flow.getNodesBounds(flow.getNodes());
    void flow.fitBounds(bounds, { padding: 0.16 });
  }
  return (
    <Controls showInteractive={false} showFitView={false}>
      <ControlButton aria-label="Fit view" title="Fit view" onClick={fit}>
        <Maximize aria-hidden="true" />
      </ControlButton>
    </Controls>
  );
}

export default function Agents({ compact = false }: { compact?: boolean }) {
  const { loop, events, pulse } = useWorkspace();
  const [selected, select] = useState(0);
  const canvas = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState("folded");
  const vertical = layout === "vertical";
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width } = entry.contentRect;
      setLayout(
        width < 435 ? "vertical" : compact && width >= 790 ? "row" : "folded",
      );
    });
    observer.observe(canvas.current!);
    return () => observer.disconnect();
  }, [compact]);
  const stations = useMemo(
    () =>
      roles.map((role) => ({
        ...role,
        stage: loop?.stages.find((s) =>
          role.id === "review" ? s.stage === "review" : s.role === role.id,
        ),
      })),
    [loop?.stages],
  );
  const current = stations[selected]!;
  const recent = events
    .filter((e) => e.kind === "agent.handoff" && e.role === current.id)
    .sort((a, b) => b.seq - a.seq)
    .slice(0, 3);
  const model = loop?.model;
  const folded = layout === "folded";
  const nodes = useMemo<Station[]>(
    () =>
      stations.map(({ id, stage }, index) => {
        const input =
          vertical || (folded && index === 2)
            ? Position.Top
            : folded && index === 3
              ? Position.Right
              : Position.Left;
        const exit =
          vertical || (folded && index === 1)
            ? Position.Bottom
            : folded && index === 2
              ? Position.Left
              : Position.Right;
        function handle(type: "target" | "source", position: Position) {
          return {
            type,
            position,
            width: 6,
            height: 6,
            x:
              position === Position.Left
                ? -3
                : position === Position.Right
                  ? 165
                  : 81,
            y:
              position === Position.Top
                ? -3
                : position === Position.Bottom
                  ? 109
                  : 53,
          };
        }
        return {
          id,
          type: "station",
          handles: [
            ...(index > 0 ? [handle("target", input)] : []),
            ...(index < 3 ? [handle("source", exit)] : []),
          ],
          width: 168,
          height: 112,
          position: vertical
            ? { x: 0, y: index * 165 }
            : folded
              ? {
                  x: index === 1 || index === 2 ? 308 : 0,
                  y: index >= 2 ? 220 : 0,
                }
              : { x: index * 266, y: 0 },
          data: {
            index,
            input,
            exit,
            active: selected === index,
            status: stage?.status ?? "No data",
            inspect: () => select(index),
          },
        };
      }),
    [folded, vertical, selected, stations],
  );
  const edges = useMemo(
    () =>
      roles.slice(0, -1).map(({ id, output }, i) => ({
        id,
        source: id,
        target: roles[i + 1]!.id,
        label: output,
        type: "straight",
        animated: pulse === id,
        markerEnd: { type: MarkerType.ArrowClosed, color: "#77cabb" },
        style: { stroke: pulse === id ? "#89ffe2" : "#588f8a", strokeWidth: 2 },
        labelStyle: { fill: "#cee3e1", fontSize: 13, fontWeight: 500 },
        labelBgStyle: { fill: "var(--panel)" },
      })),
    [pulse],
  );
  return (
    <section
      className={`as-studio ${compact ? "as-live" : "as-full"}`}
      aria-label="Agent workflow"
    >
      <div className="panel as-board">
        <div className="as-heading">
          <h2>Agent handoffs</h2>
          <small>Select a role to inspect · Drag to pan</small>
        </div>
        <div ref={canvas} className={`as-canvas as-${layout}`}>
          <ReactFlow<Station>
            key={layout}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            colorMode="dark"
            fitView
            fitViewOptions={{ padding: 0.13, maxZoom: 1.25 }}
            minZoom={0.3}
            maxZoom={2}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={false}
            zoomOnScroll={false}
            preventScrolling={false}
          >
            <Background gap={20} color="#394245" />
            <GraphControls />
          </ReactFlow>
        </div>
        <p className="as-sr">
          Investigator passes issues to Repair. Repair sends artifacts to
          Guardian. Accepted candidates go to human review.
        </p>
      </div>
      <div className="as-details">
        <motion.section
          key={selected}
          initial={{ x: 6, opacity: 0.65 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ duration: 0.16 }}
          className="panel"
          aria-live="polite"
        >
          <div className="as-heading">
            <current.icon size={21} aria-hidden="true" />
            <h2>{current.name}</h2>
            <Status value={current.stage?.status ?? "No data"} />
          </div>
          <p>{current.policy}</p>
          {!compact && (
            <div className="as-route">
              <span>{current.output || "Decision"}</span>
              <span>→</span>
              <strong>{roles[selected + 1]?.name ?? "End of workflow"}</strong>
            </div>
          )}
          <div className="as-heading">
            <Fingerprint size={16} />
            {selected === 3 ? "Review proof" : "Handoff receipt"}
          </div>
          <code className="as-hash">
            {current.stage?.receipt ?? "No receipt recorded"}
          </code>
          {recent.map((e) => (
            <div className="as-event" key={e.seq}>
              <time dateTime={e.utc}>{e.utc}</time>
              <span>
                #{e.seq} · {e.outcome ?? e.kind}
              </span>
            </div>
          ))}
        </motion.section>
        {!compact && (
          <section className="panel">
            <div className="as-heading">
              <Cpu size={17} />
              <strong>Mission model route</strong>
            </div>
            {model ? (
              <dl>
                <dt>Provider</dt>
                <dd>{model.provider}</dd>
                <dt>Model</dt>
                <dd>{model.model}</dd>
                <dt>Latency</dt>
                <dd>{model.latencyMs} ms</dd>
                <dt>Fallback</dt>
                <dd>{model.fallback ? "Used" : "Not used"}</dd>
                {model.optimization && (
                  <>
                    <dt>Token limit</dt>
                    <dd>{model.optimization.tokenLimit}</dd>
                    <dt>Output reserve</dt>
                    <dd>{model.optimization.outputReserve}</dd>
                  </>
                )}
              </dl>
            ) : (
              <p>No model route recorded.</p>
            )}
          </section>
        )}
      </div>
    </section>
  );
}
