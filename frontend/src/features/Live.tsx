import { useWorkspace } from "../workspace";
import { Status } from "../ui";
import Agents from "./Agents";
import Timeline, { Worker } from "./Timeline";
export default function Live() {
  const { stream, id } = useWorkspace();
  return (
    <div className="stack">
      <div className="line">
        <div>
          <div className="eyebrow">Flight Recorder · UTC</div>
          <h2>Engineering Black Box</h2>
        </div>
        <Status value={stream} />
      </div>
      <Timeline key={id} />
      <Agents compact />
      <Worker />
    </div>
  );
}
