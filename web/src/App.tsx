import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Binary,
  BookOpen,
  Braces,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleAlert,
  Clipboard,
  Code2,
  FileCode2,
  FileJson,
  FolderOpen,
  GitBranch,
  HelpCircle,
  Home,
  Laptop,
  Lightbulb,
  ListTree,
  Menu,
  Moon,
  PanelLeftClose,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  X,
} from "lucide-react";
import { catalog } from "./catalog";
import type { Stage } from "./content-types";

// 快捷键提示按平台显示：macOS 用 ⌘K，Windows/Linux 用 Ctrl K（处理逻辑两者都支持）
const isApplePlatform =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/.test(navigator.userAgent || navigator.platform || "");
import type { Exercise, Lesson, Prediction } from "./content-types";
import {
  createInitialState,
  exportBackup,
  importEvidence,
  loadState,
  mergeBackup,
  saveState,
  readBackupFile,
  type LearningState,
} from "./lib/learning-store";
import {
  checkPrediction,
  courseTutor,
  sha256,
  type HintLevel,
} from "./lib/services";
import { Markdown, Code } from "./components/Markdown";
import { LearningCheck, LessonCoach } from "./components/LearningCheck";
import { LessonRunInstructions } from "./components/LessonRunInstructions";
import { LazyDocumentBody } from "./components/LazyDocumentBody";
import { Dialog, handleTabKeys } from "./components/Dialog";
import { CodeEditor } from "./components/CodeEditor";
import { SearchDialog } from "./components/SearchDialog";
import { OnJavaCard } from "./components/OnJavaCard";
import { TopicReview } from "./components/TopicPractice";
import { topicById } from "./lib/topic-review";
import { TopicView } from "./components/TopicView";
import { BrandLogo } from "./components/BrandLogo";
import { SidebarNavigation } from "./components/SidebarNavigation";
import { extractH2Sections } from "./slug-heading";

type Change = (recipe: (current: LearningState) => LearningState) => void;
type PageProps = {
  state: LearningState;
  change: Change;
  notify: (message: string) => void;
};
type Route = { page: string; id: string; subId?: string; openCheck?: boolean };
// 全站按哈希路由；页面只呈现合法快照中的证据，不据此判定学习者已经掌握。
// timestamp / *Link / dateLabel / Eyebrow / Badge / SectionTitle 是无副作用的展示辅助。
const timestamp = () => new Date().toISOString();
const lessonLink = (id = "day01") => `#/lesson/${id}`;
const labLink = (id = "scores") => `#/lab/${id}`;
const dateLabel = (date: string) =>
  new Date(date).toLocaleString("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

// 触发浏览器下载并在点击结束后延迟释放 Blob URL，避免过早撤销导致下载被取消。
function download(name: string, text: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// 解析 #/page/id/subId；任一段 URI 编码损坏时进入 missing，避免整页崩溃。
function getRoute(): Route {
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  const page = parts[0] || "home";
  const id = parts[1] || "";
  const subId = parts[2] || "";
  try {
    return {
      page: page || "home",
      id: decodeURIComponent(id),
      subId: decodeURIComponent(subId),
      openCheck: page === "topic" && parts[3] === "check",
    };
  } catch {
    return { page: "missing", id: "", subId: "" };
  }
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <div className="eyebrow">{children}</div>;
}
function Badge({
  children,
  tone = "",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
function SectionTitle({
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

// 根组件：载入 IndexedDB 快照后，变更经 change 统一打时间戳，
// 180ms 防抖保存并用 sequence 忽略过期回写；加载失败时保留页面内容供导出。
export default function App() {
  const [route, setRoute] = useState(getRoute);
  const [state, setState] = useState(createInitialState);
  const [ready, setReady] = useState(false);
  const [canSave, setCanSave] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [saveStatus, setSaveStatus] = useState("正在读取");
  const [systemDark, setSystemDark] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const [mobileNav, setMobileNav] = useState(false);
  const [dataDialog, setDataDialog] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [tutor, setTutor] = useState<Lesson | Exercise | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const main = useRef<HTMLElement>(null);
  const sequence = useRef(0);
  const loadedSnapshot = useRef<LearningState | null>(null);
  const dark =
    state.theme === "dark" || (state.theme === "system" && systemDark);
  const change: Change = (recipe) => {
    setSaveStatus(canSave ? "正在保存" : "尚未保存");
    setState((current) => ({ ...recipe(current), updatedAt: timestamp() }));
  };

  const toggleTopicLessonRead = (lessonId: string) => {
    change((current) => {
      const isRead = !!current.lessons[lessonId]?.read;
      return {
        ...current,
        lessons: {
          ...current.lessons,
          [lessonId]: {
            read: !isRead,
            position: !isRead ? 1.0 : 0,
            updatedAt: timestamp(),
          },
        },
      };
    });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
  useEffect(() => {
    let active = true;
    loadState()
      .then((loaded) => {
        if (active) {
          loadedSnapshot.current = loaded;
          setState(loaded);
          setSaveStatus("已保存到此浏览器");
          setCanSave(true);
          setReady(true);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setStorageError(String(error));
          setReady(true);
          setSaveStatus("尚未保存");
        }
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const handle = () => {
      setTutor(null);
      setReference(null);
      setRoute(getRoute());
    };
    window.addEventListener("hashchange", handle);
    return () => window.removeEventListener("hashchange", handle);
  }, []);
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const handle = () => setSystemDark(query.matches);
    query.addEventListener("change", handle);
    return () => query.removeEventListener("change", handle);
  }, []);
  useEffect(() => {
    // 首帧主题交给 index.html 的引导脚本（读 localStorage 与 prefers-color-scheme），
    // 等 IndexedDB 学习记录加载完成后 React 再接管——否则会先写默认值造成深色闪变。
    if (!ready) return;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem("jrl-theme", state.theme);
    } catch {
      /* 主题缓存只是首屏优化，权威值仍以 IndexedDB 中的学习记录为准。 */
    }
  }, [dark, state.theme, ready]);
  useEffect(() => {
    // 读取并展示同一份快照无需写入，否则只读标签也会抢占 revision。
    if (!ready || !canSave || state === loadedSnapshot.current) return;
    loadedSnapshot.current = null;
    const current = ++sequence.current;
    setSaveStatus("正在保存");
    const timer = setTimeout(() => {
      saveState(state)
        .then(() => {
          if (sequence.current === current) setSaveStatus("已保存到此浏览器");
        })
        .catch((error: unknown) => {
          setStorageError(String(error));
          setSaveStatus("保存失败");
          setCanSave(false);
        });
    }, 180);
    return () => clearTimeout(timer);
  }, [state, ready, canSave]);
  useEffect(() => {
    const handle = (event: BeforeUnloadEvent) => {
      if (saveStatus === "正在保存" || (!canSave && ready)) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handle);
    return () => window.removeEventListener("beforeunload", handle);
  }, [saveStatus, ready, canSave]);
  useEffect(() => {
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
    setMobileNav(false);
    const name =
      {
        home: "学习工作台",
        roadmap: "主线课程",
        lesson:
          catalog.lessons.find((item) => item.id === route.id)?.title ??
          "课程阅读",
        topics: "专题学习体系",
        topic: (() => {
          if (route.id && route.subId) {
            const topic = catalog.topics.find((t) => t.id === route.id);
            const lesson = topic?.modules
              .flatMap((m) => m.lessons)
              .find((l) => l.id === route.subId);
            if (lesson) return lesson.title;
          }
          return "专题学习体系";
        })(),
        lab: "编程实验室",
        practice: "预测与修改",
        review: "学习记录",
        document: "仓库资料",
      }[route.page] ?? "页面未找到";
    document.title = `${name} · JavaRoadmap Lab`;
  }, [route.page, route.id, route.subId]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  const props: PageProps = { state, change, notify: setToast };
  const currentStage: Stage =
    catalog.stages.find((stage) => stage.status === "学习中") ??
    catalog.stages[0];
  const currentExercise = catalog.exercises.find((item) => item.id === route.id);
  let content: ReactNode;
  if (!ready)
    content = (
      <div className="loading-state" role="status">
        <div className="brand-mark loading-brand-mark">
          <BrandLogo variant="icon" height={52} />
        </div>
        <p>正在打开你的学习空间…</p>
      </div>
    );
  else if (route.page === "home") content = <HomePage {...props} />;
  else if (route.page === "roadmap") content = <RoadmapPage />;
  else if (route.page === "topics" || route.page === "topic")
    content = (
      <TopicView
        topicId={route.id}
        lessonId={route.subId}
        state={state}
        onToggleRead={toggleTopicLessonRead}
        openCheck={route.openCheck}
        change={change}
        reflection={(id) => <ReflectionForm {...props} id={id} />}
      />
    );
  else if (
    route.page === "lesson" &&
    catalog.lessons.some((item) => item.id === route.id)
  )
    content = (
      <LessonPage
        key={route.id}
        {...props}
        lesson={catalog.lessons.find((item) => item.id === route.id)!}
        onTutor={setTutor}
        onReference={setReference}
      />
    );
  else if (route.page === "lab" && currentExercise)
    content = (
      <LabPage
        key={route.id}
        {...props}
        exercise={currentExercise}
        dark={dark}
        saveStatus={saveStatus}
        onTutor={setTutor}
        onReference={setReference}
      />
    );
  else if (route.page === "practice")
    content = (
      <PracticePage
        key={route.id}
        {...props}
        routeId={route.id}
        onSelect={(id) => {
          location.hash = `#/practice/${id}`;
          setRoute({ page: "practice", id });
        }}
        onReference={setReference}
      />
    );
  else if (route.page === "review")
    content = <ReviewPage {...props} onData={() => setDataDialog(true)} />;
  else if (
    route.page === "document" &&
    catalog.documents.some((item) => item.id === route.id)
  ) {
    const doc = catalog.documents.find((item) => item.id === route.id)!;
    content = (
      <article className="document-page">
        <Eyebrow>{doc.id === "ai-learning" ? "动手实践 · 六个阶段" : "仓库原文 · 学习底稿"}</Eyebrow>
        <h1>{doc.title}</h1>
        <p className="source-path">{doc.sourcePath}</p>
        <div className="notice">
          <BookOpen size={18} />
          <span>{doc.id === "ai-learning"
            ? "先找反例，再读解释。下方可以切换阶段，做完后试着独立写出一个测试。"
            : "仓库原文只读视图。浏览器记录与仓库学习状态分开保存。"}</span>
        </div>
        {doc.id === "ai-learning" && (
          <LearningCheck key={route.subId} initialStage={route.subId} />
        )}
        <LazyDocumentBody
          documentId={doc.id}
          sourcePath={doc.sourcePath}
          onReference={setReference}
        />
      </article>
    );
  } else
    content = (
      <div className="empty-state">
        <h1>这页暂不存在</h1>
        <p>请从当前课程继续。</p>
        <a
          className="button primary"
          href={lessonLink(state.lastLessonId ?? "day01")}
        >
          返回课程 <ArrowRight size={18} />
        </a>
      </div>
    );
  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          main.current?.focus();
        }}
      >
        跳到主要内容
      </a>
      <aside className="sidebar">
        <a href="#/home" className="brand" aria-label="JavaRoadmap Lab 首页">
          <BrandLogo variant="nav" height={48} className="brand-lockup" />
          <BrandLogo variant="icon" height={44} className="brand-lockup-icon" />
        </a>
        <SidebarNavigation
          route={route}
          state={state}
          currentStage={currentStage}
        />
        <footer className="rail-footer sidebar-foot">
          <span className="local-status">
            <span className={`status-dot ${storageError ? "warning" : ""}`} />
            本地优先 · 私人学习空间
          </span>
          <div className="rail-bottom">
            <span title="侧边栏展示的课程阶段，以公开基线 public-progress.md 为准">
              阶段 {currentStage.id} / {catalog.stages.length}
            </span>
            <button
              className="icon-button"
              aria-label={dark ? "切换到浅色主题" : "切换到深色主题"}
              onClick={() =>
                change((current) => ({
                  ...current,
                  theme: dark ? "light" : "dark",
                }))
              }
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </footer>
      </aside>
      <div className="app-area" onKeyDown={handleTabKeys}>
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu"
              aria-label="打开导航菜单"
              onClick={() => setMobileNav(true)}
            >
              <Menu size={21} />
            </button>
            <span className="breadcrumb">
              个人学习空间 <ChevronRight size={14} />
              <strong>
                {route.page === "roadmap"
                  ? "主线课程"
                  : route.page === "review"
                    ? "学习记录"
                    : route.page === "lab"
                      ? "编程实验室"
                      : route.page === "topics" || route.page === "topic"
                        ? "专题学习体系"
                        : `Stage ${currentStage.id} · ${currentStage.title}`}
              </strong>
            </span>
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="button subtle small search-trigger-btn"
              aria-label="全局快速检索"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={15} />
              <span>搜索课程/资料</span>
              <kbd className="topbar-kbd">{isApplePlatform ? "⌘K" : "Ctrl K"}</kbd>
            </button>
            <span className="save-status" role="status">
              <span className={`status-dot ${storageError ? "warning" : ""}`} />
              {saveStatus}
            </span>
            <button
              className="icon-button mobile-theme"
              aria-label={dark ? "切换到浅色主题" : "切换到深色主题"}
              onClick={() =>
                change((current) => ({
                  ...current,
                  theme: dark ? "light" : "dark",
                }))
              }
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              className="button subtle small"
              aria-label="数据与备份"
              onClick={() => setDataDialog(true)}
            >
              <FileJson size={16} />
              <span>数据与备份</span>
            </button>
          </div>
        </header>
        {storageError && (
          <div className="storage-warning" role="alert">
            <CircleAlert size={20} />
            <span>
              {storageError}{" "}
              当前更改仅保留在页面内。请先导出备份，再恢复或重新读取。
            </span>
            <button className="text-link" onClick={() => setDataDialog(true)}>
              保护与恢复数据
            </button>
          </div>
        )}
        <main
          ref={main}
          id="main-content"
          tabIndex={-1}
          className={`main-content page-${route.page}`}
        >
          {content}
        </main>
        <footer className="page-footer">
          <span>
            JavaRoadmap Lab <i>/</i> Learn · Build · Understand
          </span>
          <a href="#/document/stage01-guide">
            学习证据来自你的实践 <ArrowUpRight size={13} />
          </a>
        </footer>
      </div>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
      <nav className="mobile-bottom-nav" aria-label="移动快捷导航">
        {[
          { page: "home", href: "#/home", label: "工作台", icon: Home },
          { page: "roadmap", href: "#/roadmap", label: "路线", icon: ListTree },
          {
            page: "lesson",
            href: lessonLink(state.lastLessonId ?? "day01"),
            label: "课程",
            icon: BookOpen,
          },
          { page: "topics", href: "#/topics", label: "专题", icon: Binary },
          { page: "lab", href: labLink(), label: "实验室", icon: Code2 },
          { page: "review", href: "#/review", label: "记录", icon: FolderOpen },
        ].map(({ page, href, label, icon: Icon }) => {
          const isActive =
            route.page === page ||
            (page === "lesson" && route.page === "lesson") ||
            (page === "topics" &&
              (route.page === "topic" || route.page === "topics")) ||
            (page === "lab" &&
              (route.page === "lab" || route.page === "practice"));
          return (
          <a
            key={page}
            className={isActive ? "active" : ""}
            href={href}
            aria-current={isActive ? "page" : undefined}
          >
            <Icon size={19} />
            <span>{label}</span>
          </a>
          );
        })}
      </nav>
      {mobileNav && (
        <Dialog
          title="学习导航"
          onClose={() => setMobileNav(false)}
          drawer
          drawerSide="left"
          footer={
            <div className="drawer-foot-actions">
              <button
                className="icon-button"
                aria-label={dark ? "切换到浅色主题" : "切换到深色主题"}
                onClick={() =>
                  change((current) => ({
                    ...current,
                    theme: dark ? "light" : "dark",
                  }))
                }
              >
                {dark ? <Sun size={18} /> : <Moon size={18} />}
                <span>主题</span>
              </button>
              <button
                className="icon-button"
                onClick={() => {
                  setMobileNav(false);
                  setDataDialog(true);
                }}
              >
                <FileJson size={18} />
                <span>备份</span>
              </button>
            </div>
          }
        >
          <SidebarNavigation
            route={route}
            state={state}
            currentStage={currentStage}
            close={() => setMobileNav(false)}
            compact
          />
        </Dialog>
      )}
      {dataDialog && (
        <DataDialog
          state={state}
          onClose={() => setDataDialog(false)}
          onImport={(incoming) => {
            setState(incoming);
            setStorageError("");
            setCanSave(true);
            setToast("学习记录已恢复，正在写入本地数据库。");
          }}
          notify={setToast}
        />
      )}
      {tutor && ("hints" in tutor ? (
        <TutorDialog {...props} exercise={tutor} onClose={() => setTutor(null)} />
      ) : (
        <LessonCoach lesson={tutor} onClose={() => setTutor(null)} />
      ))}
      {reference && (
        <ReferenceDialog
          path={reference}
          change={change}
          onClose={() => setReference(null)}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          <span>{toast}</span>
          <button
            className="icon-button"
            aria-label="关闭消息"
            onClick={() => setToast("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </>
  );
}

// 工作台汇总当前任务、继续学习与备份入口；点击只导航或记录阅读，不生成掌握结论。
function HomePage({ state }: PageProps) {
  const lesson =
    catalog.lessons.find((item) => item.id === state.lastLessonId) ??
    catalog.lessons[0];
  // 阶段与课程类型一律来自课程数据本身，不硬编码阶段号或用 ID 前缀猜类型
  const lessonStage = catalog.stages.find((stage) => stage.id === lesson.stageId);
  const readCount = Object.values(state.lessons).filter(
    (item) => item.read,
  ).length;
  const reflectionList = Object.entries(state.reflections).filter(
    ([, item]) => item.needsReview,
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <Eyebrow>
            个人学习空间 <span>Java 主线 · 已发布 {catalog.lessons.length} 课</span>
          </Eyebrow>
          <h1>
            把基础，写成自己的能力<span className="heading-period">。</span>
          </h1>
          <p>
            从理解到独立实现。{" "}
            <a className="text-link" href={`#/document/ai-learning/${lesson.stageId}`}>
              AI 时代学什么？做一道判断题 <ArrowUpRight size={15} />
            </a>
          </p>
        </div>
        <a className="text-link heading-link" href="#/document/execution-plan">
          查看学习执行计划 <ArrowUpRight size={16} />
        </a>
      </div>
      <section className="continue-card" aria-labelledby="continue-title">
        <div className="continue-copy">
          <div className="card-kicker">
            <span className="status-dot" />
            {`Stage ${lesson.stageId} · ${lessonStage?.title ?? "Java 主线"}`}
            <span>{state.lastLessonId ? "最近在学" : "从起点开始"}</span>
          </div>
          <h2 id="continue-title">
            {state.lastLessonId ? "接着上次的思路。" : "先让第一行代码运行。"}
          </h2>
          <p>
            {lesson.title}
            <span className="dot-separator">/</span>
            {lesson.summary}
          </p>
          <div className="continue-cta">
            <a className="button accent" href={lessonLink(lesson.id)}>
              继续学习 <ArrowRight size={18} />
            </a>
            {(() => {
              if (!state.lastLessonId || !state.lessons[lesson.id]?.read) return null;
              const currentIndex = catalog.lessons.findIndex((item) => item.id === lesson.id);
              const nextLesson = currentIndex >= 0 && currentIndex < catalog.lessons.length - 1
                ? catalog.lessons[currentIndex + 1]
                : null;
              return nextLesson ? (
                <a className="button subtle" href={lessonLink(nextLesson.id)}>
                  下一节：{nextLesson.title} <ArrowRight size={16} />
                </a>
              ) : null;
            })()}
          </div>
          <div className="continue-meta">
            <BookOpen size={15} />
            {state.lastLessonId
              ? `${lesson.kind === "foundation" ? "基础课" : "深化课"} · ${state.lessons[lesson.id]?.read ? "已阅读，可再次观察" : `阅读位置 ${Math.round((state.lessons[lesson.id]?.position ?? 0) * 100)}%`}`
              : "从 day01 输出与变量开始"}
            <span>阅读 ≠ 掌握</span>
          </div>
        </div>
        <div className="continue-visual" aria-hidden="true">
          <div className="code-window-label">
            <span />
            <span />
            <span />
            <b>MyLearning.java</b>
          </div>
          <div className="code-illustration">
            <span className="line-no">01</span>
            <span>
              <em>package</em> com.javaroadmap.lab;
            </span>
            <span className="line-no">02</span>
            <span>
              <em>public class</em> MyLearning {"{"}
            </span>
            <span className="line-no">03</span>
            <span>
              &nbsp; <em>public static void</em> main(String[] args) {"{"}
            </span>
            <span className="line-no">04</span>
            <span>
              &nbsp; &nbsp; <i>// 在这里，写下你自己的思路。</i>
            </span>
            <span className="line-no">05</span>
            <span>&nbsp; {"}"}</span>
            <span className="line-no">06</span>
            <span>{"}"}</span>
          </div>
          <div className="visual-caption">
            <Braces size={30} />
            <span>
              不是读懂答案
              <br />
              <strong>是能够自己写出来。</strong>
            </span>
          </div>
        </div>
      </section>
      <div className="learning-loop" aria-label="学习流程">
        <span>
          <b>01</b>理解概念
        </span>
        <ArrowRight size={15} />
        <span>
          <b>02</b>预测与观察
        </span>
        <ArrowRight size={15} />
        <span>
          <b>03</b>独立实现
        </span>
        <ArrowRight size={15} />
        <span>
          <b>04</b>验证与复盘
        </span>
      </div>
      <div className="dashboard-grid">
        <section>
          <SectionTitle
            index="01"
            title="当前该做什么"
            action={
              <a href="#/document/execution-plan" className="text-link">
                执行计划 <ArrowUpRight size={14} />
              </a>
            }
          />
          <div className="task-list">
            {catalog.currentTasks.map((task, index) => (
              <div className="task-item" key={task}>
                <span className="task-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <Markdown text={task} sourcePath="public-plan.md" />
                </div>
                <a
                  className="icon-button"
                  aria-label={`打开当前任务 ${index + 1}`}
                  href={
                    catalog.workspace.currentTaskRoutes[index] ?? "#/review"
                  }
                >
                  <ArrowUpRight size={16} />
                </a>
              </div>
            ))}
          </div>
        </section>
        <aside className="dashboard-aside">
          <SectionTitle index="02" title="把疑问留给下一次理解" />
          <div className="review-note">
            <span className="note-mark">↗</span>
            <h3>值得再看一遍</h3>
            <p>来自仓库“需要复习”与自己的复盘。</p>
            {catalog.workspace.reviewPicks.map((pick) => (
              <a
                key={pick.id}
                href={
                  catalog.exercises.some((item) => item.id === pick.id)
                    ? labLink(pick.id)
                    : lessonLink(pick.id)
                }
              >
                <span>{pick.label}</span>
                <ChevronRight size={16} />
              </a>
            ))}
            {reflectionList.slice(0, 2).map(([id]) => (
              <a
                key={id}
                href={
                  catalog.exercises.some((item) => item.id === id)
                    ? labLink(id)
                    : topicById.get(id)?.href ?? "#/review"
                }
              >
                <span>
                  {catalog.exercises.find((item) => item.id === id)?.title ??
                    topicById.get(id)?.title ??
                    catalog.predictions.find((item) => item.id === id)?.title ?? id}{" "}
                  · 我的复盘
                </span>
                <ChevronRight size={16} />
              </a>
            ))}
          </div>
          <div className="evidence-note">
            <ShieldCheck size={20} />
            <div>
              <strong>
                {readCount
                  ? `已读 ${readCount} 节，理解由实践验证。`
                  : "从真实的起点开始。"}
              </strong>
              <p>阅读、尝试和实测分别记录，不自动上调阶段状态。</p>
              <a href="#/review" className="text-link">
                查看我的学习证据 <ArrowRight size={14} />
              </a>
            </div>
          </div>
        </aside>
      </div>
      <section className="entry-strip">
        <a href="#/practice">
          <span className="entry-icon">
            <Play size={21} />
          </span>
          <div>
            <Eyebrow>预测与观察</Eyebrow>
            <h3>先预测，再运行。</h3>
            <p>{catalog.predictions.length} 道预测题 · {catalog.modifications.length} 个条件修改</p>
          </div>
          <ArrowUpRight size={22} />
        </a>
        <a href={labLink()}>
          <span className="entry-icon">
            <Code2 size={23} />
          </span>
          <div>
            <Eyebrow>亲手实现</Eyebrow>
            <h3>给理解一个出口。</h3>
            <p>{catalog.exercises.length} 道独立练习 · 逐级课程提示</p>
          </div>
          <ArrowUpRight size={22} />
        </a>
      </section>
      <section className="workbench-topics-section">
        <SectionTitle
          index="03"
          title="专题学习并行通道"
          action={
            <a href="#/topics" className="text-link">
              查看全部专题与教材索引 <ArrowUpRight size={14} />
            </a>
          }
        />
        <div className="workbench-topics-grid">
          <a href="#/topic/topic-algo/algo-complexity-eval" className="wb-topic-card">
            <div className="wb-topic-icon algo-theme">
              <Binary size={22} />
            </div>
            <div className="wb-topic-info">
              <div className="wb-topic-tag">
                <span>
                  《Hello 算法》·{" "}
                  {
                    catalog.topics
                      .find((t) => t.id === "topic-algo")
                      ?.modules.flatMap((m) => m.lessons).filter((l) => l.status === "published")
                      .length
                  }{" "}
                  门已发布
                </span>
              </div>
              <h3>数据结构与算法专题</h3>
              <p>从复杂度分析到哈希表、树堆图与算法策略，Java 源码实现与交互图解</p>
            </div>
            <ArrowRight size={18} className="wb-topic-arrow" />
          </a>

          <a href="#/topic/topic-git/git-intro-basics" className="wb-topic-card">
            <div className="wb-topic-icon git-theme">
              <GitBranch size={22} />
            </div>
            <div className="wb-topic-info">
              <div className="wb-topic-tag">
                <span>
                  《Pro Git》·{" "}
                  {
                    catalog.topics
                      .find((t) => t.id === "topic-git")
                      ?.modules.flatMap((m) => m.lessons).filter((l) => l.status === "published")
                      .length
                  }{" "}
                  门已发布
                </span>
              </div>
              <h3>Git 工程实践专题</h3>
              <p>三大工作区、分支合并、冲突解决与历史考古，配套临时沙箱实验</p>
            </div>
            <ArrowRight size={18} className="wb-topic-arrow" />
          </a>
        </div>
      </section>
    </>
  );
}

// 按 catalog 的 14 Stage 分组展示课程；状态来自权威进度快照，不在此处推断完成度。
function RoadmapPage() {
  const [selected, setSelected] = useState("01");
  const stage = catalog.stages.find((item) => item.id === selected)!;
  const stageLessons = catalog.lessons.filter(
    (lesson) => lesson.stageId === selected,
  );
  const groups = [
    { title: "语言与思维", note: "地基", range: ["01", "02", "03", "04"] },
    {
      title: "后端与工程",
      note: "工程与交付",
      range: ["05", "06", "07", "08", "09"],
    },
    {
      title: "Python 与 AI 应用",
      note: "智能应用",
      range: ["10", "11", "12", "13", "14"],
    },
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <Eyebrow>
            知识地图 <span>14 个阶段 · 一条主线</span>
          </Eyebrow>
          <h1>看见全貌，走好当前一步。</h1>
          <p>Java 是主线，AI 是延伸。知识地图不等于今天的任务清单。</p>
        </div>
        <a href="#/document/roadmap-source" className="text-link heading-link">
          权威路线原文 <ArrowUpRight size={16} />
        </a>
      </div>
      <div className="map-legend">
        <Badge tone="current">
          <span className="status-dot" />
          正在学习
        </Badge>
        <Badge>已有材料 · 未验证掌握</Badge>
        <Badge tone="muted">未开始</Badge>
        <span className="legend-evidence">
          <ShieldCheck size={16} />
          已完成需独立实现、验证与复盘证据
        </span>
      </div>
      <div className="roadmap-layout">
        <div className="roadmap-stages">
          {groups.map((group, index) => (
            <section key={group.title} className="stage-group">
              <div className="group-label">
                <span>{String(index + 1).padStart(2, "0")}</span>
                <h2>{group.title}</h2>
                <small>{group.note}</small>
              </div>
              {catalog.stages
                .filter((item) => group.range.includes(item.id))
                .map((item) => (
                  <button
                    id={`roadmap-stage-${item.id}`}
                    key={item.id}
                    className={`stage-row ${selected === item.id ? "selected" : ""}`}
                    onClick={() => {
                      setSelected(item.id);
                      if (matchMedia("(max-width: 699px)").matches)
                        requestAnimationFrame(() => {
                          const detail =
                            document.getElementById("stage-detail");
                          detail?.scrollIntoView({
                            block: "start",
                            behavior: matchMedia(
                              "(prefers-reduced-motion: reduce)",
                            ).matches
                              ? "instant"
                              : "smooth",
                          });
                          detail?.focus({ preventScroll: true });
                        });
                    }}
                    aria-pressed={selected === item.id}
                  >
                    <span className="stage-index">{item.id}</span>
                    <span className="stage-row-copy">
                      <strong>{item.title}</strong>
                      <small>
                        {item.status === "学习中"
                          ? "公开基线：学习中 · 完成独立练习与验收"
                          : item.scope}
                      </small>
                    </span>
                    <span
                      className={`stage-state ${item.status === "学习中" ? "current" : ""}`}
                    >
                      {item.status}
                    </span>
                    <ChevronRight size={17} />
                  </button>
                ))}
            </section>
          ))}
        </div>
        <aside
          id="stage-detail"
          tabIndex={-1}
          className="stage-detail"
          aria-live="polite"
        >
          <Eyebrow>阶段 {stage.id}</Eyebrow>
          <button
            className="text-link mobile-stage-back"
            onClick={() => {
              const row = document.getElementById(`roadmap-stage-${selected}`);
              row?.scrollIntoView({ block: "center" });
              row?.focus({ preventScroll: true });
            }}
          >
            选择其他阶段 <ArrowDownToLine size={14} />
          </button>
          <h2>{stage.title}</h2>
          <Badge tone={stage.status === "学习中" ? "current" : ""}>
            {stage.status}
          </Badge>
          <dl>
            <dt>这一站学什么</dt>
            <dd>{stage.scope}</dd>
            <dt>前置与衔接</dt>
            <dd>{stage.prerequisites}</dd>
            <dt>实际资料</dt>
            <dd>{stage.materialState}</dd>
            <dt>应留下的证据</dt>
            <dd>{stage.evidence}</dd>
          </dl>
          {stage.status === "学习中" ? (
            <a href={lessonLink()} className="button primary">
              进入本阶段课程 <ArrowRight size={17} />
            </a>
          ) : stageLessons.length > 0 ? (
            <>
              {stage.building && (
                <div className="notice">
                  <Circle size={17} />
                  <span>
                    首批课程已发布；本阶段内容仍在持续建设，后续课程会逐步加入。
                  </span>
                </div>
              )}
              <div className="stage-lesson-links">
                {stageLessons.map((lesson) => (
                  <a key={lesson.id} href={lessonLink(lesson.id)} className="related-link">
                    <span>{lesson.title}</span>
                    <small>
                      {lesson.kind === "foundation" ? "基础课程" : "概念深化"}
                    </small>
                    <ArrowUpRight size={15} />
                  </a>
                ))}
              </div>
              {stage.sourcePath && (
                <a
                  href={`#/document/stage${stage.id}-guide`}
                  className="text-link"
                >
                  查看本阶段资料 <BookOpen size={15} />
                </a>
              )}
            </>
          ) : stage.sourcePath ? (
            <a
              href={`#/document/stage${stage.id}-guide`}
              className="button secondary"
            >
              查看现有资料 <BookOpen size={16} />
            </a>
          ) : (
            <p className="notice">
              <Circle size={17} />
              <span>目前只有路线信息，进入该阶段后再建立课程。</span>
            </p>
          )}
          <p className="fine-print">
            阶段状态来自公开基线 public-progress.md，是公开默认路线状态，不代表学习者私有维护的真实进度。浏览或运行参考示例不会改变状态。
          </p>
        </aside>
      </div>
    </>
  );
}

// 课程阅读页；进入时恢复一次进度，滚动防抖写回，提示与参考查看分别留痕。
function LessonPage({
  state,
  change,
  lesson,
  onTutor,
  onReference,
}: PageProps & {
  lesson: Lesson;
  onTutor: (context: Exercise | Lesson) => void;
  onReference: (path: string) => void;
}) {
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const storedPosition = useRef(state.lessons[lesson.id]?.position ?? 0);
  useEffect(() => {
    change((current) => ({ ...current, lastLessonId: lesson.id }));
    let timer: ReturnType<typeof setTimeout>;
    let active = false;
    const restore = setTimeout(() => {
      const height = document.documentElement.scrollHeight - innerHeight;
      window.scrollTo(0, storedPosition.current * Math.max(0, height));
      active = true;
    }, 100);
    const handle = () => {
      if (!active) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const height = document.documentElement.scrollHeight - innerHeight;
        const position =
          height > 0 ? Math.min(1, Math.max(0, scrollY / height)) : 1;
        change((current) => ({
          ...current,
          lessons: {
            ...current.lessons,
            [lesson.id]: {
              read: current.lessons[lesson.id]?.read ?? false,
              position,
              updatedAt: timestamp(),
            },
          },
        }));
      }, 220);
    };
    window.addEventListener("scroll", handle, { passive: true });
    return () => {
      clearTimeout(restore);
      clearTimeout(timer);
      window.removeEventListener("scroll", handle);
    };
    // 进入课程时仅恢复一次已保存位置，后续滚动位置由防抖写回。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);
  const index = catalog.lessons.indexOf(lesson);
  // V2.2 P5：按步骤教学角色分界（实践/观察步骤落在示例代码之后），不再死硬按 3 切分，
  // 让拥有 bodyPath 连续讲义的课程无需为凑 7 个短卡片而机械拆段；同时 7 步课自然落在第 3 步完全兼容。
  const splitIndex = (() => {
    const idx = lesson.steps.findIndex((step) =>
      /^(?:预测|修改|独立练习|项目迁移|动手|验证|学习验收)/.test(step.label),
    );
    return idx >= 0 ? idx : Math.min(3, lesson.steps.length);
  })();
  const primary = lesson.steps.slice(0, splitIndex);
  const observe = lesson.steps.slice(splitIndex);
  const bodySections = lesson.markdown
    ? extractH2Sections(lesson.markdown)
    : [];
  const exercises = lesson.exerciseIds
    .map((id) => catalog.exercises.find((item) => item.id === id))
    .filter((item): item is Exercise => !!item);
  const exercise = exercises[0];
  return (
    <>
      <div className="lesson-toolbar">
        <button
          className="button subtle small"
          onClick={() => setChaptersOpen(!chaptersOpen)}
          aria-expanded={chaptersOpen}
        >
          <PanelLeftClose size={17} />
          课程目录
          <ChevronDown size={14} />
        </button>
        <span>
          STAGE {lesson.stageId} <i>/</i>{" "}
          {lesson.kind === "foundation" ? "基础课程" : "概念深化"}
        </span>
        <button
          className="button subtle small"
          onClick={() => onTutor(exercise ?? lesson)}
        >
          <Sparkles size={16} />
          课程辅导
        </button>
      </div>
      {chaptersOpen && (
        <div className="chapter-picker">
          {catalog.stages
            .filter((stage) =>
              catalog.lessons.some((item) => item.stageId === stage.id),
            )
            .map((stage) => (
              <section key={stage.id}>
                <h2>
                  {`Stage ${stage.id} · ${stage.title}`}
                  <span className="picker-stage-count">
                    {catalog.lessons.filter((item) => item.stageId === stage.id).length} 节
                  </span>
                </h2>
                {(stage.modules ?? [])
                  .map((module) => ({
                    module,
                    groupLessons: catalog.lessons.filter(
                      (item) =>
                        item.stageId === stage.id &&
                        item.moduleId === module.id,
                    ),
                  }))
                  .filter((group) => group.groupLessons.length > 0)
                  .map(({ module, groupLessons }) => (
                    <div key={module.id} className="picker-module">
                      <h3>{module.title}</h3>
                      {groupLessons.map((item) => (
                        <a
                          key={item.id}
                          className={item.id === lesson.id ? "active" : ""}
                          href={lessonLink(item.id)}
                        >
                          <span className="picker-kind">
                            {item.kind === "foundation" ? "基础" : "深化"}
                          </span>
                          <span>{item.title}</span>
                          {state.lessons[item.id]?.read ? (
                            <Check size={15} />
                          ) : (
                            <ChevronRight size={15} />
                          )}
                        </a>
                      ))}
                    </div>
                  ))}
              </section>
            ))}
        </div>
      )}
      <div className="lesson-layout">
        <article className="lesson-article">
          <header className="lesson-heading">
            <Eyebrow>
              {lesson.kind === "foundation" ? "基础课程" : "概念深化"}{" "}
              <span>课程阅读</span>
            </Eyebrow>
            <h1>{lesson.title}</h1>
            <p>{lesson.summary}</p>
            <div className="lesson-meta">
              <Badge tone="current">
                {lesson.kind === "foundation"
                ? (catalog.stages.find((stage) => stage.id === lesson.stageId)
                    ?.title ?? "课程")
                : "深化理解"}
              </Badge>
              <span>
                <BookOpen size={15} />
                {state.lessons[lesson.id]?.read
                  ? "你已标记阅读"
                  : "等待你亲自观察"}
              </span>
              <span>
                阅读位置{" "}
                {Math.round((state.lessons[lesson.id]?.position ?? 0) * 100)}%
              </span>
            </div>
            <div className="reading-track">
              <span
                style={{
                  width: `${(state.lessons[lesson.id]?.position ?? 0) * 100}%`,
                }}
              />
            </div>
          </header>
          {primary.map((step, i) => (
            <section className="lesson-step" id={`step-${i}`} key={step.label}>
              <h2>
                <span>{String(i + 1).padStart(2, "0")}</span>
                {step.label}
              </h2>
              <Markdown
                text={step.body}
                sourcePath={lesson.sourcePath}
                onReference={onReference}
              />
            </section>
          ))}
          {lesson.markdown && (
            <div className="lesson-deep-prose">
              <Markdown
                text={lesson.markdown}
                sourcePath={lesson.sourcePath}
                onReference={onReference}
              />
            </div>
          )}
          {lesson.moduleFiles && (
            <section className="module-sources" aria-label="本课配置与测试">
              <h2>对照讲义读源码</h2>
              {lesson.moduleFiles.map((file) => (
                <details key={file.path}>
                  <summary>
                    <FileCode2 size={16} />
                    {file.path.split("/").at(-1)}
                    <ChevronDown size={16} />
                  </summary>
                  <p className="source-path">{file.path}</p>
                  <Code
                    code={file.code}
                    language={file.path.endsWith(".java") ? "java" : "text"}
                  />
                </details>
              ))}
            </section>
          )}
          <section className="lesson-code" id="minimal-code">
            <div className="code-caption">
              <span>
                <FileCode2 size={16} />
                {lesson.className}.java
              </span>
              <Badge>
                {lesson.kind === "foundation" ? "现有课程源码" : "教学示例"}
              </Badge>
            </div>
            <Code code={lesson.code} />
            <p className="fine-print">
              {lesson.kind === "foundation"
                ? "此源码保留仓库中的既有修改。先预测再运行，不把它当成个人练习答案。"
                : "参考示例用于观察概念；运行成功不代表已独立掌握。"}
            </p>
          </section>
          {lesson.codeFiles
            .filter((file) => file.path !== lesson.codePath)
            .map((file) => (
              <section className="lesson-code" key={file.path}>
                <div className="code-caption">
                  <span>
                    <FileCode2 size={16} />
                    {file.className}.java
                  </span>
                  <Badge>
                    {file.packageName === lesson.packageName
                      ? "同包依赖类"
                      : "跨包依赖类"}
                  </Badge>
                </div>
                <Code code={file.code} />
              </section>
            ))}
          <LessonRunInstructions lesson={lesson} />
          {observe.map((step, i) => (
            <section
              className={`lesson-step ${i === 0 ? "observe-step" : ""}`}
              id={`step-${splitIndex + i}`}
              key={step.label}
            >
              <h2>
                <span>{String(splitIndex + i + 1).padStart(2, "0")}</span>
                {step.label}
              </h2>
              <Markdown
                text={step.body}
                sourcePath={lesson.sourcePath}
                onReference={onReference}
              />
            </section>
          ))}
          <OnJavaCard lessonId={lesson.id} />
          <div className="lesson-related">
            <SectionTitle title="把理解带进练习" />
            {lesson.predictionIds.map((id) => (
              <a key={id} className="related-link" href={`#/practice/${id}`}>
                <Play size={19} />
                <span>
                  {catalog.predictions.find((item) => item.id === id)?.title}
                  <small>预测题 {id} · 先写出结果，再运行验证</small>
                </span>
                <ArrowRight size={19} />
              </a>
            ))}
            {exercises.map((item) => (
              <a key={item.id} className="related-link" href={labLink(item.id)}>
                <Code2 size={20} />
                <span>
                  {item.title}
                  <small>独立实现 · 课程提示 L1–L4</small>
                </span>
                <ArrowRight size={19} />
              </a>
            ))}
            <a className="related-link" href={`#/document/ai-learning/${lesson.stageId}`}>
              <Lightbulb size={20} />
              <span>
                判断 AI 的建议是否可靠
                <small>阶段 {lesson.stageId} · 选一个反例，再换个场景试试</small>
              </span>
              <ArrowRight size={19} />
            </a>
          </div>
          <button
            className={`button ${state.lessons[lesson.id]?.read ? "secondary" : "primary"}`}
            onClick={() => {
              change((current) => ({
                ...current,
                lessons: {
                  ...current.lessons,
                  [lesson.id]: {
                    read: !current.lessons[lesson.id]?.read,
                    position: current.lessons[lesson.id]?.position ?? 1,
                    updatedAt: timestamp(),
                  },
                },
              }));
            }}
          >
            {state.lessons[lesson.id]?.read ? (
              <CheckCheck size={18} />
            ) : (
              <Check size={18} />
            )}
            {state.lessons[lesson.id]?.read
              ? "已标记阅读 · 点击撤销"
              : "标记为已阅读"}
          </button>
          <p className="fine-print">
            这只记录阅读行为，不代表掌握，也不会修改仓库阶段状态。
          </p>
          <nav className="lesson-pagination" aria-label="前后课程">
            {index > 0 ? (
              <a href={lessonLink(catalog.lessons[index - 1].id)}>
                <ArrowLeft size={18} />
                <span>
                  <small>上一节</small>
                  {catalog.lessons[index - 1].title}
                </span>
              </a>
            ) : (
              <a href="#/document/stage01-guide">
                <ArrowLeft size={18} />
                <span>
                  <small>开始之前</small>Stage 01 学习说明
                </span>
              </a>
            )}
            {index < catalog.lessons.length - 1 && (
              <a href={lessonLink(catalog.lessons[index + 1].id)}>
                <span>
                  <small>下一节</small>
                  {catalog.lessons[index + 1].title}
                </span>
                <ArrowRight size={18} />
              </a>
            )}
          </nav>
        </article>
        <aside className="lesson-margin">
          <div className="margin-sticky">
            <Eyebrow>本节脉络</Eyebrow>
            <div className="margin-toc">
              {primary.map((step, i) => (
                <button
                  key={step.label}
                  onClick={() =>
                    document.getElementById(`step-${i}`)?.scrollIntoView({
                      behavior: matchMedia("(prefers-reduced-motion: reduce)")
                        .matches
                        ? "instant"
                        : "smooth",
                      block: "start",
                    })
                  }
                >
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {step.label}
                </button>
              ))}
              {bodySections.map((section) => (
                <button
                  key={section.id}
                  onClick={() =>
                    document.getElementById(section.id)?.scrollIntoView({
                      behavior: matchMedia("(prefers-reduced-motion: reduce)")
                        .matches
                        ? "instant"
                        : "smooth",
                      block: "start",
                    })
                  }
                >
                  <span>§</span>
                  {section.text}
                </button>
              ))}
              <button
                onClick={() =>
                  document
                    .getElementById("minimal-code")
                    ?.scrollIntoView({ block: "start" })
                }
              >
                <Braces size={14} />
                源码与本地运行
              </button>
              {observe.map((step, i) => (
                <button
                  key={step.label}
                  onClick={() =>
                    document
                      .getElementById(`step-${splitIndex + i}`)
                      ?.scrollIntoView({
                        behavior: matchMedia("(prefers-reduced-motion: reduce)")
                          .matches
                          ? "instant"
                          : "smooth",
                        block: "start",
                      })
                  }
                >
                  <span>{String(splitIndex + i + 1).padStart(2, "0")}</span>
                  {step.label}
                </button>
              ))}
            </div>
            <div className="margin-deep">
              <Lightbulb size={20} />
              <h3>多问一句为什么</h3>
              {lesson.relatedLessonIds.map((id) => (
                <a key={id} href={lessonLink(id)}>
                  {catalog.lessons.find((item) => item.id === id)?.title}
                  <ArrowUpRight size={14} />
                </a>
              ))}
            </div>
            <p className="fine-print">
              源码与正文来自现有仓库；课程桥接只补充学习动作。
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}

// 预测与修改共用 catalog 数据；作答按确定性答案比对，复盘内容只存为学习者输入。
function PracticePage(
  props: PageProps & {
    routeId: string;
    onSelect: (id: string) => void;
    onReference: (path: string) => void;
  },
) {
  const routeId = props.routeId;
  // 修改题 ID 可能带 Stage 前缀（如 S02B2），以 catalog 归属而非首字母判定 tab。
  const modification = catalog.modifications.some((item) => item.id === routeId)
    ? routeId
    : "B1";
  const tab = catalog.modifications.some((item) => item.id === routeId)
    ? "modify"
    : "predict";
  const selected = catalog.predictions.some(
    (item) => item.id === routeId.replace("-modified", ""),
  )
    ? routeId.replace("-modified", "")
    : "A1";
  const prediction = catalog.predictions.find((item) => item.id === selected)!;
  const item = catalog.modifications.find(
    (entry) => entry.id === modification,
  )!;
  return (
    <>
      <div className="page-heading">
        <div>
          <Eyebrow>预测 · 观察 · 修改</Eyebrow>
          <h1>在运行之前，先有自己的判断。</h1>
          <p>预测可以确定性判定；修改题请在自己的副本运行，再记录差异。</p>
        </div>
        <a href={labLink()} className="text-link heading-link">
          进入独立练习 <ArrowRight size={16} />
        </a>
      </div>
      <div className="tabs" role="tablist" aria-label="练习类型">
        <button
          role="tab"
          aria-selected={tab === "predict"}
          onClick={() => {
            props.onSelect("A1");
          }}
        >
          输出预测 <span>{catalog.predictions.length}</span>
        </button>
        <button
          role="tab"
          aria-selected={tab === "modify"}
          onClick={() => {
            props.onSelect("B1");
          }}
        >
          条件修改 <span>{catalog.modifications.length}</span>
        </button>
      </div>
      <div className="practice-layout">
        <nav
          className="practice-picker"
          aria-label={tab === "predict" ? "预测题选择" : "修改题选择"}
        >
          {(tab === "predict"
            ? catalog.predictions
            : catalog.modifications
          ).map((entry) => (
            <button
              key={entry.id}
              className={
                (tab === "predict" ? selected : modification) === entry.id
                  ? "selected"
                  : ""
              }
              onClick={() => {
                props.onSelect(entry.id);
              }}
            >
              <span>{entry.id}</span>
              <strong>{entry.title}</strong>
              {props.state.predictions[entry.id]?.correct ? (
                <Check size={16} />
              ) : (
                <ChevronRight size={16} />
              )}
            </button>
          ))}
        </nav>
        <section className="practice-work">
          {tab === "predict" ? (
            <PredictionCard
              key={prediction.id}
              {...props}
              prediction={prediction}
              routeId={routeId}
            />
          ) : (
            <>
              <Eyebrow>条件修改 · {item.id.toUpperCase()}</Eyebrow>
              <h2>{item.title}</h2>
              {item.note && (
                <div className="notice warning">
                  <CircleAlert size={18} />
                  <span>{item.note}</span>
                </div>
              )}
              <Markdown text={item.markdown} sourcePath={item.sourcePath} />
              {item.lessonIds.map((id) => (
                <a
                  key={id}
                  className="button secondary small"
                  href={lessonLink(id)}
                >
                  查看 {catalog.lessons.find((entry) => entry.id === id)?.title}
                  <ArrowUpRight size={15} />
                </a>
              ))}
              <div className="related-chips">
                {item.referencePaths.map((path) => (
                  <button
                    className="button secondary small"
                    key={path}
                    onClick={() => props.onReference(path)}
                  >
                    查看要修改的原例 · {path.split("/").at(-1)}
                    <ArrowUpRight size={15} />
                  </button>
                ))}
              </div>
              <ReflectionForm {...props} id={item.id} />
              <p className="fine-print">
                修改练习不自动判题；在自己的代码副本中运行，保留真实差异。
              </p>
            </>
          )}
        </section>
      </div>
    </>
  );
}

// 单题预测：非空断言对应 catalog 保证存在的题目，作答次数与结果由 change 持久化。
function PredictionCard({
  state,
  change,
  prediction,
  routeId,
  onSelect,
}: PageProps & {
  prediction: Prediction;
  routeId: string;
  onSelect: (id: string) => void;
}) {
  const initialId = routeId.endsWith("-modified")
    ? `${prediction.id}-modified`
    : prediction.id;
  const [answer, setAnswer] = useState(
    state.predictions[initialId]?.answer ?? "",
  );
  const [result, setResult] = useState<boolean | null>(
    state.predictions[initialId]?.correct ?? null,
  );
  const [unlock, setUnlock] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [modified, setModified] = useState(initialId.endsWith("-modified"));
  const id = modified ? `${prediction.id}-modified` : prediction.id;
  const expected = modified ? prediction.modifiedAnswer! : prediction.answer;
  const submit = () => {
    const correct = checkPrediction(answer, expected);
    setResult(correct);
    change((current) => ({
      ...current,
      predictions: {
        ...current.predictions,
        [id]: {
          answer,
          correct,
          attempts: (current.predictions[id]?.attempts ?? 0) + 1,
          updatedAt: timestamp(),
        },
      },
    }));
  };
  return (
    <>
      <div className="practice-title">
        <Eyebrow>预测题 · {prediction.id.toUpperCase()}</Eyebrow>
        <Badge tone="current">确定性判定</Badge>
      </div>
      <h2>{prediction.title}</h2>
      <Markdown text={prediction.prompt} sourcePath={prediction.sourcePath} />
      <Code
        code={
          modified
            ? // V2.1：优先用题面显式给出的修改后代码；replace 仅为历史数据兜底
              (prediction.modifiedCode ??
              prediction.code.replace("i < 3", "i <= 3"))
            : prediction.code
        }
      />
      {prediction.modifiedAnswer && (
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={modified}
            onChange={(event) => {
              const nextId = event.target.checked
                ? `${prediction.id}-modified`
                : prediction.id;
              setModified(event.target.checked);
              setAnswer(state.predictions[nextId]?.answer ?? "");
              setResult(state.predictions[nextId]?.correct ?? null);
              setRevealed(false);
              onSelect(nextId);
            }}
          />
          修改一个条件：按题面说明修改代码后再预测一次
        </label>
      )}
      <label className="field-label" htmlFor="prediction-answer">
        你预测的输出
      </label>
      <textarea
        id="prediction-answer"
        className="prediction-input"
        value={answer}
        spellCheck={false}
        placeholder="按实际输出逐行填写…"
        onChange={(event) => {
          setAnswer(event.target.value);
          setResult(null);
        }}
      />
      <p className="fine-print">
        保留输出顺序和内部空格；忽略平台换行、每行末尾空格与最后一个换行。
      </p>
      <div className="action-row">
        <button
          className="button primary"
          onClick={submit}
          disabled={!answer.trim()}
        >
          检查预测 <ArrowRight size={17} />
        </button>
        <button className="text-link" onClick={() => setUnlock(!unlock)}>
          查看解析与参考输出 <HelpCircle size={15} />
        </button>
      </div>
      {result !== null && (
        <div
          className={`result-banner ${result ? "success" : "warning"}`}
          role="status"
        >
          {result ? <CheckCheck size={21} /> : <CircleAlert size={21} />}
          <div>
            <strong>
              {result ? "预测与真实语义一致。" : "还不一致，再跟一遍执行顺序。"}
            </strong>
            <p>
              {result
                ? "用你自己的话解释原因，再改一个条件观察。预测正确不等于完整掌握。"
                : "检查操作数类型、循环边界与每一次输出。你可以返回相关课程，再试一次。"}
            </p>
          </div>
        </div>
      )}
      {unlock && !revealed && (
        <div className="unlock-box">
          <p>
            查看会记录为“已查看参考”，与独立预测分开。先保留你的判断，再比较原因。
          </p>
          <button
            className="button secondary small"
            onClick={() => {
              setRevealed(true);
              change((current) => ({
                ...current,
                referenceViews: {
                  ...current.referenceViews,
                  [prediction.id]: timestamp(),
                },
              }));
            }}
          >
            确认查看本题解析
          </button>
        </div>
      )}
      {revealed && (
        <section className="answer-section">
          <Badge>参考解析 · 已主动解锁</Badge>
          <Code language="text" code={expected} />
          <Markdown
            text={prediction.explanation}
            sourcePath={prediction.sourcePath}
          />
        </section>
      )}
      <div className="related-chips">
        {prediction.lessonIds.map((lessonId) => (
          <a key={lessonId} href={lessonLink(lessonId)}>
            <BookOpen size={14} />
            {catalog.lessons.find((item) => item.id === lessonId)?.title}
            <ArrowUpRight size={13} />
          </a>
        ))}
      </div>
      <ReflectionForm
        state={state}
        change={change}
        notify={() => undefined}
        id={prediction.id}
      />
    </>
  );
}

// 实验室从草稿或题目 starterCode 开始；证据导入需匹配练习 ID 与当前源码 SHA-256。
function LabPage({
  state,
  change,
  notify,
  exercise,
  dark,
  saveStatus,
  onTutor,
  onReference,
}: PageProps & {
  exercise: Exercise;
  dark: boolean;
  saveStatus: string;
  onTutor: (context: Exercise | Lesson) => void;
  onReference: (path: string) => void;
}) {
  const code = state.drafts[exercise.id]?.code ?? exercise.starterCode;
  // 需要 stdin 的练习在元数据中声明 needsInput: true
  const needsInput = exercise.needsInput === true;
  const [tab, setTab] = useState<"cases" | "local" | "evidence">("cases");
  const [evidenceError, setEvidenceError] = useState("");
  const [reset, setReset] = useState(false);
  const [hash, setHash] = useState("");
  const importInput = useRef<HTMLInputElement>(null);
  const evidence = state.evidence.filter(
    (item) => item.exerciseId === exercise.id,
  );
  useEffect(() => {
    let active = true;
    sha256(code)
      .then((value) => {
        if (active) setHash(value);
      })
      .catch(() => {
        if (active) setHash("");
      });
    return () => {
      active = false;
    };
  }, [code]);
  const handleEvidence = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 2_000_000)
        throw new Error("验证记录超过 2 MB，已拒绝读取。");
      const record = await importEvidence(
        JSON.parse(await file.text()),
        exercise.id,
        code,
      );
      const existing = state.evidence.find((item) => item.id === record.id);
      if (existing && JSON.stringify(existing) !== JSON.stringify(record))
        throw new Error(
          "同一验证 ID 的内容冲突，已取消导入。请保留两份原始记录。",
        );
      if (!existing)
        change((current) => ({
          ...current,
          evidence: [...current.evidence, record],
        }));
      setEvidenceError("");
      setTab("evidence");
      notify("已关联当前源码的本地实测记录。");
    } catch (error) {
      setEvidenceError(String(error));
    } finally {
      if (importInput.current) importInput.current.value = "";
    }
  };
  return (
    <>
      <div className="lab-heading">
        <div>
          <Eyebrow>
            编程实验室 <span>01 · 动手构建</span>
          </Eyebrow>
          <h1>让思路，经得起运行。</h1>
        </div>
        <button
          className="button secondary"
          onClick={() => onTutor(exercise)}
        >
          <Sparkles size={17} />
          课程辅导 <span className="keycap">L1–L4</span>
        </button>
      </div>
      <nav className="exercise-tabs" aria-label="独立编程练习">
        {catalog.exercises.map((item, index) => (
          <a
            href={labLink(item.id)}
            aria-current={item.id === exercise.id ? "page" : undefined}
            className={item.id === exercise.id ? "active" : ""}
            key={item.id}
          >
            <span>{String(index + 1).padStart(2, "0")}</span>
            {item.title}
            {state.drafts[item.id] && (
              <span className="draft-dot" aria-label="有草稿" />
            )}
          </a>
        ))}
      </nav>
      <div className="lab-workspace">
        <section className="problem-pane">
          <div className="problem-heading">
            <Eyebrow>
              练习 {" "}
              {String(catalog.exercises.indexOf(exercise) + 1).padStart(2, "0")}
            </Eyebrow>
            <Badge>独立实现</Badge>
          </div>
          <h2>{exercise.title}</h2>
          <Markdown
            text={exercise.markdown}
            sourcePath={exercise.sourcePath}
            onReference={onReference}
          />
          {exercise.note && (
            <div className="notice warning">
              <CircleAlert size={18} />
              <span>{exercise.note}</span>
            </div>
          )}
          <div className="problem-links">
            {exercise.lessonIds.map((id) => (
              <a href={lessonLink(id)} key={id}>
                <BookOpen size={15} />
                {catalog.lessons.find((item) => item.id === id)?.title}
                <ArrowUpRight size={14} />
              </a>
            ))}
          </div>
          <div className="hint-teaser">
            <Lightbulb size={21} />
            <div>
              <strong>卡住时，只前进一步。</strong>
              <p>从理解问题开始，每次解锁一级。</p>
              <button
                className="text-link"
                onClick={() => onTutor(exercise)}
              >
                打开课程提示 <ArrowRight size={15} />
              </button>
            </div>
          </div>
          <details className="reference-access">
            <summary>
              完成后，再对照参考 <ChevronDown size={16} />
            </summary>
            <p className="fine-print">
              不会填入你的编辑器；查看行为将单独记录。
            </p>
            {exercise.referencePaths.map((path) => (
              <button
                className="text-link"
                key={path}
                onClick={() => onReference(path)}
              >
                {path.split("/").at(-1)} <ArrowUpRight size={14} />
              </button>
            ))}
          </details>
        </section>
        <section className="editor-pane" aria-label="Java 编程工作区">
          <div className="editor-filebar">
            <span>
              <FileCode2 size={18} />
              {exercise.className}.java{" "}
              <span className="draft-label">草稿</span>
            </span>
            <span className="editor-save">
              <span className="status-dot" />
              {saveStatus.startsWith("已保存") ? "已自动保存" : saveStatus}
            </span>
          </div>
          <CodeEditor
            key={exercise.id}
            dark={dark}
            value={code}
            onChange={(value) =>
              change((current) => ({
                ...current,
                drafts: {
                  ...current.drafts,
                  [exercise.id]: { code: value, updatedAt: timestamp() },
                },
              }))
            }
          />
          <div className="editor-actions">
            <div>
              <button
                className="button primary small"
                onClick={() => {
                  download(
                    `${exercise.className}.java`,
                    code,
                    "text/x-java-source;charset=utf-8",
                  );
                  notify("已导出当前草稿源码；使用本地 JDK 运行。");
                }}
              >
                <ArrowDownToLine size={16} />
                下载 Java
              </button>
              <button
                className="button subtle small"
                onClick={() => {
                  if (!navigator.clipboard) {
                    notify("当前环境不支持剪贴板，请下载 Java 文件。");
                    return;
                  }
                  navigator.clipboard
                    .writeText(code)
                    .then(() => notify("源码已复制。"))
                    .catch(() =>
                      notify("复制未获浏览器允许，请下载 Java 文件。"),
                    );
                }}
              >
                <Clipboard size={16} />
                复制
              </button>
            </div>
            <button
              className="icon-button"
              aria-label="恢复本题初始骨架"
              onClick={() => setReset(true)}
            >
              <RotateCcw size={17} />
            </button>
          </div>
          <div className="runner-status">
            <span className="runner-icon">
              <Laptop size={19} />
            </span>
            <div>
              <strong>本地 JDK 模式</strong>
              <p>编辑器不执行 Java。下载源码运行，再导入真实验证记录。</p>
            </div>
            <Badge>在线沙箱未配置</Badge>
          </div>
          <div
            className="tabs output-tabs"
            role="tablist"
            aria-label="验证与输出"
          >
            {[
              { id: "cases", label: "输入与预期" },
              { id: "local", label: "本地运行" },
              {
                id: "evidence",
                label: `实测记录${evidence.length ? ` · ${evidence.length}` : ""}`,
              },
            ].map((entry) => (
              <button
                key={entry.id}
                role="tab"
                aria-selected={tab === entry.id}
                onClick={() => setTab(entry.id as typeof tab)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <div className="output-panel">
            {tab === "cases" ? (
              <>
                {exercise.cases.map((item) => (
                  <details
                    className="test-case"
                    key={item.id}
                    open={item === exercise.cases[0]}
                  >
                    <summary>
                      <span className={`case-kind ${item.kind}`} />
                      {item.label}
                      <Badge>
                        {item.kind === "normal"
                          ? "正常"
                          : item.kind === "boundary"
                            ? "边界"
                            : "非法输入"}
                      </Badge>
                      <ChevronDown size={14} />
                    </summary>
                    <div className="case-data">
                      <div>
                        <span>输入 / 数据</span>
                        <pre>{item.input}</pre>
                      </div>
                      <div>
                        <span>预期行为</span>
                        <pre>{item.expected}</pre>
                      </div>
                    </div>
                  </details>
                ))}
                <p className="fine-print">
                  这些是题目案例，尚未执行；没有模拟 stdout 或通过率。
                </p>
              </>
            ) : tab === "local" ? (
              <>
                <Eyebrow>01 下载源码 → 02 本地验证 → 03 导入记录</Eyebrow>
                <p>
                  推荐：在仓库 web
                  目录运行下面一条命令。工具会编译、运行并生成记录，无需先手动编译。
                </p>
                <p>
                  {needsInput
                    ? "本题读取键盘输入，请准备 input.txt 和运行前推导的 expected.txt。"
                    : "本题的数组在源码中，只需准备运行前推导的 expected.txt，无需输入文件。"}
                  文件使用 UTF-8；将示例目录替换为你保存文件的位置。
                </p>
                <Code
                  language="text"
                  code={`npm run verify:practice -- --exercise ${exercise.id} --source "你的文件目录/${exercise.className}.java"${needsInput ? ' --input-file "你的文件目录/input.txt"' : ""} --expect-file "你的文件目录/expected.txt" --label "正常案例" --evidence "你的文件目录/result.evidence.json"`}
                />
                <p className="fine-print">
                  数组题需自己修改数组并分别运行，重复验证请使用新的记录文件名。记录只对应所列案例。此
                  CLI 在本机以你的权限运行，仅运行自己信任的源码。
                </p>
                <details className="test-case">
                  <summary>
                    直接使用 javac / java（可选，不生成实测记录）
                    <ChevronDown size={14} />
                  </summary>
                  <p>在源码所在目录执行；包名不需要删除。</p>
                  <Code
                    language="text"
                    code={`javac -encoding UTF-8 -d out ${exercise.className}.java\njava -cp out ${exercise.packageName}.${exercise.className}`}
                  />
                </details>
                <a className="text-link" href="#/document/lab-local-java">
                  完整运行指南 <ArrowUpRight size={14} />
                </a>
                <button
                  className="button secondary small"
                  onClick={() => importInput.current?.click()}
                >
                  <Upload size={16} />
                  导入实际验证记录
                </button>
              </>
            ) : (
              <>
                <button
                  className="button secondary small"
                  onClick={() => importInput.current?.click()}
                >
                  <Upload size={16} />
                  导入本地验证 JSON
                </button>
                {evidence.length === 0 ? (
                  <div className="inline-empty">
                    <ShieldCheck size={29} />
                    <h3>让验证留下依据。</h3>
                    <p>
                      记录包含源码
                      SHA-256、命令、JDK、输入、输出与退出码。导入时核对当前草稿。
                    </p>
                  </div>
                ) : (
                  evidence.map((item) => (
                    <details className="evidence-record" key={item.id}>
                      <summary>
                        <ShieldCheck size={18} />
                        <span>
                          {item.allPassed ? "所列案例通过" : "存在失败案例"}
                          <small>
                            {dateLabel(item.createdAt)} ·{" "}
                            {item.sourceHash === hash
                              ? "与当前源码一致"
                              : "源码已变化，请重新验证"}
                          </small>
                        </span>
                        <ChevronDown size={16} />
                      </summary>
                      <p className="source-path">SHA-256 {item.sourceHash}</p>
                      <pre>{item.command}</pre>
                      {item.cases.map((c, i) => (
                        <div className="case-result" key={i}>
                          <strong>
                            {c.passed ? "✓" : "×"} {c.label} · exit {c.exitCode}
                          </strong>
                          <span>实际 stdout</span>
                          <pre>{c.stdout || "（空）"}</pre>
                          {c.stderr && (
                            <>
                              <span>stderr</span>
                              <pre>{c.stderr}</pre>
                            </>
                          )}
                        </div>
                      ))}
                    </details>
                  ))
                )}
                <p className="fine-print">
                  本地实测记录可编辑、非签名认证；仅代表所列用例，不等于全题验收或阶段完成。
                </p>
              </>
            )}
            {evidenceError && (
              <p className="form-error" role="alert">
                {evidenceError}
              </p>
            )}
            <input
              type="file"
              accept="application/json,.json"
              hidden
              ref={importInput}
              aria-label="选择 Java 实测记录文件"
              onChange={(event) => {
                void handleEvidence(event.target.files?.[0]);
              }}
            />
          </div>
        </section>
      </div>
      <ReflectionForm {...{ state, change, notify }} id={exercise.id} />
      {reset && (
        <Dialog title="恢复初始骨架" onClose={() => setReset(false)}>
          <p>
            当前 {exercise.title} 草稿会先下载备份，再替换成只有 TODO
            的初始骨架。
          </p>
          <div className="action-row">
            <button
              className="button secondary"
              onClick={() => setReset(false)}
            >
              保留草稿
            </button>
            <button
              className="button primary"
              onClick={() => {
                download(
                  `${exercise.className}.backup.java`,
                  code,
                  "text/x-java-source",
                );
                change((current) => ({
                  ...current,
                  drafts: {
                    ...current.drafts,
                    [exercise.id]: {
                      code: exercise.starterCode,
                      updatedAt: timestamp(),
                    },
                  },
                }));
                setReset(false);
              }}
            >
              备份并确认恢复
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

// 复盘表单只写学习者填写的错误、理解、下一步和复习标记，不修改其它学习状态。
function ReflectionForm({ state, change, id }: PageProps & { id: string }) {
  const reflection = state.reflections[id] ?? {
    error: "",
    understanding: "",
    nextStep: "",
    needsReview: false,
    updatedAt: timestamp(),
  };
  const update = (
    key: "error" | "understanding" | "nextStep" | "needsReview",
    value: string | boolean,
  ) =>
    change((current) => ({
      ...current,
      reflections: {
        ...current.reflections,
        [id]: { ...reflection, [key]: value, updatedAt: timestamp() },
      },
    }));
  return (
    <section className="reflection-form" aria-label="本次学习复盘">
      <SectionTitle
        title="留下一点自己的理解"
        action={<span className="fine-print">自动保存</span>}
      />
      <div className="reflection-fields">
        {[
          {
            key: "error",
            label: "哪里与预期不同？",
            placeholder: "真实错误、输入或现象…",
          },
          {
            key: "understanding",
            label: "现在怎么理解？",
            placeholder: "原因是什么，如何验证…",
          },
          {
            key: "nextStep",
            label: "下一次验证什么？",
            placeholder: "一组边界输入，或一个新条件…",
          },
        ].map((field) => (
          <label key={field.key}>
            {field.label}
            <textarea
              value={
                reflection[field.key as "error" | "understanding" | "nextStep"]
              }
              maxLength={20_000}
              placeholder={field.placeholder}
              onChange={(event) =>
                update(
                  field.key as "error" | "understanding" | "nextStep",
                  event.target.value,
                )
              }
            />
          </label>
        ))}
      </div>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={reflection.needsReview}
          onChange={(event) => update("needsReview", event.target.checked)}
        />
        把这个问题留到下次复习
      </label>
    </section>
  );
}

// 汇总阅读、草稿、预测、参考查看和实测记录，明确区分记录行为与独立完成证据。
function ReviewPage({ state, onData }: PageProps & { onData: () => void }) {
  const read = Object.values(state.lessons).filter((item) => item.read).length;
  const drafts = Object.keys(state.drafts).length;
  const evidence = state.evidence.length;
  const hints = Object.keys(state.hints).filter(
    (id) => state.hints[id] > 0,
  ).length;
  const reflections = Object.entries(state.reflections).sort(
    (a, b) => Date.parse(b[1].updatedAt) - Date.parse(a[1].updatedAt),
  );
  // 公开基线（public-progress.md 脱敏产物）只是默认路线状态，与浏览器内证据、私有真实进度是三回事。
  const baselineStage =
    catalog.stages.find((stage) => stage.status === "学习中") ??
    catalog.stages[0];
  return (
    <>
      <div className="page-heading">
        <div>
          <Eyebrow>
            学习证据 <span>复盘 · 反思</span>
          </Eyebrow>
          <h1>用证据，看见理解的形状。</h1>
          <p>记录做过什么、遇见什么。掌握程度，留给独立实现来回答。</p>
        </div>
        <button className="button secondary heading-link" onClick={onData}>
          <ArrowDownToLine size={17} />
          备份学习记录
        </button>
      </div>
      <div className="evidence-metrics">
        {[
          {
            value: read,
            label: "标记已阅读",
            detail: "阅读是起点",
            icon: BookOpen,
          },
          {
            value: drafts,
            label: "有代码草稿",
            detail: "保留亲自尝试",
            icon: Code2,
          },
          {
            value: evidence,
            label: "本地实测记录",
            detail: "仅对应所列案例",
            icon: ShieldCheck,
          },
          {
            value: hints,
            label: "使用课程提示",
            detail: "提示不隐藏记录",
            icon: Lightbulb,
          },
        ].map(({ value, label, detail, icon: Icon }) => (
          <div key={label}>
            <Icon size={20} />
            <strong>{String(value).padStart(2, "0")}</strong>
            <span>{label}</span>
            <small>{detail}</small>
          </div>
        ))}
      </div>
      <div className="notice">
        <ShieldCheck size={20} />
        <span>
          阶段状态以公开基线为准：public-progress.md 当前标记{" "}
          <strong>
            Stage {baselineStage.id} · {baselineStage.status}
          </strong>{" "}
          ——这是公开默认路线状态，不是个人真实进度。本页记录的是浏览器内的阅读、练习与实测证据，不会覆盖或上调阶段状态，参考代码也不作为个人掌握证据。
        </span>
        <a href="#/document/progress-source" className="text-link">
          查看原文 <ArrowUpRight size={15} />
        </a>
      </div>
      <TopicReview state={state} />
      <div className="review-grid">
        <section>
          <SectionTitle index="01" title="独立练习，分别看待" />
          <div className="evidence-table">
            <div className="evidence-table-head">
              <span>练习</span>
              <span>尝试 / 帮助 / 实测</span>
            </div>
            {catalog.exercises.map((exercise) => (
              <a
                className="evidence-row"
                href={labLink(exercise.id)}
                key={exercise.id}
              >
                <div>
                  <strong>{exercise.title}</strong>
                  <small>
                    {state.drafts[exercise.id]
                      ? dateLabel(state.drafts[exercise.id].updatedAt)
                      : "还没有代码尝试"}
                  </small>
                </div>
                <div className="evidence-tags">
                  <Badge>
                    {state.drafts[exercise.id] ? "有草稿" : "待尝试"}
                  </Badge>
                  {state.hints[exercise.id] ? (
                    <Badge tone="warning">
                      提示 L{state.hints[exercise.id]}
                    </Badge>
                  ) : (
                    <Badge>未用提示</Badge>
                  )}
                  {state.referenceViews[exercise.id] && (
                    <Badge tone="warning">已看参考</Badge>
                  )}
                  {state.evidence.some(
                    (item) => item.exerciseId === exercise.id,
                  ) && <Badge tone="current">有实测记录</Badge>}
                </div>
                <ChevronRight size={16} />
              </a>
            ))}
          </div>
          <SectionTitle index="02" title="预测与心智模型" />
          <div className="prediction-records">
            {catalog.predictions.map((item) => (
              <a href={`#/practice/${item.id}`} key={item.id}>
                <span>{item.id}</span>
                <strong>{item.title}</strong>
                <Badge
                  tone={state.predictions[item.id]?.correct ? "current" : ""}
                >
                  {!state.predictions[item.id]
                    ? "待预测"
                    : state.predictions[item.id].correct
                      ? "预测正确"
                      : "再想一遍"}
                </Badge>
                {state.referenceViews[item.id] && <small>已看解析</small>}
              </a>
            ))}
          </div>
        </section>
        <aside>
          <SectionTitle index="03" title="最近的理解与疑问" />
          {reflections.length === 0 ? (
            <div className="empty-reflection">
              <Braces size={36} />
              <h3>这里，留给你的发现。</h3>
              <p>在题目下方写下错误、原因和下一步，下一次从这里接上思路。</p>
              <a className="text-link" href={labLink()}>
                去尝试第一道练习 <ArrowRight size={15} />
              </a>
            </div>
          ) : (
            reflections.map(([id, item]) => (
              <article key={id} className="reflection-note">
                <header>
                  <span>
                    {catalog.exercises.find((entry) => entry.id === id)
                      ?.title ??
                      catalog.predictions.find((entry) => entry.id === id)
                        ?.title ??
                      topicById.get(id)?.title ?? id}
                  </span>
                  <small>{dateLabel(item.updatedAt)}</small>
                </header>
                {item.needsReview && <Badge tone="warning">需要复习</Badge>}
                {item.error && (
                  <p>
                    <strong>遇见</strong>
                    {item.error}
                  </p>
                )}
                {item.understanding && (
                  <p>
                    <strong>理解</strong>
                    {item.understanding}
                  </p>
                )}
                {item.nextStep && (
                  <p>
                    <strong>下一步</strong>
                    {item.nextStep}
                  </p>
                )}
                <a
                  className="text-link"
                  href={
                    catalog.exercises.some((entry) => entry.id === id)
                      ? labLink(id)
                      : topicById.get(id)?.href ?? `#/practice/${id}`
                  }
                >
                  返回现场 <ArrowUpRight size={14} />
                </a>
              </article>
            ))
          )}
        </aside>
      </div>
    </>
  );
}

// 内置分级提示/Debug/Review 引导，明确标识未接入真实模型服务。
function TutorDialog({
  state,
  change,
  exercise,
  onClose,
}: PageProps & { exercise: Exercise; onClose: () => void }) {
  const [mode, setMode] = useState<"hint" | "debug" | "review">("hint");
  const [error, setError] = useState("");
  const level = state.hints[exercise.id] ?? 0;
  return (
    <Dialog title="课程辅导" onClose={onClose} drawer>
      <div className="tutor-intro">
        <span className="tutor-symbol">
          <Sparkles size={22} />
        </span>
        <div>
          <strong>把下一步，留给你来写。</strong>
          <p>内置课程提示 · 未连接真实 AI 服务</p>
        </div>
      </div>
      <p className="fine-print">
        当前上下文：{exercise.title}。依据仓库教学协作细则，不生成完整实现。
      </p>
      <div className="tabs" role="tablist" aria-label="辅导模式">
        {[
          { id: "hint", label: "分级提示" },
          { id: "debug", label: "Debug 引导" },
          { id: "review", label: "Review 清单" },
        ].map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={mode === item.id}
            onClick={() => setMode(item.id as typeof mode)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {mode === "hint" ? (
        <>
          <div className="hint-ladder">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className={`hint-step ${level >= item ? "unlocked" : ""}`}
              >
                <div className="hint-step-label">
                  <span>L{item}</span>
                  <strong>
                    {["理解问题", "相关知识", "结构思路", "调试线索"][item - 1]}
                  </strong>
                  {level >= item ? <Check size={16} /> : <Circle size={16} />}
                </div>
                {level >= item ? (
                  <Markdown
                    text={courseTutor.hint(exercise.hints, item as HintLevel)}
                    sourcePath={exercise.sourcePath}
                  />
                ) : (
                  <p>先尝试上一级，再决定是否需要更具体的帮助。</p>
                )}
              </div>
            ))}
          </div>
          <button
            className="button primary full-width"
            disabled={level >= 4}
            onClick={() =>
              change((current) => ({
                ...current,
                hints: {
                  ...current.hints,
                  [exercise.id]: Math.min(4, level + 1),
                },
              }))
            }
          >
            {level >= 4
              ? "L1–L4 已全部解锁"
              : `解锁 L${level + 1} · ${["理解问题", "相关知识", "结构思路", "调试线索"][level]}`}
            <ArrowRight size={17} />
          </button>
          <p className="fine-print">
            使用过的提示会记录到复盘页。解锁不会把答案填进编辑器。
          </p>
          {exercise.note && <p className="notice warning">{exercise.note}</p>}
        </>
      ) : mode === "debug" ? (
        <>
          <label className="field-label" htmlFor="debug-error">
            粘贴你的真实错误
          </label>
          <textarea
            id="debug-error"
            className="prediction-input"
            value={error}
            onChange={(event) => setError(event.target.value)}
            placeholder="异常类型、错误消息和自己类名的行号…"
          />
          <ol className="debug-steps">
            {courseTutor.debug(error).map((step, index) => (
              <li key={step}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <p>{step}</p>
              </li>
            ))}
          </ol>
          <p className="fine-print">
            按常见错误关键词提供本地排查建议。日志只用于本次提示，不会上传。
          </p>
        </>
      ) : (
        <>
          <p>
            按当前 Stage
            的能力逐层自查。每个结论记录文件、行号和一句自己的解释。
          </p>
          <div className="review-checklist">
            {courseTutor.review().map((item) => (
              <div key={item.priority}>
                <Badge>{item.priority}</Badge>
                <div>
                  <h3>{item.label}</h3>
                  <p>{item.prompt}</p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      <a
        className="text-link"
        href="#/document/teaching-rules"
        onClick={onClose}
      >
        教学行为依据 <ArrowUpRight size={15} />
      </a>
    </Dialog>
  );
}

// 备份导出、校验、合并与替换入口；替换前强制导出当前快照以防误删本地记录。
function DataDialog({
  state,
  onClose,
  onImport,
  notify,
}: {
  state: LearningState;
  onClose: () => void;
  onImport: (state: LearningState) => void;
  notify: (message: string) => void;
}) {
  const [incoming, setIncoming] = useState<LearningState | null>(null);
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const readFile = async (file?: File) => {
    if (!file) return;
    try {
      setIncoming(await readBackupFile(file));
      setError("");
    } catch (err) {
      setIncoming(null);
      setError(String(err));
    } finally {
      if (input.current) input.current.value = "";
    }
  };
  const doImport = () => {
    if (!incoming) return;
    try {
      const next = mode === "merge" ? mergeBackup(state, incoming) : incoming;
      if (mode === "replace")
        download(
          `javaroadmap-before-restore-${Date.now()}.backup.json`,
          exportBackup(state),
        );
      onImport({ ...next, updatedAt: timestamp() });
      onClose();
    } catch (err) {
      setError(String(err));
    }
  };
  const conflicts = incoming
    ? Object.keys(incoming.drafts).filter(
        (id) =>
          state.drafts[id] &&
          state.drafts[id].code !== incoming.drafts[id].code,
      ).length
    : 0;
  return (
    <Dialog title="学习数据与备份" onClose={onClose}>
      <div className="data-intro">
        <FileJson size={30} />
        <p>
          数据只保存在此浏览器。Windows 与 Mac
          通过文件导出、导入恢复；没有自动云同步。
        </p>
      </div>
      <div className="backup-summary">
        <span>
          数据格式 <b>v1</b>
        </span>
        <span>
          代码草稿 <b>{Object.keys(state.drafts).length}</b>
        </span>
        <span>
          实测记录 <b>{state.evidence.length}</b>
        </span>
      </div>
      <div className="backup-actions">
        <button
          className="button primary"
          onClick={() => {
            try {
              download(
                `javaroadmap-${new Date().toISOString().slice(0, 10)}.backup.json`,
                exportBackup(state),
              );
              notify("已导出学习记录，文件包含你的源码和复盘，请妥善保存。");
            } catch (err) {
              setError(String(err));
            }
          }}
        >
          <ArrowDownToLine size={17} />
          导出完整备份
        </button>
        <button
          className="button secondary"
          onClick={() => input.current?.click()}
        >
          <Upload size={17} />
          选择备份文件
        </button>
        <input
          type="file"
          hidden
          ref={input}
          accept="application/json,.json"
          aria-label="选择学习备份文件"
          onChange={(event) => {
            void readFile(event.target.files?.[0]);
          }}
        />
      </div>
      {incoming && (
        <div className="import-preview">
          <h3>先核对，再恢复</h3>
          <p>
            备份时间：{dateLabel(incoming.updatedAt)} ·{" "}
            {Object.keys(incoming.drafts).length} 份草稿 ·{" "}
            {incoming.evidence.length} 份实测记录。
          </p>
          <label className="radio-card">
            <input
              type="radio"
              name="import-mode"
              checked={mode === "merge"}
              onChange={() => setMode("merge")}
            />
            <span>
              <strong>合并记录</strong>
              <small>
                相同草稿保留时间较新的版本；提示保留最高等级，验证记录按 ID
                去重。
              </small>
            </span>
          </label>
          <label className="radio-card">
            <input
              type="radio"
              name="import-mode"
              checked={mode === "replace"}
              onChange={() => setMode("replace")}
            />
            <span>
              <strong>替换当前记录</strong>
              <small>先下载当前记录备份，再用导入内容整体恢复。</small>
            </span>
          </label>
          {conflicts > 0 && (
            <p className="notice warning">
              有 {conflicts}{" "}
              份同名草稿内容不同。合并将保留较新版本；先导出完整备份可保留两份原始记录。
            </p>
          )}
          <button className="button primary full-width" onClick={doImport}>
            {mode === "merge" ? "确认合并学习记录" : "备份并确认替换记录"}
          </button>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <p className="fine-print">
        备份经过版本、字段、大小和结果一致性校验。损坏或不兼容的备份不会导入；此操作不会改写仓库学习进度。隐私模式与清理站点数据可能删除本地记录。
      </p>
    </Dialog>
  );
}

// 只按 catalog 登记的 URL 懒加载参考；查看会留痕但不替换草稿、不计为练习完成。
function ReferenceDialog({
  path,
  change,
  onClose,
}: {
  path: string;
  change: Change;
  onClose: () => void;
}) {
  const [resource, setResource] = useState<{
    content: string;
    language: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const unlock = async () => {
    setError("");
    setLoading(true);
    try {
      const reference = catalog.references.find(
        (item) => item.sourcePath === path,
      );
      if (!reference) throw new Error("参考资源不在当前内容清单中。");
      const response = await fetch(
        `${import.meta.env.BASE_URL}${reference.url}`,
      );
      if (!response.ok)
        throw new Error(`参考资源读取失败 (${response.status})`);
      const data: unknown = await response.json();
      if (
        !data ||
        typeof data !== "object" ||
        !("sourcePath" in data) ||
        data.sourcePath !== path ||
        !("content" in data) ||
        typeof data.content !== "string" ||
        !("language" in data) ||
        typeof data.language !== "string"
      )
        throw new Error("参考资源格式错误。");
      setResource({ content: data.content, language: data.language });
      change((current) => {
        const views = { ...current.referenceViews };
        const stamp = timestamp();
        catalog.exercises
          .filter((item) => item.referencePaths.includes(path))
          .forEach((item) => {
            views[item.id] = stamp;
          });
        catalog.modifications
          .filter((item) => item.referencePaths.includes(path))
          .forEach((item) => {
            views[item.id] = stamp;
          });
        if (path.endsWith("/MenuDemoApp.java")) views.menu = stamp;
        if (path.endsWith("/SimpleCalculatorApp.java"))
          views.calculator = stamp;
        catalog.predictions
          .filter((item) => item.answerPath === path)
          .forEach((item) => {
            views[item.id] = stamp;
          });
        return { ...current, referenceViews: views };
      });
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };
  return (
    <Dialog
      title={resource ? "参考实现 · 已主动解锁" : "先保留自己的尝试"}
      onClose={onClose}
    >
      <p className="source-path">{path}</p>
      {!resource ? (
        <>
          <p>
            这是参考答案，不会写入你的草稿。查看会单独记录，也不会被计为独立完成。
          </p>
          <p>先想一想：你已经尝试了哪一部分？接下来准备比较哪个差异？</p>
          <button
            className="button primary"
            onClick={() => {
              void unlock();
            }}
            disabled={loading}
          >
            {loading ? "正在读取…" : "我确认查看参考答案"}
            <ArrowRight size={17} />
          </button>
        </>
      ) : resource.language === "java" ? (
        <Code code={resource.content} />
      ) : (
        <Markdown text={resource.content} sourcePath={path} />
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
