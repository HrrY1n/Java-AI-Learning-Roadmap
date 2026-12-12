import { useEffect, useState } from "react";
import { ArrowRight, CircleCheck, AlertCircle, Clock3, PencilLine } from "lucide-react";
import type { LearningState } from "../lib/learning-store";
import { studioPlan, type StudioId, type StudioPlan } from "../lib/studio-guide";
import data from "../studio.json";
import "./studio.css";

export const studioTasks = data.map((task) => ({ ...task, id: task.id as StudioId }));
export type StudioTask = (typeof studioTasks)[number];
export const brief = {
  scores: {
    title: "成绩统计", skill: "数组与遍历", lesson: "day05",
    task: "为全班统计总分、平均分、最高分、最低分和及格人数。没人交卷时，程序应该输出什么？",
    input: "第一个数是成绩个数，其后是每个人的分数。60 分及格。模板已将输入读成数组。",
  },
  calculator: {
    title: "简单计算器", skill: "条件分支", lesson: "day03",
    task: "读取两个数和中间的运算符，输出运算结果。想想除数为零、输入字母或未知运算符时该怎么办。",
    input: "依次读取第一个数、运算符、第二个数，每项一行。结果使用 double。",
  },
  menu: {
    title: "循环菜单", skill: "循环与退出", lesson: "day04",
    task: "让菜单反复接受选择。输错一次，下一次仍能继续操作。只有读到 0 时才结束会话。",
    input: "每轮先打印菜单，再读一项，单独输出一行反馈。不要把输入项重复打印到屏幕上。",
  },
  refactor: {
    title: "方法重构", skill: "职责拆分", lesson: "deep06",
    task: "保留原成绩单的输出，把统计规则拆成职责清晰的方法。再调整及格线，检查哪些结果会变化。",
    input: "依次输入及格线、成绩个数和各科分数。模板已提供数组和及格线，先保留重构前的输出。",
  },
} satisfies Record<StudioId, Record<string, string>>;

export const studioLinks = new Map(studioTasks.map(({ id }) => [
  `studio.${id}`,
  { title: `工坊 · ${brief[id].title}`, href: `#/studio/${id}` },
]));
const labels = {
  new: "待尝试", draft: "有草稿", stale: "待重测", passed: "用例通过",
  failed: "待修正", due: "到期复习", review: "待复习",
};
export function StudioStatus({ item }: { item: StudioPlan["items"][StudioId] }) {
  const { status } = item;
  const Icon = status === "passed" ? CircleCheck : status === "failed" ? AlertCircle
    : status === "due" || status === "review" ? Clock3 : PencilLine;
  return <span className={`st-status is-${status}`}><Icon size={14} />{labels[status]}</span>;
}

// 指纹异步生成。切题、快速编辑或跨日时，旧计算结果不能覆盖新草稿状态。
export function useStudioPlan(state: LearningState) {
  const [snapshot, setSnapshot] = useState<{ state: LearningState; plan: StudioPlan }>();
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    const refresh = () => setMinute(Math.floor(Date.now() / 60_000));
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  useEffect(() => {
    let active = true;
    studioPlan(state).then((plan) => {
      if (active) setSnapshot({ state, plan });
    }).catch(() => { if (active) setSnapshot(undefined); });
    return () => { active = false; };
  }, [state, minute]);
  return snapshot && snapshot.state.drafts === state.drafts && snapshot.state.evidence === state.evidence
    ? snapshot.plan : undefined;
}

export function StudioRecords({ state }: { state: LearningState }) {
  const plan = useStudioPlan(state);
  if (!plan) return null;
  const scheduled = studioTasks.filter(({ id }) => {
    const { status } = plan.items[id];
    return status !== "new" && status !== "draft";
  }).sort((a, b) => Number(b.id === plan.id) - Number(a.id === plan.id));
  if (!scheduled.length) return null;
  return (
    <section className="rv-block" aria-label="工坊复习安排">
      <h2>工坊复习安排</h2>
      {scheduled.map(({ id }) => {
        const item = plan.items[id];
        return <a className="rv-row rv-studio-row" href={`#/studio/${id}`} key={id}>
          <span className="rv-row-main"><strong>{brief[id].title}</strong>
            <small>{item.status === "passed" && item.dueAt
              ? `下次复习　${new Date(item.dueAt).toLocaleString("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`
              : item.reason}</small>
          </span>
          <StudioStatus item={item} /><ArrowRight size={15} aria-hidden="true" />
        </a>;
      })}
    </section>
  );
}
