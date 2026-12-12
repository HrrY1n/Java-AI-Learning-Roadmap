import { useEffect, useSyncExternalStore } from "react";
import type { GitCommandStep, LessonCodeFile, TopicCheck } from "./content-types";
import bodiesUrl from "./generated/content-bodies.json?url";

export interface TopicLessonBody {
  markdown: string;
  code: string;
  check?: TopicCheck;
  dependencies?: LessonCodeFile[];
  gitSteps?: GitCommandStep[];
}

export interface ContentBodies {
  topics: Record<string, TopicLessonBody>;
  documents: Record<string, string>;
}

type LoadState =
  | { status: "idle" | "loading" | "error"; bodies: null }
  | { status: "ready"; bodies: ContentBodies };

let state: LoadState = { status: "idle", bodies: null };
let pending: Promise<ContentBodies> | null = null;
const listeners = new Set<() => void>();

function publish(next: LoadState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasTextFields(value: unknown, fields: string[]): value is Record<string, unknown> {
  return isRecord(value) && fields.every((field) =>
    typeof value[field] === "string" && value[field].trim().length > 0);
}

function isCheck(value: unknown): value is TopicCheck {
  if (!hasTextFields(value, ["question", "hint", "why", "transfer"])) return false;
  const { choices, answer } = value;
  return Array.isArray(choices) && choices.length === 3 &&
    choices.every((choice) => typeof choice === "string" && choice.trim().length > 0) &&
    new Set(choices.map((choice: string) => choice.trim())).size === 3 &&
    typeof answer === "number" && Number.isInteger(answer) && answer >= 0 && answer < choices.length;
}

function isTopicBody(body: unknown): body is TopicLessonBody {
  return isRecord(body) && typeof body.markdown === "string" && typeof body.code === "string" &&
    (body.check === undefined || isCheck(body.check)) &&
    (body.dependencies === undefined || (Array.isArray(body.dependencies) && body.dependencies.every(
      (file) => hasTextFields(file, ["path", "className", "packageName", "code"])))) &&
    (body.gitSteps === undefined || (Array.isArray(body.gitSteps) && body.gitSteps.every(
      (step) => hasTextFields(step, ["command", "explanation", "repoStateBefore", "repoStateAfter"]))));
}

function isContentBodies(value: unknown): value is ContentBodies {
  return isRecord(value) && isRecord(value.documents) && isRecord(value.topics)
    && Object.values(value.documents).every((text) => typeof text === "string")
    && Object.values(value.topics).every(isTopicBody);
}

// URL 由 Vite 生成。正文按需 fetch，连接中断后可重新请求同一份 JSON；
// 正文、搜索和专题共享同一次请求，并在任何一个入口重试成功后一起更新。
export function loadContentBodies(refresh = false): Promise<ContentBodies> {
  if (pending) return pending;
  if (!refresh && state.status === "ready") return Promise.resolve(state.bodies);
  publish({ status: "loading", bodies: null });
  pending = fetch(bodiesUrl, { cache: "no-cache" })
    .then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bodies: unknown = await response.json();
      if (!isContentBodies(bodies)) throw new Error("正文资源格式错误");
      publish({ status: "ready", bodies });
      return bodies;
    })
    .catch((error: unknown) => {
      publish({ status: "error", bodies: null });
      throw error;
    })
    .finally(() => { pending = null; });
  return pending;
}

// 页面靠共享状态显示错误；这里消费 Promise 的失败，避免在后台留下未处理的拒绝。
export function retryContentBodies() {
  void loadContentBodies(true).catch(() => {});
}

const getState = () => state;

export function useContentBodies(enabled = true): LoadState {
  const snapshot = useSyncExternalStore(subscribe, getState);
  useEffect(() => {
    if (enabled && state.status !== "ready") retryContentBodies();
  }, [enabled]);
  return snapshot;
}
