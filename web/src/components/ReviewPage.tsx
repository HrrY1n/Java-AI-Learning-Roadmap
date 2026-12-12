import { ArrowRight, BookOpen, ChevronRight } from "lucide-react";
import { catalog } from "../catalog";
import type { LearningState } from "../lib/learning-store";
import { topicById } from "../lib/topic-review";
import { dateLabel, labLink, lessonLink } from "./PageParts";
import { StudioRecords, studioLinks } from "./StudioDeck";
import { TopicReview } from "./TopicPractice";
import "./review.css";

type Target = { title: string; href: string };
const targets = new Map<string, Target>([...studioLinks, ...topicById]);
for (const item of catalog.exercises) targets.set(item.id, { title: item.title, href: labLink(item.id) });
for (const item of [...catalog.predictions, ...catalog.modifications]) {
  targets.set(item.id, { title: item.title, href: `#/practice/${item.id}` });
}
for (const item of catalog.predictions) {
  if (item.modifiedAnswer) targets.set(`${item.id}-modified`, {
    title: `${item.title} · 条件变式`, href: `#/practice/${item.id}-modified`,
  });
}
for (const item of catalog.lessons) targets.set(item.id, { title: item.title, href: lessonLink(item.id) });

export function reviewTarget(id: string): Target {
  return targets.get(id) ?? { title: id, href: "#/review" };
}

type Activity = Target & { id: string; time?: string; labels: string[]; needsReview: boolean };

function personalActivity(state: LearningState): Activity[] {
  const rows = new Map<string, Activity>();
  function add(id: string, label: string, time?: string, needsReview = false) {
    let row = rows.get(id);
    if (!row) {
      row = { ...reviewTarget(id), id, labels: [], needsReview: false };
      rows.set(id, row);
    }
    row.labels.push(label);
    row.needsReview ||= needsReview;
    if (time && (!row.time || Date.parse(time) > Date.parse(row.time))) row.time = time;
  }

  for (const [id, item] of Object.entries(state.lessons)) {
    if (item.read || item.position > 0) add(id, item.read ? "已阅读" : `读到 ${Math.round(item.position * 100)}%`, item.updatedAt);
  }
  if (state.lastLessonId && !rows.has(state.lastLessonId)) {
    add(state.lastLessonId, "上次打开", state.lessons[state.lastLessonId]?.updatedAt);
  }
  for (const [id, item] of Object.entries(state.drafts)) add(id, "有草稿", item.updatedAt);
  for (const [id, item] of Object.entries(state.predictions)) add(id, item.correct ? "上次答对" : "上次答错", item.updatedAt, !item.correct);
  for (const [id, level] of Object.entries(state.hints)) if (level > 0) add(id, `提示 L${level}`);
  for (const [id, date] of Object.entries(state.referenceViews)) add(id, "已看参考", date);
  for (const [id, item] of Object.entries(state.reflections)) {
    if (item.needsReview) add(id, "标记复习", item.updatedAt, true);
    else if (item.error.trim() || item.understanding.trim() || item.nextStep.trim()) add(id, "有复盘", item.updatedAt);
  }
  const runs = new Map<string, { count: number; latest: LearningState["evidence"][number] }>();
  for (const entry of state.evidence) {
    const prior = runs.get(entry.exerciseId);
    const latest = prior && Date.parse(prior.latest.createdAt) >= Date.parse(entry.createdAt) ? prior.latest : entry;
    runs.set(entry.exerciseId, { count: (prior?.count ?? 0) + 1, latest });
  }
  for (const [id, { count, latest }] of runs) {
    add(id, `${count} 次实测`, latest.createdAt);
    if (!latest.allPassed && !studioLinks.has(id)) add(id, "最近实测有失败", latest.createdAt, true);
  }
  return [...rows.values()].sort((a, b) => (b.time ? Date.parse(b.time) : 0) - (a.time ? Date.parse(a.time) : 0));
}

function ActivityRow({ row, state }: { row: Activity; state: LearningState }) {
  const { id, title, labels, time } = row;
  const topicReading = topicById.has(id) && !state.predictions[id] && !state.referenceViews[id] && !state.reflections[id];
  const href = topicReading ? row.href.replace(/\/check$/, "") : row.href;
  const body = <>
    <span className="rv-row-main"><strong>{title}</strong><small>{labels.join(" · ")}</small></span>
    {time && <time dateTime={time}>{dateLabel(time)}</time>}
  </>;
  return href === "#/review"
    ? <div className="rv-row">{body}</div>
    : <a className="rv-row" href={href}>{body}<ChevronRight size={16} aria-hidden="true" /></a>;
}

function ActivityList({ title, rows, state }: { title: string; rows: Activity[]; state: LearningState }) {
  if (!rows.length) return null;
  return <section className="rv-block">
    <h2>{title}</h2>
    {rows.slice(0, 6).map((row) => <ActivityRow key={row.id} row={row} state={state} />)}
    {rows.length > 6 && <details className="rv-more"><summary>查看其余 {rows.length - 6} 项记录</summary>
      {rows.slice(6).map((row) => <ActivityRow key={row.id} row={row} state={state} />)}
    </details>}
  </section>;
}

export function ReviewPage({ state }: { state: LearningState }) {
  const rows = personalActivity(state);
  const pending = new Set(rows.filter(({ id, needsReview }) => needsReview && !topicById.has(id) && !studioLinks.has(id)));
  const reflections = Object.entries(state.reflections)
    .filter(([, note]) => note.error.trim() || note.understanding.trim() || note.nextStep.trim())
    .sort(([, a], [, b]) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const topicActivity = rows.some(({ id }) => topicById.has(id) &&
    (state.predictions[id] || state.referenceViews[id] || state.reflections[id]?.needsReview));
  const metrics = [
    [Object.values(state.lessons).filter((item) => item.read).length, "节已读"],
    [Object.keys(state.drafts).length, "份草稿"],
    [state.evidence.length, "次实测"],
    [Object.keys(state.predictions).length, "题已答"],
  ] as const;
  const activeMetrics = metrics.filter(([count]) => count > 0);

  return <div className="rv-page">
    <header className="rv-heading">
      <h1>学习记录</h1>
      {activeMetrics.length > 0 && <p>{activeMetrics.map(([count, label]) => <span key={label}><b>{count}</b> {label}</span>)}</p>}
    </header>
    {!rows.length ? (
      <section className="rv-empty">
        <BookOpen size={25} aria-hidden="true" />
        <div><h2>还没有学习记录</h2><p>读过的课程、练习草稿和复盘会出现在这里。</p>
          <a className="button primary small" href={lessonLink(catalog.lessons[0].id)}>开始第一课 <ArrowRight size={15} /></a>
        </div>
      </section>
    ) : <>
      <StudioRecords state={state} />
      {topicActivity && <TopicReview state={state} />}
      <ActivityList title="练习待复习" rows={[...pending]} state={state} />
      <ActivityList title="最近学习" rows={rows.filter((row) => !pending.has(row))} state={state} />
      {reflections.length > 0 && <section className="rv-block">
        <h2>我的复盘</h2>
        {reflections.map(([id, note]) => {
          const { title, href } = reviewTarget(id);
          return <details key={id} className="rv-note">
            <summary><span>{title}</span><time dateTime={note.updatedAt}>{dateLabel(note.updatedAt)}</time></summary>
            {note.error.trim() && <p><b>遇到的问题</b>{note.error}</p>}
            {note.understanding.trim() && <p><b>我的理解</b>{note.understanding}</p>}
            {note.nextStep.trim() && <p><b>下一步</b>{note.nextStep}</p>}
            {href !== "#/review" && <a className="text-link" href={href}>返回题目 <ArrowRight size={14} /></a>}
          </details>;
        })}
      </section>}
    </>}
    <footer className="rv-footer"><span>个人记录保存在这个浏览器。</span><a className="text-link" href="#/document/progress-source">查看公开阶段基线 <ArrowRight size={14} /></a></footer>
  </div>;
}
