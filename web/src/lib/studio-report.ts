import exercises from "../studio.json";
import { importEvidence, validateBackup, validateEvidence, type Evidence, type LearningState } from "./learning-store";
import { isStudioEvidence, type StudioId } from "./studio-guide";

export type StudioReport = { version: 1; source: string; evidence: Evidence };

const MAX_REPORT_BYTES = 10_000_000;
const MAX_SOURCE_BYTES = 128 * 1024;

// 核对 CLI 约定的包和顶层 public class。Java 语法与实际执行由本机 JDK 验证。
function matchesDeclarations(source: string, packageName: string, className: string): boolean {
  const code = source.replace(
    /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\r\n]*|"""(?:\\[\s\S]|(?!""")[^\\])*"""|"(?:\\[\s\S]|[^"\\\r\n])*"|'(?:\\[\s\S]|[^'\\\r\n])*'/g,
    " ",
  );
  const pkg = /\bpackage\s+([\w$]+(?:\s*\.\s*[\w$]+)*)\s*;/.exec(code);
  if (pkg?.[1].replace(/\s+/g, "") !== packageName) return false;
  const declarations = /[{}]|\bpublic\s+(?:(?:final|abstract|strictfp|sealed|non-sealed)\s+)*class\s+([\w$]+)/g;
  let depth = 0;
  for (const token of code.matchAll(declarations)) {
    if (token[0] === "{") depth++;
    else if (token[0] === "}") depth--;
    else if (depth === 0 && token[1] === className) return true;
  }
  return false;
}

export async function parseStudioReport(file: File, exerciseId: string): Promise<StudioReport> {
  const exercise = exercises.find((item) => item.id === exerciseId);
  if (!exercise) throw new Error("无法识别这道训练工坊练习。");
  if (file.size > MAX_REPORT_BYTES) throw new Error("工坊报告超过 10 MB，已拒绝读取。");

  let input: unknown;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    input = JSON.parse(text);
  } catch {
    throw new Error("无法读取工坊报告，请选择本地验证器生成的 UTF-8 JSON 文件。");
  }
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      !("version" in input) || input.version !== 1)
    throw new Error("工坊报告版本不受支持，请使用第 1 版报告。");
  if (!("source" in input) || !("evidence" in input) || Object.keys(input).length !== 3)
    throw new Error("工坊报告格式错误，应包含版本、源码和验证记录。");
  const source = input.source;
  if (typeof source !== "string" || !source.trim() || /[\0\uD800-\uDFFF]/u.test(source))
    throw new Error("报告中的 Java 源码不是有效文本。");
  if (source.length > MAX_SOURCE_BYTES || new TextEncoder().encode(source).byteLength > MAX_SOURCE_BYTES)
    throw new Error("报告中的 Java 源码超过 128 KiB。");

  if (!globalThis.crypto?.subtle) throw new Error("当前页面无法核对 SHA-256 源码指纹，请使用 HTTPS 或 localhost 打开工坊。");
  const evidence = await importEvidence(input.evidence, "studio." + exerciseId, source);
  if (!isStudioEvidence(exerciseId as StudioId, evidence))
    throw new Error("报告的用例与本题预设不一致，请用当前题目的完整用例重新验证。");
  if (!matchesDeclarations(source, exercise.packageName, exercise.className))
    throw new Error("报告源码的包名或顶层 public class 与本题不一致。");
  return { version: 1, source, evidence };
}

// source 与指纹在 parseStudioReport 中异步核对；这里基于最新状态一次合并草稿和实测记录。
export function mergeStudioReport(state: LearningState, report: StudioReport, replaceDraft = false): LearningState {
  const evidence = validateEvidence(report.evidence);
  const key = evidence.exerciseId;
  const exercise = exercises.find((item) => "studio." + item.id === key);
  if (!exercise || !isStudioEvidence(exercise.id as StudioId, evidence))
    throw new Error("此报告与训练工坊预设不一致，无法关联。");
  const existing = state.evidence.find((item) => item.id === evidence.id);
  if (existing && JSON.stringify(validateEvidence(existing)) !== JSON.stringify(evidence))
    throw new Error("同一验证 ID 的内容冲突，已取消导入。请保留两份原始报告。");

  const draft = state.drafts[key];
  const sameSource = draft?.code === report.source;
  if (existing && sameSource) return state;
  if (!replaceDraft && !sameSource) {
    const reportTime = Date.parse(evidence.createdAt);
    const newerEvidence = state.evidence.some((item) =>
      item.exerciseId === key && item.sourceHash !== evidence.sourceHash && Date.parse(item.createdAt) > reportTime,
    );
    if (newerEvidence || (draft && Date.parse(draft.updatedAt) > reportTime))
      throw new Error("该报告早于本地草稿或更新的实测记录，源码也不同。恢复旧源码前请明确确认覆盖。");
    if (draft) throw new Error("当前草稿与报告源码不同，导入前请明确确认覆盖草稿。");
  }
  const now = new Date().toISOString();
  return validateBackup({
    ...state,
    updatedAt: now,
    drafts: sameSource ? state.drafts : { ...state.drafts, [key]: { code: report.source, updatedAt: now } },
    evidence: existing ? state.evidence : [...state.evidence, evidence],
  });
}
