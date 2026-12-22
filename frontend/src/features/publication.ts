export type Entry = { label: string; value: string; ref: string };
export type Chapter = { title: string; intro: string; entries: Entry[] };
export type RecordPoint = {
  utc: string;
  kind: string;
  ref: string;
  detail: string;
};
export type Publication = {
  sourceKey: string;
  id: string;
  date: string;
  scope: "daily" | "shift";
  repository: string;
  revision: string;
  window: string;
  outcome: string;
  objective: string;
  partial: boolean;
  metrics: Entry[];
  events: RecordPoint[];
  chapters: Chapter[];
  missions: {
    id: string;
    target: string;
    state: string;
    integrity: string;
    entries: Entry[];
  }[];
  decisions: Entry[];
  evidence: unknown;
  signed: false;
  mergeAllowed: false;
};
