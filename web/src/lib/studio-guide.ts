import bank from "../studio.json";
import type { Evidence, LearningState } from "./learning-store";
import { sha256 } from "./services";

const studioIds = ["scores", "calculator", "menu", "refactor"] as const;
export type StudioId = (typeof studioIds)[number];
type StudioStatus = "new" | "draft" | "failed" | "passed" | "due" | "review" | "stale";

type StudioItem = {
  status: StudioStatus;
  reason: string;
  dueAt: string | null;
  evidence: Evidence | null;
};

export type StudioPlan = {
  id: StudioId;
  reason: string;
  action: string;
  items: Record<StudioId, StudioItem>;
};

const exercises = new Map(bank.map((exercise) => [exercise.id, exercise]));

// 记录的完整性由学习存储校验。这里进一步约束本题、整套用例和输出比较方式。
export function isStudioEvidence(id: StudioId, evidence: Evidence): boolean {
  const exercise = exercises.get(id);
  return !!exercise && evidence.exerciseId === `studio.${id}` && evidence.origin === "local-jdk" &&
    evidence.cases.length === exercise.cases.length &&
    exercise.cases.every((test, index) => {
      const actual = evidence.cases[index];
      return actual.match === "exact" && actual.label === test.label &&
        actual.input === test.input && actual.expected === test.expected;
    });
}

const reviewDays = [1, 3, 7, 14];
const dayMs = 24 * 60 * 60 * 1000;

// 达到上次约定的复习时间后，再次通过才延长间隔。反复点击运行不会推迟复习。
// 期间失败会重置间隔。只使用截至当前这份匹配证据的运行历史。
function nextReview(history: Evidence[], last: Evidence): string | null {
  if (!last.allPassed) return null;
  let step = 0;
  let due = 0;
  for (const run of history) {
    const time = Date.parse(run.createdAt);
    if (!run.allPassed) {
      step = 0;
      due = 0;
    } else if (!due || time >= due) {
      due = time + reviewDays[step] * dayMs;
      step = Math.min(step + 1, reviewDays.length - 1);
    }
    if (run === last) break;
  }
  return new Date(due).toISOString();
}

async function itemFor(id: StudioId, state: LearningState, now: Date): Promise<StudioItem> {
  const exercise = exercises.get(id);
  if (!exercise) throw new Error(`缺少工坊题目：${id}`);
  const key = `studio.${id}`;
  const draft = state.drafts[key];
  const code = draft?.code ?? exercise.starterCode;
  const history = state.evidence.filter((record) => isStudioEvidence(id, record))
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
      Number(b.allPassed) - Number(a.allPassed));
  const hash = history.length ? await sha256(code) : null;
  const current = history.filter((record) => record.sourceHash === hash).at(-1) ?? null;
  const previous = history.at(-1) ?? null;
  const dueAt = current ? nextReview(history, current) : null;

  if (current && !current.allPassed) {
    const failed = current.cases.find((test) => !test.passed);
    return { status: "failed", reason: `当前代码未通过「${failed?.label ?? "本地用例"}」。`, evidence: current, dueAt };
  }
  if (state.reflections[key]?.needsReview) {
    const reason = !current && previous
      ? "你已标记复习，当前版本也需要重新验证。"
      : "你在这道题的复盘中标记了需要再练。";
    return { status: "review", reason, evidence: current, dueAt };
  }
  if (current && dueAt) {
    if (now.getTime() >= Date.parse(dueAt)) {
      return { status: "due", reason: "上次通过后的复习间隔已到，可以闭卷重做。", evidence: current, dueAt };
    }
    return { status: "passed", reason: "当前代码已通过全部工坊用例，还没到复习时间。", evidence: current, dueAt };
  }
  if (previous) {
    return { status: "stale", reason: "上次验证的是另一个源码版本，当前代码还需重跑。", evidence: previous, dueAt: null };
  }
  const hint = state.hints[key] ?? 0;
  if (draft && code !== exercise.starterCode) {
    return { status: "draft", reason: hint
      ? `有一份未验证的草稿，可从第 ${hint} 级提示继续。`
      : "你已保存草稿，还没有完整的工坊运行记录。", evidence: null, dueAt: null };
  }
  return { status: "new", reason: hint
    ? `已查看第 ${hint} 级提示，可以动手写第一版。`
    : "这道题还没有工坊草稿或运行记录。", evidence: null, dueAt: null };
}

const priority: Record<StudioStatus, number> = {
  failed: 0, review: 1, due: 2, stale: 3, draft: 4, new: 5, passed: 6,
};
const actions: Record<StudioStatus, string> = {
  failed: "定位失败项", review: "开始复习", due: "闭卷重练", stale: "重跑当前版",
  draft: "继续写草稿", new: "开始练习", passed: "回看验证记录",
};

export async function studioPlan(state: LearningState, now = new Date()): Promise<StudioPlan> {
  const entries = await Promise.all(studioIds.map(async (id) => [id, await itemFor(id, state, now)] as const));
  const items = Object.fromEntries(entries) as Record<StudioId, StudioItem>;
  // 相同优先级默认沿课程顺序。到期题选等待最久的。全部通过时选下次最早复习的。
  const [id] = [...studioIds].sort((a, b) => {
    const first = items[a];
    const second = items[b];
    const rank = priority[first.status] - priority[second.status];
    if (rank || !first.dueAt || !second.dueAt || (first.status !== "due" && first.status !== "passed")) return rank;
    return Date.parse(first.dueAt) - Date.parse(second.dueAt);
  });
  return { id, reason: items[id].reason, action: actions[items[id].status], items };
}

type StudioCoaching = {
  question: string;
  principle: string;
  hints: [string, string, string, string];
  debug: string;
  review: string;
};

export const studioCoaching: Record<StudioId, StudioCoaching> = {
  scores: {
    question: "输入两项成绩 59、60，先在纸上写出五项统计。哪些结果能帮你发现边界判断写反了？",
    principle: "空数组没有第一个元素，先判断长度再读下标。两个 int 相除会丢掉小数部分，等结果赋给 double 时已经晚了。",
    hints: [
      "数组为空时要输出几行？哪些运算只有至少一个成绩才有意义？",
      "若所有成绩都比你设的初始最小值大，最小值还会更新吗？",
      "用 59、60 跟踪总分、最值和及格人数。哪一步要决定是否把等于 60 算进去？",
      "只剩平均分不对时，分别看除法两侧的类型与结果类型。若单元素也错，先核对初值。",
    ],
    debug: "请帮我排查成绩统计。我会贴最小失败输入、预期、实际输出及相关方法。请先问我第一个分歧发生在哪个统计量，再让我手跟一轮变量。暂不提供完整实现。",
    review: "请用一个空数组和一个恰好达到及格线的成绩考我。我先预测结果，再解释最值初始化、整数除法和边界判断。根据我的回答追问一处薄弱点。",
  },
  calculator: {
    question: "如果第二个操作数是字母，程序在读取、计算、输出三步中的哪一步就能确定结果？",
    principle: "double 除以零会得到无穷大或 NaN。要给出约定的错误提示，先检查除数，再做除法。",
    hints: [
      "一笔运算有哪三个输入？分别在什么时候知道它们是否合法？",
      "遇到不是数字的记号时，Scanner 的探测和真正读取各会做什么？",
      "把合法计算、未知运算符和除数为零画成三条路径。哪条路径不应再输出计算结果？",
      "只拿失败案例重走三个输入，核对首个错误分支和末行文字。再比较整数除法与 double 除法。",
    ],
    debug: "我在做一次性计算器，将贴一组失败输入和两份输出。请让我按第一个数、运算符、第二个数跟踪输入，再检查运算分支，找出第一个不符，追问原因，不代写计算器。",
    review: "请分别用非法第二操作数、零除数和小数运算考我。让我先判断会走的分支和输出，再解释其中一例为什么不能按整数算。",
  },
  menu: {
    question: "依次输入 9、abc、1、0，各要显示几次菜单和反馈？每一轮消耗了哪个记号？",
    principle: "hasNextInt() 只检查下一个输入。遇到字母时如果没有读走它，下一轮还会遇到同一个字母，循环就无法前进。",
    hints: [
      "把一次会话画成若干轮，分别标记打印菜单、读取、反馈和下一步。",
      "9 和 abc 分别是非法选项与非法记号，它们会在同一条读取语句上遇到问题吗？",
      "如果某条分支只是打印错误便回到开头，输入位置有没有前进？先追踪剩余记号。",
      "用 9、abc、1、0 逐行对比，找第一次多印、少印或停止的位置。再用只有 0 的会话检查退出。",
    ],
    debug: "我会贴循环菜单卡住或多打印时的输入和输出。请帮我画每轮剩余记号与下一轮入口，先问出第一个停滞的位置，不直接给循环代码。",
    review: "请给我一个含错误记号和正常选项的新会话。我先预测菜单、反馈和退出的先后，再解释怎样保证坏输入被消费且不丢掉下一个有效选项。",
  },
  refactor: {
    question: "用同一组成绩，及格线从 60 提到 70，哪些输出应变化？哪些应逐字保持原样？",
    principle: "把及格线作为参数传给负责判断的方法，规则变化就不用逐处改常数。先对照两版输出，再解释每个方法为何独立。",
    hints: [
      "改任何方法之前，要留下哪一组输入和哪几行输出用于比较？",
      "列出读取、统计和打印三类职责，及格线真正参与其中哪一步？",
      "先移出一个方法就复跑一次。参数、返回值和打印位置中，哪一项最容易改变原行为？",
      "若 60 的用例通过而 70 失败，检查每个读取及格线的位置。若均失败，先比较两版首次不同的输出行。",
    ],
    debug: "请引导我比较重构前后的两个版本。我会贴同一输入、首次不同的输出行和刚移动的方法。先问我改变的是数据、规则还是格式，不要直接重写方法。",
    review: "请审阅我如何拆分统计和打印职责，追问及格线改变时要动几处、空数组由谁处理，再让我用一组新数据证明新旧两版行为相同。",
  },
};
