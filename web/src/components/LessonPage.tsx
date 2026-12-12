import { useState, useRef, useEffect } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Check, CheckCheck,
  ChevronDown, FileCode2, List, PanelLeft, Sparkles,
} from "lucide-react";
import { catalog } from "../catalog";
import type { Lesson, Exercise } from "../content-types";
import { Markdown, Code } from "./Markdown";
import { LessonRunInstructions } from "./LessonRunInstructions";
import { OnJavaCard } from "./OnJavaCard";
import { extractH2Sections } from "../slug-heading";
import { lessonLink, labLink, timestamp, type PageProps } from "./PageParts";
import "./lesson-reader.css";

// 课程阅读页；进入时恢复一次进度，滚动防抖写回，提示与参考查看分别留痕。
export function LessonPage({
  state,
  change,
  lesson,
  openCode,
  onTutor,
  onReference,
}: PageProps & {
  lesson: Lesson;
  openCode?: boolean;
  onTutor: (context: Exercise | Lesson) => void;
  onReference: (path: string) => void;
}) {
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const followedOutline = useRef(false);
  const storedPosition = useRef(state.lessons[lesson.id]?.position ?? 0);
  useEffect(() => {
    change((current) => ({ ...current, lastLessonId: lesson.id }));
    let timer: ReturnType<typeof setTimeout>;
    // 路由负责初次置顶。若用户已滚动或跳转到小节，延迟的恢复动作不能把页面拉回原位。
    let restorePending = storedPosition.current > 0;
    const restore = setTimeout(() => {
      if (restorePending && !followedOutline.current && window.scrollY === 0) {
        const height = document.documentElement.scrollHeight - innerHeight;
        window.scrollTo(0, storedPosition.current * Math.max(0, height));
      }
      restorePending = false;
    }, 100);
    const handle = () => {
      if (restorePending && window.scrollY === 0) return;
      restorePending = false;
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
  const stage = catalog.stages.find((item) => item.id === lesson.stageId);
  const module = stage?.modules?.find((item) => item.id === lesson.moduleId);
  const progress = state.lessons[lesson.id];
  const position = Math.round((progress?.position ?? 0) * 100);
  const practiceIndex = lesson.steps.findIndex((step) =>
    /^(?:预测|修改|独立练习|项目迁移|动手|验证|学习验收)/.test(step.label),
  );
  const split = practiceIndex < 0 ? Math.min(3, lesson.steps.length) : practiceIndex;
  const introduction = lesson.steps.slice(0, split);
  const activities = lesson.steps.slice(split);
  const exercises = lesson.exerciseIds.flatMap((id) => catalog.exercises.filter((item) => item.id === id));
  const practiceLinks = [
    ...lesson.predictionIds.flatMap((id) => catalog.predictions
      .filter((item) => item.id === id)
      .map((item) => ({ label: "预测", title: item.title, href: `#/practice/${id}` }))),
    ...catalog.modifications.filter((item) => item.lessonIds.includes(lesson.id))
      .map((item) => ({ label: "修改", title: item.title, href: `#/practice/${item.id}` })),
    ...exercises.map((item) => ({ label: "编程", title: item.title, href: labLink(item.id) })),
  ];
  const related = lesson.relatedLessonIds.flatMap((id) => catalog.lessons.filter((item) => item.id === id));
  const hasPractice = activities.length > 0 || practiceLinks.length > 0;
  const sections: { id: string; text: string; headingIndex?: number }[] = [
    ...(lesson.markdown ? extractH2Sections(lesson.markdown).map((item, headingIndex) => ({ ...item, headingIndex }))
      : introduction.map((step, i) => ({ id: `step-${i}`, text: step.label }))),
    { id: "minimal-code", text: "源码与运行" },
    ...(hasPractice ? [{ id: "lesson-practice", text: "动手练习" }] : []),
  ];

  function jumpTo(id: string, headingIndex?: number) {
    followedOutline.current = true;
    setOutlineOpen(false);
    requestAnimationFrame(() => {
      // 公式与富文本标题的渲染文本可能和 Markdown 源标记不同。
      const target = headingIndex === undefined ? document.getElementById(id)
        : bodyRef.current?.querySelectorAll("h2")[headingIndex];
      if (!target) return;
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    });
  }

  useEffect(() => {
    if (openCode) jumpTo("minimal-code");
  }, [openCode, lesson.id]);

  function toggleRead() {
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
  }

  function steps(items: Lesson["steps"], start: number, nested = false) {
    const Heading = nested ? "h3" : "h2";
    return items.map((step, i) => (
      <section className="reader-step" id={`step-${start + i}`} key={step.label}>
        <Heading>{step.label}</Heading>
        <Markdown text={step.body} sourcePath={lesson.sourcePath} onReference={onReference} />
      </section>
    ));
  }

  return (
    <>
      <div className="lesson-toolbar">
        <button className="button subtle small" aria-expanded={chaptersOpen}
          aria-controls="all-lesson-chapters" onClick={() => setChaptersOpen(!chaptersOpen)}>
          <PanelLeft size={16} />课程目录
        </button>
        <button className="button subtle small" onClick={() => onTutor(exercises[0] ?? lesson)}>
          <Sparkles size={16} />课程辅导
        </button>
      </div>
      {chaptersOpen && (
        <nav className="chapter-picker" id="all-lesson-chapters" aria-label="全部课程">
          {catalog.stages.map((item) => {
            const lessons = catalog.lessons.filter((entry) => entry.stageId === item.id);
            if (!lessons.length) return null;
            return (
              <details className="reader-stage" key={item.id} open={item.id === lesson.stageId}>
                <summary>Stage {item.id} · {item.title}<small>{lessons.length} 节</small><ChevronDown size={15} /></summary>
                {item.modules?.map((group) => {
                  const entries = lessons.filter((entry) => entry.moduleId === group.id);
                  if (!entries.length) return null;
                  return (
                    <section className="picker-module" key={group.id}>
                      <h2>{group.title}</h2>
                      {entries.map((entry) => (
                        <a key={entry.id} className={entry.id === lesson.id ? "active" : undefined}
                          aria-current={entry.id === lesson.id ? "page" : undefined} href={lessonLink(entry.id)}>
                          <span>{entry.title}</span>
                          {state.lessons[entry.id]?.read && <Check size={15} aria-label="已阅读" />}
                        </a>
                      ))}
                    </section>
                  );
                })}
              </details>
            );
          })}
        </nav>
      )}
      <div className="lesson-layout">
        <header className="lesson-heading">
          <div className="reader-location">Stage {lesson.stageId} · {module?.title ?? stage?.title}</div>
          <h1 id="lesson-title">{lesson.title}</h1>
          {lesson.summary && <p>{lesson.summary}</p>}
          <div className="reader-progress"><span>阅读位置 {position}%</span>{progress?.read && <span><Check size={14} />已阅读</span>}</div>
          <div className="reading-track" aria-hidden="true"><span style={{ width: `${position}%` }} /></div>
        </header>
        <aside className="lesson-margin">
          <div className="margin-sticky">
            <div className="reader-outline-label">本页目录</div>
            <button className="reader-outline-toggle" aria-expanded={outlineOpen} aria-controls="lesson-outline"
              onClick={() => setOutlineOpen(!outlineOpen)}>
              <List size={16} />本页目录<ChevronDown size={16} />
            </button>
            <nav id="lesson-outline" aria-label="本页目录" className={`margin-toc${outlineOpen ? " is-open" : ""}`}>
              {sections.map((section) => (
                <button key={section.id} onClick={() => jumpTo(section.id, section.headingIndex)}>{section.text.replace(/\$([^$]+)\$/g, "$1")}</button>
              ))}
            </nav>
          </div>
        </aside>
        <article className="lesson-article" aria-labelledby="lesson-title">
          {lesson.markdown ? (
            <>
              {introduction.length > 0 && (
                <details className="reader-note">
                  <summary>{introduction.length === 1 ? introduction[0].label : "课前导读"}<ChevronDown size={16} /></summary>
                  {introduction.length === 1
                    ? <Markdown text={introduction[0].body} sourcePath={lesson.sourcePath} onReference={onReference} />
                    : steps(introduction, 0, true)}
                </details>
              )}
              <div className="lesson-deep-prose" ref={bodyRef}>
                <Markdown text={lesson.markdown} sourcePath={lesson.sourcePath} onReference={onReference} />
              </div>
            </>
          ) : steps(introduction, 0)}
          <LessonSources lesson={lesson} />
          {hasPractice && (
            <section className="reader-section" id="lesson-practice">
              <h2>动手练习</h2>
              {lesson.markdown && activities.length > 0 ? (
                <details className="reader-note">
                  <summary>配套练习指引<ChevronDown size={16} /></summary>
                  {steps(activities, split, true)}
                </details>
              ) : steps(activities, split, true)}
              {practiceLinks.length > 0 && (
                <ul className="reader-practice-links">
                  {practiceLinks.map((item) => (
                    <li key={item.href}><a href={item.href}>
                      <span>{item.title.replaceAll("`", "")}</span><small>{item.label}</small><ArrowRight size={16} />
                    </a></li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <div className="reader-resources">
            <OnJavaCard lessonId={lesson.id} />
            <details className="reader-note">
              <summary><BookOpen size={16} />相关学习<ChevronDown size={16} /></summary>
              {related.map((item) => (
                <a key={item.id} href={lessonLink(item.id)}>{item.title}<ArrowUpRight size={14} /></a>
              ))}
              <a href={`#/document/ai-learning/${lesson.stageId}`}>判断 AI 的建议是否可靠<ArrowUpRight size={14} /></a>
            </details>
          </div>
          <button className={`button ${progress?.read ? "secondary" : "primary"}`} onClick={toggleRead}>
            {progress?.read ? <CheckCheck size={18} /> : <Check size={18} />}
            {progress?.read ? "已标记阅读 · 点击撤销" : "标记为已阅读"}
          </button>
          <nav className="lesson-pagination" aria-label="前后课程">
            <a href={index > 0 ? lessonLink(catalog.lessons[index - 1].id) : "#/document/stage01-guide"}>
              <ArrowLeft size={17} /><span><small>{index > 0 ? "上一节" : "开始之前"}</small>
                {index > 0 ? catalog.lessons[index - 1].title : "Stage 01 学习说明"}</span>
            </a>
            {index < catalog.lessons.length - 1 && (
              <a href={lessonLink(catalog.lessons[index + 1].id)}>
                <span><small>下一节</small>{catalog.lessons[index + 1].title}</span><ArrowRight size={17} />
              </a>
            )}
          </nav>
        </article>
      </div>
    </>
  );
}

// 一个工程有多节课时，先呈现本节实际讨论的文件；运行入口仍来自 catalog。
const lessonFocus: Record<string, string> = {
  "s06-maven-basics": "pom.xml",
  "s06-junit-testing": "InMemoryStudentRepositoryTest.java",
  "s06-rest-crud": "StudentApiController.java",
  "s06-validation-errors": "ApiExceptionHandler.java",
  "s06-mybatis-mapper": "StudentMapper.xml",
};

type SourceFile = { path: string; code: string };

function FileSource({ file, moduleFile, initialOpen = false, label }: {
  file: SourceFile; moduleFile: boolean; initialOpen?: boolean; label?: string;
}) {
  const name = file.path.split("/").at(-1);
  return (
    <details className={`reader-file ${moduleFile ? "module-file" : "lesson-code"}`} open={initialOpen}>
      <summary><FileCode2 size={16} /><span>{name}</span>{label && <small>{label}</small>}<ChevronDown size={16} /></summary>
      <Code code={file.code} language={file.path.endsWith(".java") ? "java" : "text"} />
      <details className="reader-path"><summary>文件路径 <ChevronDown size={14} /></summary>
        <p className="source-path">{file.path}</p>
      </details>
    </details>
  );
}

function LessonSources({ lesson }: { lesson: Lesson }) {
  const modules = lesson.moduleFiles ?? [];
  const all = [...lesson.codeFiles, ...modules];
  const focusName = lessonFocus[lesson.id];
  const focus = all.find((file) => focusName && file.path.endsWith(`/${focusName}`))
    ?? all.find((file) => file.path === lesson.codePath)
    ?? { path: lesson.codePath, code: lesson.code };
  const focusIsModule = modules.some((file) => file.path === focus.path);
  const others = all.filter((file) => file.path !== focus.path);

  return (
    <section className="reader-section" id="minimal-code">
      <h2>源码与运行</h2>
      <div className={focusIsModule ? "module-sources" : undefined}>
        <FileSource file={focus} moduleFile={focusIsModule} initialOpen
          label={lesson.kind === "deep-dive" ? "教学示例" : undefined} />
      </div>
      {others.length > 0 && (
        <details className="reader-note reader-other-files">
          <summary>其他源码与配置 <small>{others.length} 个文件</small><ChevronDown size={16} /></summary>
          {others.map((file) => {
            const isModule = modules.some((item) => item.path === file.path);
            return <div key={file.path} className={isModule ? "module-sources" : undefined}>
              <FileSource file={file} moduleFile={isModule} />
            </div>;
          })}
        </details>
      )}
      <LessonRunInstructions lesson={lesson} />
    </section>
  );
}
