import { useEffect, useRef } from "react";
import { ArrowLeft, ArrowUpRight, ChevronDown, ChevronRight } from "lucide-react";
import { catalog } from "../catalog";
import { lessonLink } from "./PageParts";
import "./roadmap.css";

const groups = [
  { title: "语言与思维", ids: ["01", "02", "03", "04"] },
  { title: "后端与工程", ids: ["05", "06", "07", "08", "09"] },
  { title: "Python 与 AI 应用", ids: ["10", "11", "12", "13", "14"] },
];
const courses = new Map(catalog.stages.map((stage) => [
  stage.id, catalog.lessons.filter((lesson) => lesson.stageId === stage.id),
]));

function showOnMobile(element: HTMLElement | null, block: ScrollLogicalPosition) {
  if (!element || !matchMedia("(max-width: 699px)").matches) return;
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block, behavior: "instant" });
}

export function RoadmapPage({ stageId }: { stageId: string }) {
  const linkedStage = catalog.stages.find((item) => item.id === stageId);
  const stage = linkedStage ?? catalog.stages[0];
  const lessons = courses.get(stage.id) ?? [];
  const guide = stage.sourcePath && catalog.documents.find((doc) => doc.sourcePath === stage.sourcePath);
  const detail = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!linkedStage) return;
    // 路由会先将焦点放到主内容，手机深链接在下一帧定位到选中的阶段。
    const frame = requestAnimationFrame(() => showOnMobile(detail.current, "start"));
    return () => cancelAnimationFrame(frame);
  }, [linkedStage]);

  return (
    <div className="course-roadmap">
      <header className="roadmap-heading">
        <div><h1>学习路线</h1><p>{catalog.stages.length} 个阶段 · {catalog.lessons.length} 节课</p></div>
        <a href="#/document/roadmap-source">路线原文<ArrowUpRight size={15} /></a>
      </header>
      <div className="roadmap-layout">
        <nav className="roadmap-stages" aria-label="选择学习阶段">
          {groups.map((group) => (
            <section key={group.title} className="stage-group">
              <h2>{group.title}</h2>
              {catalog.stages.filter((item) => group.ids.includes(item.id)).map((item) => {
                const count = courses.get(item.id)?.length ?? 0;
                const selected = item.id === stage.id;
                return (
                  <a id={`roadmap-stage-${item.id}`} href={`#/roadmap/${item.id}`} key={item.id}
                    className={`stage-row${selected ? " selected" : ""}`}
                    aria-current={selected ? "page" : undefined}
                    onClick={(event) => {
                      if (linkedStage === item && !event.metaKey && !event.ctrlKey &&
                          !event.shiftKey && !event.altKey) {
                        event.preventDefault();
                        showOnMobile(detail.current, "start");
                      }
                    }}>
                    <span className="stage-index">{item.id}</span>
                    <strong>{item.title}</strong>
                    <span className="stage-state">{count ? `${count} 节课` : item.sourcePath ? "仅资料" : "规划中"}</span>
                    <ChevronRight size={15} />
                  </a>
                );
              })}
            </section>
          ))}
        </nav>
        <section key={stage.id} id="stage-detail" ref={detail} tabIndex={-1} className="stage-detail" aria-labelledby="stage-title">
          <div className="roadmap-detail-tools">
            <span>阶段 {stage.id}</span>
            <button className="mobile-stage-back"
              onClick={() => showOnMobile(document.getElementById(`roadmap-stage-${stage.id}`), "center")}>
              <ArrowLeft size={14} />选择其他阶段
            </button>
          </div>
          <h2 id="stage-title">{stage.title}</h2>
          <p className="roadmap-scope">{stage.scope}</p>
          {stage.building && <p className="roadmap-building">本阶段内容仍在持续建设</p>}
          {lessons.length > 0 ? (
            <div className="stage-lesson-links">
              {stage.modules.map((module) => {
                const entries = lessons.filter((lesson) => lesson.moduleId === module.id);
                if (!entries.length) return null;
                return (
                  <section key={module.id}>
                    <h3>{module.title}</h3>
                    <ul>{entries.map((entry) => (
                      <li key={entry.id}>
                        <a href={lessonLink(entry.id)}>{entry.title}<ChevronRight size={14} /></a>
                      </li>
                    ))}</ul>
                  </section>
                );
              })}
            </div>
          ) : <p className="roadmap-empty">{guide ? "本阶段已有资料，网页课程尚未发布。" : "目前只有路线信息，课程尚在规划中。"}</p>}
          <details className="roadmap-notes" key={stage.id} open={lessons.length === 0 && Boolean(guide)}>
            <summary>资料与学习要求<ChevronDown size={16} /></summary>
            <dl>
              {(guide || stage.materialState !== stage.status) && (
                <><dt>阶段资料</dt><dd>
                  {stage.materialState !== stage.status && <span>{stage.materialState}</span>}
                  {guide && <a href={`#/document/${guide.id}`}>查看阶段资料<ArrowUpRight size={14} /></a>}
                </dd></>
              )}
              <dt>前置知识</dt><dd>{stage.prerequisites}</dd>
              <dt>验证成果</dt><dd>{stage.evidence}</dd>
              <dt>公开基线</dt>
              <dd>{stage.status}<a href="#/document/progress-source">查看基线原文<ArrowUpRight size={14} /></a>
                <p className="fine-print">此状态来自公开课程基线。个人记录保存在学习记录页。</p>
              </dd>
            </dl>
          </details>
        </section>
      </div>
    </div>
  );
}
