import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Binary, BookOpen, CheckCircle2, ChevronDown, ChevronRight,
  Circle, Cpu, FileCode2, GitBranch, HardDrive, List, Network, Terminal,
} from "lucide-react";
import { catalog } from "../catalog";
import { useContentBodies, type TopicLessonBody } from "../content-bodies";
import type { GitCommandStep, Topic, TopicLesson, TopicModule } from "../content-types";
import type { LearningState } from "../lib/learning-store";
import { extractH2Sections } from "../slug-heading";
import { BodyLoadNotice } from "./LazyDocumentBody";
import { Markdown } from "./Markdown";
import { MechanismLab } from "./MechanismLab";
import { TopicPractice, TopicReview, type PracticeProps } from "./TopicPractice";
import { TopicVisualizer } from "./TopicVisualizer";
import "./topic-reader.css";

interface TopicViewProps extends PracticeProps {
  topicId?: string;
  lessonId?: string;
  onToggleRead: (lessonId: string) => void;
}

const topicIcons = { Binary, GitBranch, Cpu, HardDrive, Network };
const topicScope: Record<string, string> = {
  "topic-algo": "从估算循环开销，到用树、图与动态规划解决问题。",
  "topic-git": "记录改动、合并分支，找回误删的提交。",
  "topic-csapp": "跟踪一段程序怎样被编译、加载进内存并运行。",
  "topic-ostep": "观察操作系统怎样分配 CPU、管理内存和保存文件。",
  "topic-network": "沿着一次网页请求，追踪数据从浏览器到服务器的过程。",
};
const visualizers: Record<string, string> = {
  "algo-complexity-eval": "complexity-ladder",
  "algo-time-complexity": "complexity-ladder",
  "algo-array": "array-addressing",
  "algo-linkedlist": "linkedlist-pointer",
  "algo-queue": "circular-queue",
  "git-intro-basics": "git-three-trees",
  "git-record-changes": "git-three-trees",
  "git-branch-create-merge": "git-merge-tree",
};

const mechanismLessons = new Set([
  "algo-binary-search", "algo-binary-boundary", "csapp-memory-hierarchy",
  "ostep-cpu-scheduling", "net-reliable-tcp",
]);

function publishedLessons(topic: Topic) {
  return topic.modules.flatMap(module => module.lessons.filter(lesson => lesson.status === "published"));
}

function scrollToElement(id: string, block: ScrollLogicalPosition = "start") {
  document.getElementById(id)?.scrollIntoView({
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    block,
  });
}

export function TopicView({ topicId, lessonId, state, onToggleRead, ...practice }: TopicViewProps) {
  const topic = catalog.topics.find(item => item.id === topicId);
  if (topic && lessonId) {
    for (const module of topic.modules) {
      const lesson = module.lessons.find(item => item.id === lessonId && item.status === "published");
      if (lesson) return <TopicLessonReader key={lesson.id + (practice.openCheck ? "/check" : "")}
        {...practice} topic={topic} module={module} lesson={lesson} state={state} onToggleRead={onToggleRead} />;
    }
  }
  const target = topicId === "book" ? lessonId : topic?.id;
  return <TopicHub key={target ?? "topics"} target={target} state={state} />;
}

function TopicHub({ target, state }: { target?: string; state: LearningState }) {
  const [filter, setFilter] = useState<"all" | "courses" | "materials">("all");
  useEffect(() => {
    if (!target) return;
    const element = document.getElementById(target);
    if (!element) return;
    // 等到路由置顶与 details 展开后再定位，直接打开教材链接同样有效。
    const locate = window.setTimeout(() => {
      scrollToElement(target, "center");
      if (target.startsWith("book-")) element.classList.add("highlight-target-book");
    }, 80);
    const clear = window.setTimeout(() => element.classList.remove("highlight-target-book"), 3600);
    return () => {
      clearTimeout(locate);
      clearTimeout(clear);
      element.classList.remove("highlight-target-book");
    };
  }, [target]);

  const topics = catalog.topics;
  const total = topics.reduce((count, topic) => count + publishedLessons(topic).length, 0);
  const hasMaterials = topics.some(topic => !publishedLessons(topic).length);
  const shown = topics.filter(topic => filter === "all" || (filter === "courses") === Boolean(publishedLessons(topic).length));
  return <div className="topic-hub tr-hub">
    <header className="tr-heading">
      <h1>专题课程</h1>
      <p>{topics.length} 个专题 <span>·</span> {total} 节课</p>
    </header>
    {hasMaterials && total > 0 && <div className="tr-filters" role="group" aria-label="专题筛选">
      {(["all", "courses", "materials"] as const).map(value => <button key={value} type="button"
        aria-pressed={filter === value} onClick={() => setFilter(value)}>
        {{ all: "全部", courses: "有课程", materials: "仅教材" }[value]}
      </button>)}
    </div>}
    <div className="tr-course-list">
      {shown.map(topic => <TopicRow key={topic.id} topic={topic} state={state} expanded={target === topic.id} />)}
    </div>
    <TopicReview state={state} />
    <BookShelf target={target} />
  </div>;
}

function TopicRow({ topic, state, expanded }: { topic: Topic; state: LearningState; expanded: boolean }) {
  const Icon = topicIcons[topic.icon as keyof typeof topicIcons] ?? BookOpen;
  const lessons = publishedLessons(topic);
  const read = lessons.filter(lesson => state.lessons[lesson.id]?.read).length;
  const next = lessons.find(lesson => !state.lessons[lesson.id]?.read) ?? lessons[0];
  const startLabel = read === 0 ? "开始学习" : read === lessons.length ? "重读" : "继续学习";
  const availableModules = topic.modules.filter(module => module.lessons.some(lesson => lesson.status === "published"));
  const book = catalog.booksIndex.find(item => item.topicId === topic.id);
  return <article className="topic-card tr-course" aria-labelledby={topic.id}>
    <div className="tr-course-heading">
      <span className="tr-course-icon"><Icon size={23} aria-hidden="true" /></span>
      <div className="tr-course-name">
        <h2 id={topic.id}>{topic.title}</h2>
        <p>{topicScope[topic.id] ?? topic.subtitle}</p>
      </div>
      {next && <a className="tr-start" href={`#/topic/${topic.id}/${next.id}`}
        aria-label={`${startLabel} · ${topic.title}`}>
        {startLabel} <ArrowRight size={16} />
      </a>}
    </div>
    <div className="tr-course-access">
      <div className="topic-progress-text tr-count">
        <span>{lessons.length} 节课</span>
        <span>{availableModules.length} 个模块</span>
        {topic.status === "building" && <span>建设中</span>}
        {read > 0 && <span>已读 {read} 节</span>}
      </div>
      {topic.modules.length > 0 && <details className="tr-directory" open={expanded}>
        <summary><List size={15} /> 课程目录 <ChevronDown size={14} /></summary>
        <div className="tr-catalog">
          {topic.modules.map(module => <section className="tr-module" key={module.id}>
            <h3>{module.title}
              {module.status !== "published" && <small>{module.status === "building" ? "更新中" : "规划中"}</small>}
            </h3>
            <ul>{module.lessons.map(lesson => <li key={lesson.id}>
              {lesson.status === "published"
                ? <a href={`#/topic/${topic.id}/${lesson.id}`}>
                    {lesson.title}
                    {(mechanismLessons.has(lesson.id) || visualizers[lesson.id]) && <small>实验</small>}
                    {state.lessons[lesson.id]?.read && <CheckCircle2 size={14} aria-label="已阅读" />}
                  </a>
                : <span>{lesson.title}（待上线）</span>}
            </li>)}</ul>
          </section>)}
        </div>
      </details>}
      {!lessons.length && book && <a className="tr-text-link" href={`#/topics/book/${book.id}`}>查看教材 <ArrowRight size={14} /></a>}
    </div>
  </article>;
}

function BookShelf({ target }: { target?: string }) {
  const books = catalog.booksIndex;
  return <details className="tr-shelf" open={books.some(book => book.id === target)}>
    <summary><BookOpen size={19} /> 参考教材 <small>{books.length} 本</small><ChevronDown size={16} /></summary>
    <div className="tr-books">
      {books.map(book => {
        const topic = catalog.topics.find(item => item.id === book.topicId);
        return <details key={book.id} id={book.id} className="tr-book" open={target === book.id}>
          <summary><span>{book.title}</span><ChevronDown size={14} /></summary>
          <div className="tr-book-detail">
            <p>{book.author} · {book.version} · {book.totalPages} 页</p>
            {topic ? <a className="tr-text-link" href={`#/topic/${topic.id}`}>{topic.title} <ArrowRight size={14} /></a>
              : book.status === "integrated-core" && <a className="tr-text-link" href="#/roadmap">Java 主线 <ArrowRight size={14} /></a>}
            <ul>{book.keyChapters.map(chapter => <li key={chapter.chapter}>
              <span>{chapter.chapter} {chapter.title}</span><small>PDF {chapter.pdfPages} 页</small>
            </li>)}</ul>
          </div>
        </details>;
      })}
    </div>
  </details>;
}

function ReaderOutline({ sections }: { sections: ReturnType<typeof extractH2Sections> }) {
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const wide = matchMedia("(min-width: 1100px)");
    const sync = () => { if (details.current) details.current.open = wide.matches; };
    sync();
    wide.addEventListener("change", sync);
    return () => wide.removeEventListener("change", sync);
  }, []);
  return <aside className="tr-outline" aria-label="本节目录">
    <details ref={details}>
      <summary><List size={15} /> 本节目录 <ChevronDown size={14} /></summary>
      <div className="margin-toc">
        {sections.map((section, index) => <button key={section.id} type="button" onClick={() => {
          if (details.current && !matchMedia("(min-width: 1100px)").matches) details.current.open = false;
          const destination = document.getElementById(section.id);
          if (!destination) return;
          destination.tabIndex = -1;
          destination.focus({ preventScroll: true });
          scrollToElement(section.id);
        }}>
          <span>{String(index + 1).padStart(2, "0")}</span>
          {section.text.replace(/^\d+[.、．]\s*/, "")}
        </button>)}
      </div>
    </details>
  </aside>;
}

function TopicLessonReader({ topic, module, lesson, state, onToggleRead, ...practice }: PracticeProps & {
  topic: Topic; module: TopicModule; lesson: TopicLesson; onToggleRead: (lessonId: string) => void;
}) {
  const { bodies, status } = useContentBodies();
  const body = bodies?.topics[lesson.id];
  const sections = useMemo(() => extractH2Sections(body?.markdown ?? ""), [body?.markdown]);
  const lessons = publishedLessons(topic);
  const position = lessons.findIndex(item => item.id === lesson.id);
  const previous = lessons[position - 1];
  const next = lessons[position + 1];
  const read = Boolean(state.lessons[lesson.id]?.read);
  const markdown = useRef<HTMLDivElement>(null);
  const visualizer = visualizers[lesson.id];
  const hasLab = Boolean(visualizer || mechanismLessons.has(lesson.id) || body?.gitSteps?.length);
  const book = lesson.bookReference;
  const topicBook = catalog.booksIndex.find(item => item.topicId === topic.id);
  const jump = (id: string) => {
    document.getElementById(id)?.focus({ preventScroll: true });
    scrollToElement(id);
  };
  return <div className="topic-reader-container tr-reader">
    <header className="tr-reader-head">
      <nav className="reader-breadcrumbs" aria-label="课程位置">
        <a href="#/topics">专题课程</a><ChevronRight size={13} />
        <a href={`#/topic/${topic.id}`}>{topic.title}</a><ChevronRight size={13} /><span>{module.title}</span>
      </nav>
      <h1 className="topic-lesson-title">{lesson.title}</h1>
      <p className="tr-lead">{lesson.summary}</p>
      <div className="tr-reader-actions">
        <button type="button" className={`mark-read-btn${read ? " is-read" : ""}`} aria-pressed={read}
          onClick={() => onToggleRead(lesson.id)} title={read ? "取消已阅读标记" : "记录本节的阅读进度"}>
          {read ? <CheckCircle2 size={16} /> : <Circle size={16} />} {read ? "已阅读" : "标记为已阅读"}
        </button>
        {hasLab && <button type="button" className="tr-jump" onClick={() => jump("topic-experiment")}>
          动手实验 <ArrowRight size={14} /></button>}
        {body?.check && <button type="button" className="topic-check-link tr-jump" onClick={() => jump("topic-check")}>
          本课自测 <ArrowRight size={14} /></button>}
      </div>
    </header>
    <div className="tr-reader-layout">
      {sections.length > 0 && <ReaderOutline sections={sections} />}
      <article className="lesson-article topic-reader-main">
        <div className="lesson-markdown-body" ref={markdown}>
          {body ? <Markdown text={body.markdown} sourcePath={lesson.sourcePath} />
            : <BodyLoadNotice failed={status === "error" || status === "ready"} />}
        </div>
        {hasLab && <div id="topic-experiment" tabIndex={-1} className="tr-experiments">
          {visualizer && <TopicVisualizer type={visualizer} />}
          <MechanismLab lessonId={lesson.id} />
          {body?.gitSteps?.length ? <GitStepsViewer steps={body.gitSteps} /> : null}
        </div>}
        {body?.code && <LessonSource lesson={lesson} body={body} showInText={code => {
          const block = Array.from(markdown.current?.querySelectorAll("pre") ?? [])
            .find(item => item.textContent.trim() === code.trim());
          if (!block) return;
          block.focus({ preventScroll: true });
          block.scrollIntoView({ block: "start" });
        }} />}
        <details className="tr-supplement tr-reference">
          <summary><BookOpen size={16} /> 课程资料 <ChevronDown size={15} /></summary>
          {book && <p className="lesson-book-reference">
            {topicBook ? <a href={`#/topics/book/${topicBook.id}`}>{book.bookTitle}</a> : <strong>{book.bookTitle}</strong>}
            <span>{book.chapter} · PDF {book.pdfPageStart}{book.pdfPageStart !== book.pdfPageEnd && `–${book.pdfPageEnd}`} 页
              {book.printPage && `（印刷页 ${book.printPage}）`}</span>
          </p>}
          <p className="tr-course-meta">
            <span>{{ concept: "概念课", code: "代码课", "command-lab": "命令实验课", "interactive-lab": "交互实验课" }[lesson.kind]}</span>
            {lesson.priority && <span>{{ now: "现在可学", next: "适合后续阶段", advanced: "进阶选读" }[lesson.priority]}</span>}
            {Boolean(lesson.stageLinks?.length) && <a href="#/roadmap">相关主线阶段 {lesson.stageLinks?.join("、")} <ArrowRight size={13} /></a>}
          </p>
        </details>
        {body?.check && <TopicPractice {...practice} state={state} lesson={lesson} check={body.check} />}
        <nav className="reader-pagination" aria-label="前后课程">
          {previous && <a className="pagination-btn prev-btn" href={`#/topic/${topic.id}/${previous.id}`}>
            <ArrowLeft size={16} /><span className="pag-text"><span className="pag-label">上一节</span>{previous.title}</span></a>}
          {next && <a className="pagination-btn next-btn" href={`#/topic/${topic.id}/${next.id}`}>
            <span className="pag-text"><span className="pag-label">下一节</span>{next.title}</span><ArrowRight size={16} /></a>}
        </nav>
      </article>
    </div>
  </div>;
}

function LessonSource({ lesson, body, showInText }: {
  lesson: TopicLesson; body: TopicLessonBody; showInText: (code: string) => void;
}) {
  const dir = lesson.codePath?.split("/com/")[0];
  const files = [
    { path: lesson.codePath ?? "", className: lesson.className ?? "App", packageName: lesson.packageName, code: body.code },
    ...(body.dependencies ?? []),
  ];
  const sources = files.map(file => file.path.slice((dir?.length ?? 0) + 1)).join(" ");
  return <details className="tr-supplement tr-sources">
    <summary><FileCode2 size={16} /> Java 源码与运行 <small>{files.length} 个文件</small><ChevronDown size={15} /></summary>
    {files.map(file => body.markdown.includes("```java\n" + file.code.trim() + "\n```")
      ? <button key={file.path} type="button" className="tr-source-jump" onClick={() => showInText(file.code)}>
          查看正文中的 {file.className}.java <ArrowRight size={14} />
        </button>
      : <section className="lesson-code-block-card" key={file.path}>
      <h3>{file.packageName}.{file.className}</h3>
      <pre className="code-pre" tabIndex={0}><code>{file.code}</code></pre>
    </section>)}
    {dir && lesson.codePath && <div className="lesson-compile-hint">
      <p>从仓库根目录逐行运行。{files.length > 1 && "同包文件需要一起编译。"}</p>
      <code>{`cd ${dir}\njavac -encoding UTF-8 -d out ${sources}\njava -cp out ${lesson.packageName}.${lesson.className}`}</code>
    </div>}
  </details>;
}

function extractGitSubcommand(command: string): string {
  const tokens = command.trim().split(/\s+/);
  let i = 1;
  while (i < tokens.length) {
    if (tokens[i] === "-c") i += 2;
    else if (tokens[i].startsWith("-")) i += 1;
    else return tokens[i];
  }
  return tokens[1] || "git";
}

function GitStepsViewer({ steps }: { steps: GitCommandStep[] }) {
  const [index, setIndex] = useState(0);
  const selected = Math.min(index, steps.length - 1);
  const step = steps[selected];
  if (!step) return null;
  return <section className="git-steps-viewer" aria-label="Git 命令演示">
    <header className="git-steps-header">
      <h2 className="git-steps-title"><Terminal size={16} /> 命令演示 · 第 {selected + 1} / {steps.length} 步</h2>
      <div className="git-step-tabs">{steps.map((item, i) =>
        <button key={i} type="button" className={`git-tab-btn${i === selected ? " active" : ""}`}
          aria-pressed={i === selected} onClick={() => setIndex(i)}>{i + 1}. {extractGitSubcommand(item.command)}</button>
      )}</div>
    </header>
    <p className="git-notice-box">这里演示仓库状态的变化。请在本机新建的临时目录中，按课文步骤执行命令。</p>
    <div className="git-step-body">
      <div className="git-command-box"><code>$ {step.command}</code></div>
      <p className="git-explanation">{step.explanation}</p>
      <div className="git-state-contrast">
        <div className="git-state-pane before"><span className="state-tag">执行前</span><pre>{step.repoStateBefore}</pre></div>
        <div className="git-state-arrow"><ArrowRight size={18} /></div>
        <div className="git-state-pane after"><span className="state-tag">执行后</span><pre>{step.repoStateAfter}</pre></div>
      </div>
    </div>
  </section>;
}
