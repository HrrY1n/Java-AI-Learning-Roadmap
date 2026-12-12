import { useRef, useState, type ReactNode } from "react";
import {
  ArrowDownToLine, ArrowRight, ArrowUpRight, BookOpen, Braces, Calculator, ChevronDown, ChevronRight,
  FileCode2, FileUp, GitFork, Laptop, Lightbulb, ListRestart, MessageSquareText, SquareTerminal, X,
} from "lucide-react";
import type { Evidence, LearningState } from "../lib/learning-store";
import { studioCoaching } from "../lib/studio-guide";
import { CodeEditor } from "./CodeEditor";
import { Dialog } from "./Dialog";
import { StudioArt } from "./StudioArt";
import { StudioCases, CopyText } from "./StudioCases";
import { brief, studioTasks, StudioStatus, useStudioPlan, type StudioTask } from "./StudioDeck";
import { StudioTransfer, type StudioTransferMode } from "./StudioTransfer";

type PageProps = {
  task: StudioTask;
  dark: boolean;
  state: LearningState;
  change: (recipe: (state: LearningState) => LearningState) => void;
  notify: (message: string) => void;
  download: (name: string, text: string, type: string) => void;
  reflection: ReactNode;
};
const icons = { scores: Braces, calculator: Calculator, menu: ListRestart, refactor: GitFork };
const stages = ["理解题意", "关联知识", "拆分思路", "调试线索"];

function Coach({ task, level, unlock, index, evidence }: {
  task: StudioTask; level: number; unlock: () => void; index: number; evidence?: Evidence | null;
}) {
  const [mode, setMode] = useState<"debug" | "review" | null>(null);
  const guide = studioCoaching[task.id];
  const failed = evidence?.cases.find(test => !test.passed);
  const sample = failed ?? task.cases[index];
  // 只使用公开题干和固定样例。错误输出、草稿和学习笔记均不写入待复制的文本。
  const prompt = [
    `我在练习 Java「${brief[task.id].title}」。${brief[task.id].task}`,
    `${failed ? "未通过的用例" : "当前用例"}「${sample.label}」的输入如下。\n${sample.input.trimEnd()}`,
    mode === "review"
      ? `${guide.review} 请按 P0 功能、P1 边界、P2 可读性、P3 设计、P4 风格审查，每次只追问最关键的一处，等我回答。`
      : `${guide.debug} 请先让我读错误信息，提出一个假设，再设计一组能验证它的输入。`,
  ].join("\n\n");
  return (
    <section className="st-panel st-coach">
      <header className="st-row"><h2><Lightbulb size={20} /> 思路提示</h2><span className="st-count">已看 {level} / 4</span></header>
      <p className="st-question">{guide.question}</p>
      {guide.hints.slice(0, level).map((hint, i) => (
        <div key={i} className="st-hint"><strong>L{i+1}　{stages[i]}</strong><p>{hint}</p></div>
      ))}
      {level < 4 && <button className="st-link" onClick={unlock}>
        查看 L{level + 1} · {stages[level]} <ArrowRight size={16} />
      </button>}
      <details className="st-principle">
        <summary>原理与相关课程 <ChevronDown size={15} /></summary>
        <p>{guide.principle}</p>
        <a className="st-link" href={`#/lesson/${brief[task.id].lesson}`}>
          <BookOpen size={16} /> {brief[task.id].skill} <ArrowUpRight size={15} />
        </a>
      </details>
      <div className="st-coach-foot">
        <button className="st-link" onClick={() => setMode("debug")}><MessageSquareText size={17} /> 准备 AI 提问 <ChevronRight size={16} /></button>
      </div>
      {mode && <Dialog title="准备 AI 提问" onClose={() => setMode(null)}>
        <div className="st-transfer">
          <div className="st-switch">
            <button aria-pressed={mode === "debug"} onClick={() => setMode("debug")}>调试引导</button>
            <button aria-pressed={mode === "review"} onClick={() => setMode("review")}>代码审查</button>
          </div>
          <p>根据本题和{failed ? "首个失败" : "所选"}用例整理。只在本机生成，不含个人源码、运行日志或复盘。复制后可自行向 AI 提问。</p>
          <pre className="st-prompt">{prompt}</pre>
          <CopyText value={prompt} label="复制提问" />
        </div>
      </Dialog>}
    </section>
  );
}

export function StudioPage({ task, state, dark, change, notify, download, reflection }: PageProps) {
  const { id } = task;
  const key = `studio.${id}`;
  const draft = state.drafts[key];
  const text = draft?.code ?? task.starterCode;
  const level = state.hints[key] ?? 0;
  const [transfer, setTransfer] = useState<StudioTransferMode | null>(null);
  const [editor, setEditor] = useState(false);
  const [predictOnly, setPredictOnly] = useState(false);
  const [index, select] = useState<number>();
  const caseBlock = useRef<HTMLDivElement>(null);
  const plan = useStudioPlan(state);
  const item = plan?.items[id];
  const evidence = item?.status !== "stale" ? item?.evidence : null;
  const firstFailure = evidence?.cases.findIndex(c => !c.passed) ?? -1;
  const activeCase = index ?? Math.max(firstFailure, 0);
  const downloadDraft = () => download(`${task.className}.java`, text, "text/x-java-source;charset=utf-8");
  const showEditor = () => {
    setEditor(!editor);
    if (!editor) requestAnimationFrame(() => document.querySelector(".st-editor")?.scrollIntoView({ block: "nearest" }));
  };
  return (
    <div className="st-page">
      <nav className="st-nav" aria-label="工坊练习">
        {studioTasks.map((other, i) => {
          const Icon = icons[other.id];
          return (
            <a key={other.id} href={`#/studio/${other.id}`} aria-current={other.id === id ? "page" : undefined}>
              <Icon size={18} /><span>0{i+1}</span>{brief[other.id].title}
            </a>
          );
        })}
      </nav>
      <section className="st-hero st-grid-paper" aria-labelledby="studio-title">
        <div className="st-copy-block">
          <div className="st-kicker"><SquareTerminal size={17} /> STAGE 01 <span>{brief[id].skill}</span></div>
          <h1 id="studio-title">{brief[id].title}<span className="heading-period">。</span></h1>
          <p>{brief[id].task}</p>
          <div className="st-actions">
            <button className="button accent" onClick={() => setTransfer("run")}><Laptop size={18} /> VS Code 实测</button>
            <button className="button secondary" aria-expanded={editor} onClick={showEditor}>
              <FileCode2 size={17} />{editor ? "收起草稿" : "网页草稿"}
            </button>
          </div>
        </div>
        <StudioArt id={id} />
      </section>
      <div className="st-runbar">
        {item && <StudioStatus item={item} />}
        <div>
          <p>{item?.status === "new" && !level ? "先预测一组输出，再动手实现。" : item?.reason}</p>
          {evidence && <small>{new Date(evidence.createdAt).toLocaleString("zh-CN")} 实测
            {item?.dueAt && ` · ${new Date(item.dueAt).toLocaleString("zh-CN", { month:"short", day:"numeric", hour:"2-digit", minute:"2-digit" })} 复习`}</small>}
        </div>
        <button className="st-link" onClick={() => setTransfer("import")}><FileUp size={17} /> 导入报告</button>
      </div>
      {editor && <section className="st-panel st-editor" aria-label="工坊网页草稿">
        <header className="st-row">
          <h2>{task.className}.java</h2>
          <button className="icon-button" aria-label="关闭网页草稿" onClick={() => setEditor(false)}><X size={18} /></button>
        </header>
        <CodeEditor dark={dark} value={text} onChange={(code) => {
          if (code.includes("\0") || new TextEncoder().encode(code).length > 128 * 1024) {
            notify("源码含无效字符或超过 128 KiB，未保存这次编辑。");
            return;
          }
          change((current) => ({...current, drafts: { ...current.drafts, [key]: {code, updatedAt: new Date().toISOString()} }}));
        }} />
        <div className="st-actions">
          <button className="button primary small" onClick={downloadDraft}><ArrowDownToLine size={16} /> 下载 Java</button>
          <CopyText value={text} label="复制源码" />
          <small>草稿与原实验室分开保存。请在本机运行。</small>
        </div>
      </section>}
      <div className="st-work" ref={caseBlock}>
        <div>
          {evidence && <button className="st-link st-retry" onClick={() => setPredictOnly(!predictOnly)}>
            <ListRestart size={16} /> {predictOnly ? "返回实测对照" : "隐藏输出，重新预测"}
          </button>}
          <StudioCases task={task} evidence={predictOnly ? null : evidence} index={activeCase} select={select} />
        </div>
        <div className="st-side">
          <Coach task={task} level={level} index={activeCase} evidence={evidence}
            unlock={() => change((current) => ({ ...current, hints: {...current.hints, [key]: level + 1} }))} />
          {plan && plan.id !== id && <a className="st-panel st-next" href={`#/studio/${plan.id}`}>
            <div className="st-row"><h2>{plan.action} · {brief[plan.id].title}</h2><ArrowUpRight size={17} /></div>
            <p>{plan.reason}</p>
          </a>}
        </div>
      </div>
      {reflection}
      {transfer && <StudioTransfer mode={transfer} state={state} task={task} onClose={() => setTransfer(null)}
        downloadDraft={downloadDraft} onImport={(merged, unchanged) => {
          if (!unchanged) change(() => merged);
          setTransfer(null);
          setPredictOnly(false);
          select(undefined);
          notify(unchanged ? "这份报告已导入。" : "已关联报告与对应的 Java 源码。");
          requestAnimationFrame(() => caseBlock.current?.scrollIntoView({ block: "start" }));
        }} />}
    </div>
  );
}
