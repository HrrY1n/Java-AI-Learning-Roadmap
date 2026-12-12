import { ArrowRight, ArrowUpRight, BookOpen, Check, ChevronRight, Code2, History, Lightbulb, SquareTerminal } from "lucide-react";
import { catalog } from "../catalog";
import type { LearningState } from "../lib/learning-store";
import { lessonLink } from "./PageParts";
import { reviewTarget } from "./ReviewPage";
import { StudioArt } from "./StudioArt";
import { brief, studioLinks, useStudioPlan } from "./StudioDeck";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

// 首页只保留一个主入口。打开过的课可继续阅读，已读后保留原入口并就近列出后续课程。
export function Workbench({ state }: { state: LearningState }) {
  const lessons = catalog.lessons;
  const recent = lessons.find((item) => item.id === state.lastLessonId);
  const lesson = recent ?? lessons[0];
  const stage = catalog.stages.find(({ id }) => id === lesson.stageId)!;
  const index = lessons.indexOf(lesson);
  const inStage = lessons.filter((item) => item.stageId === stage.id);
  const number = inStage.indexOf(lesson) + 1;
  const location = state.lessons[lesson.id];
  const predicted = lesson.predictionIds.map((id) => catalog.predictions.find(p => p.id === id))
    .find((p) => p && !state.predictions[p.id]?.correct);
  const modified = catalog.modifications.find(m => m.lessonIds.includes(lesson.id));
  const next = lessons.slice(index + 1, index + 4);
  const nearby = next.length > 0 ? next : lessons.slice(Math.max(0, index - 3), index);
  const plan = useStudioPlan(state);
  const id = plan?.id ?? "scores";
  const suggestion = plan?.items[id];
  const followUp = Object.entries(state.reflections)
    .filter(([key, note]) => note.needsReview && key !== `studio.${id}` && key !== predicted?.id)
    .sort(([, a], [, b]) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .map(([key]) => reviewTarget(key))
    .find(target => target.href !== "#/review");
  const lab = catalog.exercises.find(exercise => lesson.exerciseIds.includes(exercise.id));
  // 早期 Java 练习只在第一阶段或确有待处理的工坊记录时推荐。
  const useStudio = stage.id === "01" || (suggestion && !["new", "passed"].includes(suggestion.status));
  const practice = useStudio
    ? { href: studioLinks.get(`studio.${id}`)!.href, title: brief[id].title, type: "训练工坊",
        detail: suggestion && suggestion.status !== "new" ? suggestion.reason : brief[id].skill }
    : lab ? { title: lab.title, type: "编程实验室", href: `#/lab/${lab.id}`, detail: "Java 草稿" }
    : { title: "运行本课示例", type: "源码与运行", href: `${lessonLink(lesson.id)}/code`, detail: stage.title };
  const quick = predicted
    ? { title: predicted.title, type: "预测输出", href: `#/practice/${predicted.id}` }
    : modified ? { title: modified.title, type: "修改条件", href: `#/practice/${modified.id}` }
    : null;
  return (
    <div className="desk">
      <section className={`desk-lead st-grid-paper${lesson.title.length > 8 ? " desk-long" : ""}`} aria-labelledby="desk-lesson">
        <div className="desk-lead-text">
          <div className="desk-place">
            <BookOpen size={17} />
            {stage.title} <span>/</span> 第 {pad(number)} 课
          </div>
          <h1 id="desk-lesson">{lesson.title}</h1>
          <p>{lesson.id === "day01" ? "用变量记录姓名和年龄，打印个人信息卡。" : lesson.summary}</p>
          <div className="desk-action">
            <a href={lessonLink(lesson.id)} className="button accent">
              {recent ? "继续学习" : "开始学习"} <ArrowRight size={18} />
            </a>
            {location?.read ? <span><Check size={15} /> 已读</span> :
              location?.position ? <span>上次读到 {Math.round(location.position * 100)}%</span> : null}
          </div>
        </div>
        <StudioArt id={id} />
      </section>

      <div className="desk-columns">
        <section>
          <header>
            <h2>{next.length ? "接下来的课" : "回顾课程"}</h2>
            <a href={`#/roadmap/${stage.id}`}>全部课程 <ArrowUpRight size={15} /></a>
          </header>
          {nearby.map((item) => (
            <a className="desk-row" key={item.id} href={lessonLink(item.id)}>
              <span className="desk-ordinal">{pad(lessons.filter(l => l.stageId === item.stageId).indexOf(item) + 1)}</span>
              <span className="desk-info">
                <strong>{item.title}</strong>
                {item.stageId !== stage.id && <small>阶段 {item.stageId}</small>}
              </span>
              {state.lessons[item.id]?.read ? <Check aria-label="已阅读" size={16} /> : <ChevronRight size={16} />}
            </a>
          ))}
        </section>
        <section>
          <header><h2>动手练习</h2></header>
          {quick && (
            <a className="desk-row" href={quick.href}>
              <span className="desk-icon"><Code2 size={19} /></span>
              <span className="desk-info"><small>{quick.type}</small><strong>{quick.title}</strong></span>
              <ChevronRight size={16} />
            </a>
          )}
          <a className="desk-row desk-exercise" href={practice.href}>
            <span className="desk-icon"><SquareTerminal size={19} /></span>
            <span className="desk-info"><small>{practice.type} · {practice.detail}</small><strong>{practice.title}</strong></span>
            <ChevronRight size={16} />
          </a>
          {followUp && followUp.href !== practice.href && followUp.href !== quick?.href
            ? <a className="desk-row" href={followUp.href}>
                <span className="desk-icon"><History size={19} /></span>
                <span className="desk-info"><small>标记复习</small><strong>{followUp.title}</strong></span>
                <ChevronRight size={16} />
              </a>
            : <a className="desk-row" href={`#/document/ai-learning/${stage.id}`}>
                <span className="desk-icon"><Lightbulb size={19} /></span>
                <span className="desk-info"><small>判断题</small><strong>AI 的建议可靠吗？</strong></span>
                <ChevronRight size={16} />
              </a>}
        </section>
      </div>
    </div>
  );
}
