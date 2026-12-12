import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Binary,
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  Circle,
  CircleAlert,
  Clipboard,
  Code2,
  FileCode2,
  FileJson,
  FolderOpen,
  HelpCircle,
  Home,
  Laptop,
  ListTree,
  Menu,
  Moon,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  X,
} from "lucide-react";
import { catalog } from "./catalog";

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
import { LazyDocumentBody } from "./components/LazyDocumentBody";
import { Dialog, handleTabKeys } from "./components/Dialog";
import { CodeEditor } from "./components/CodeEditor";
import { SearchDialog } from "./components/SearchDialog";
import { Workbench } from "./components/Workbench";
import { RoadmapPage } from "./components/RoadmapPage";
import { TopicView } from "./components/TopicView";
import { BrandLogo } from "./components/BrandLogo";
import { StudioPage } from "./components/StudioPage";
import { studioTasks } from "./components/StudioDeck";
import { SidebarNavigation } from "./components/SidebarNavigation";

import { ReviewPage } from "./components/ReviewPage";
import { LessonPage } from "./components/LessonPage";
import { Badge, Eyebrow, SectionTitle, lessonLink, labLink, timestamp, dateLabel, type PageProps, type Change } from "./components/PageParts";

type Route = { page: string; id: string; subId?: string; openCheck?: boolean };
// 全站按哈希路由；页面只呈现合法快照中的证据，不据此判定学习者已经掌握。
// timestamp / *Link / dateLabel / Eyebrow / Badge / SectionTitle 是无副作用的展示辅助。
// 触发浏览器下载并在点击结束后延迟释放 Blob URL，避免过早撤销导致下载被取消。
function download(name: string, text: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const pageTitles: Record<string, string> = {
  home: "学习工作台", roadmap: "学习路线", lesson: "Java 主线",
  topics: "专题学习", topic: "专题课程", studio: "训练工坊",
  practice: "预测与修改", lab: "编程实验室", review: "学习记录", document: "学习资料",
};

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

// 根组件：载入 IndexedDB 快照后，变更经 change 统一打时间戳，
// 输入防抖 180ms，导入直接排队写入。加载失败时保留页面内容供导出。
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
  const restoring = useRef(false);
  const loadedSnapshot = useRef<LearningState | null>(null);
  const dark =
    state.theme === "dark" || (state.theme === "system" && systemDark);
  // 与内容同步更新提示，避免新画面短暂沿用上一份快照的“已保存”。
  const beginChange = (writable: boolean) => {
    sequence.current += 1;
    setSaveStatus(writable ? "正在保存" : "尚未保存");
  };
  const change: Change = (recipe) => {
    beginChange(canSave);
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
    const current = sequence.current;
    const save = () => {
      saveState(state)
        .then(() => {
          if (sequence.current !== current) return;
          setSaveStatus("已保存到此浏览器");
          if (restoring.current) {
            restoring.current = false;
            setToast("学习记录已恢复并保存到此浏览器。");
          }
        })
        .catch((error: unknown) => {
          restoring.current = false;
          setStorageError(String(error));
          setSaveStatus("保存失败");
          setCanSave(false);
        });
    };
    if (restoring.current) {
      save();
      return;
    }
    const timer = setTimeout(save, 180);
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
    const name = route.page === "lesson" ? catalog.lessons.find((item) => item.id === route.id)?.title
      : route.page === "topic" ? catalog.topics.find((item) => item.id === route.id)
        ?.modules.flatMap((module) => module.lessons).find((item) => item.id === route.subId)?.title
      : route.page === "document" ? catalog.documents.find((item) => item.id === route.id)?.title
      : undefined;
    document.title = `${name ?? pageTitles[route.page] ?? "页面未找到"} · JavaRoadmap Lab`;
  }, [route.page, route.id, route.subId]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  const props: PageProps = { state, change, notify: setToast };
  const currentExercise = catalog.exercises.find((item) => item.id === route.id);
  const studioTask = studioTasks.find(({ id }) => id === (route.id || "scores"));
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
  else if (route.page === "home") content = <Workbench state={state} />;
  else if (route.page === "roadmap") content = <RoadmapPage stageId={route.id} />;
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
        openCode={route.subId === "code"}
        lesson={catalog.lessons.find((item) => item.id === route.id)!}
        onTutor={setTutor}
        onReference={setReference}
      />
    );
  else if (route.page === "studio" && studioTask)
    content = (
      <StudioPage
        key={studioTask.id}
        {...props}
        task={studioTask}
        dark={dark}
        download={download}
        reflection={<ReflectionForm {...props} id={`studio.${studioTask.id}`} />}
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
    content = <ReviewPage state={state} />;
  else if (
    route.page === "document" &&
    catalog.documents.some((item) => item.id === route.id)
  ) {
    const doc = catalog.documents.find((item) => item.id === route.id)!;
    content = (
      <article className="document-page">
        <h1>{doc.title}</h1>
        {doc.id === "ai-learning" && (
          <LearningCheck key={route.subId} initialStage={route.subId} />
        )}
        <LazyDocumentBody
          documentId={doc.id}
          sourcePath={doc.sourcePath}
          onReference={setReference}
        />
        <p className="source-path">{doc.sourcePath}</p>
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
        />
        <footer className="rail-footer sidebar-foot">
          <div className="rail-bottom">
            <button
              className="desk-theme"
              aria-label={dark ? "切换到浅色主题" : "切换到深色主题"}
              onClick={() =>
                change((current) => ({
                  ...current,
                  theme: dark ? "light" : "dark",
                }))
              }
            >
              {dark ? <><Sun size={17} />浅色模式</> : <><Moon size={17} />深色模式</>}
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
              <strong>{pageTitles[route.page] ?? "学习空间"}</strong>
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
              <span>搜索课程与资料</span>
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
              (route.page === "lab" || route.page === "practice" || route.page === "studio"));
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
            beginChange(true);
            restoring.current = true;
            setToast("");
            setState(incoming);
            setStorageError("");
            setCanSave(true);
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
      <div className="drill-controls">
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
        <label className="drill-select">
          <ListTree size={17} /> 换题 <ChevronDown size={14} />
          <select
            aria-label={tab === "predict" ? "预测题选择" : "修改题选择"}
            value={tab === "predict" ? selected : modification}
            onChange={(event) => props.onSelect(event.target.value)}
          >
            {(tab === "predict" ? catalog.predictions : catalog.modifications).map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.id} · {entry.title}{props.state.predictions[entry.id]?.correct ? " ✓" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="drill-content">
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
              <h1><span aria-hidden="true">{item.id}</span>{item.title}</h1>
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
      <h1><span aria-hidden="true">{prediction.id}</span>{prediction.title}</h1>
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
      <div className="drill-lab-heading">
        <h1>{exercise.title}</h1>
        <label className="drill-select">
          <ListTree size={17} /> 换题 <ChevronDown size={14} />
          <select aria-label="切换编程题" value={exercise.id}
            onChange={(event) => { location.hash = labLink(event.target.value); }}>
            {catalog.exercises.map((item, index) => (
              <option value={item.id} key={item.id}>
                {String(index + 1).padStart(2, "0")} · {item.title}{state.drafts[item.id] ? " · 有草稿" : ""}
              </option>
            ))}
          </select>
        </label>
        <button
          className="button secondary"
          onClick={() => onTutor(exercise)}
        >
          <Sparkles size={17} />
          课程辅导
        </button>
      </div>
      {studioTasks.some(({ id }) => id === exercise.id) && (
        <a className="st-lab-link" href={`#/studio/${exercise.id}`}>
          <Code2 size={18} /> 在训练工坊批量测试
          <small>使用标准输入，草稿独立保存</small>
          <ArrowUpRight size={16} />
        </a>
      )}
      <div className="lab-workspace">
        <section className="problem-pane">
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
          {exercise.lessonIds.length > 0 && (
            <details className="lab-lessons">
              <summary>相关课程 <ChevronDown size={16} /></summary>
              <div className="problem-links">
                {exercise.lessonIds.map((id) => (
                  <a href={lessonLink(id)} key={id}>
                    <BookOpen size={15} />
                    {catalog.lessons.find((item) => item.id === id)?.title}
                    <ArrowUpRight size={14} />
                  </a>
                ))}
              </div>
            </details>
          )}
          <details className="reference-access">
            <summary>
              查看参考实现 <ChevronDown size={16} />
            </summary>
            <p className="fine-print">
              查看会留记录，草稿保持原样。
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
        title="练习复盘"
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
