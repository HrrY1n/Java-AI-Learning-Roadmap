import type { ReactNode } from "react";
import type { LearningState } from "../lib/learning-store";

export type Change = (recipe: (current: LearningState) => LearningState) => void;
export type PageProps = {
  state: LearningState;
  change: Change;
  notify: (message: string) => void;
};
export const timestamp = () => new Date().toISOString();
export const lessonLink = (id = "day01") => `#/lesson/${id}`;
export const labLink = (id = "scores") => `#/lab/${id}`;
export const dateLabel = (date: string) =>
  new Date(date).toLocaleString("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

export function Eyebrow({ children }: { children: ReactNode }) {
  return <div className="eyebrow">{children}</div>;
}
export function Badge({
  children,
  tone = "",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
export function SectionTitle({
  index,
  title,
  action,
}: {
  index?: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-title">
      <h2>
        {index && <span className="section-index">{index}</span>}
        {title}
      </h2>
      {action}
    </div>
  );
}
