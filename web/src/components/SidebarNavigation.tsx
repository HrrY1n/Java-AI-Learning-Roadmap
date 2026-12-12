import { useLayoutEffect, useRef } from "react";
import {
  Binary, BookOpen, ChevronRight, Code2, FileText, FolderOpen, GitBranch, GraduationCap,
  HardDrive, Home, Layers3, Lightbulb, ListTree, Network, ShieldCheck, Sparkles, SquareTerminal,
  Wrench, type LucideIcon,
} from "lucide-react";
import { catalog } from "../catalog";
import type { LearningState } from "../lib/learning-store";

type Route = { page: string; id: string; subId?: string; openCheck?: boolean };
type NavLeaf = {
  label: string;
  href: string;
  icon?: LucideIcon;
  hint?: string;
  index?: number;
  read?: boolean;
};
type NavGroup = { label: string; open: boolean; items: NavLeaf[] };

const entries = [
  ["home", "学习工作台", "#/home", Home],
  ["roadmap", "学习路线", "#/roadmap", ListTree],
  ["topics", "专题学习", "#/topics", Binary],
  ["studio", "训练工坊", "#/studio/scores", SquareTerminal],
  ["lab", "编程实验室", "#/lab/scores", Code2],
  ["practice", "预测与修改", "#/practice", Sparkles],
  ["review", "学习记录", "#/review", FolderOpen],
] as const;
const materials = [
  ["stage01-guide", "入门指南", BookOpen],
  ["environment", "环境搭建与排查", Wrench],
  ["ai-learning", "AI 时代学什么", Lightbulb],
  ["execution-plan", "学习执行计划", FileText],
  ["roadmap-source", "课程路线原文", ListTree],
  ["progress-source", "公开阶段基线", ShieldCheck],
  ["teaching-rules", "教学协作细则", FileText],
] as const;
const subjects: Record<string, [string, LucideIcon]> = {
  "topic-algo": ["Hello 算法", Binary],
  "topic-git": ["Pro Git", GitBranch],
  "topic-csapp": ["计算机系统要素", Layers3],
  "topic-ostep": ["操作系统导论", HardDrive],
  "topic-network": ["计算机网络", Network],
};

function routeHref(route: Route) {
  const path = [route.page, route.id, route.subId].filter((part): part is string => !!part).map(encodeURIComponent).join("/");
  return `#/${path}${route.openCheck ? "/check" : ""}`;
}

// 每组只为当前页面保留一个确切的目标，深链接和手动展开共用同一份课程目录。
export function sidebarNavigation(route: Route, read: LearningState["lessons"]) {
  const href = routeHref(route);
  const isTopicPage = route.page === "topic" || route.page === "topics";
  const selectedBook = isTopicPage && route.id === "book" ? catalog.booksIndex.find((book) => book.id === route.subId) : undefined;
  const currentTopic = selectedBook?.topicId ?? (isTopicPage ? route.id : "");
  const mainlineBook = catalog.booksIndex.find((book) => book.topicId === "mainline-java");
  const showBookMaterial = !!selectedBook && selectedBook.id === mainlineBook?.id;
  const lesson = route.page === "lesson" ? catalog.lessons.find((item) => item.id === route.id) : undefined;
  const primary = entries.map(([page, label, baseHref, icon]) => {
    const current = page === "topics" ? (isTopicPage && !currentTopic) : route.page === page;
    return { label, href: current ? href : baseHref, icon };
  });

  const mainline: NavLeaf[] = lesson
    ? catalog.lessons.filter((item) => item.stageId === lesson.stageId).map((item, index) => ({
      label: item.title, href: item.id === lesson.id ? href : `#/lesson/${item.id}`, index: index + 1, read: !!read[item.id]?.read,
    }))
    : catalog.stages.flatMap((stage) => {
      const lessons = catalog.lessons.filter((item) => item.stageId === stage.id);
      return lessons.length ? [{
        label: `Stage ${stage.id} · ${stage.title}`, href: `#/lesson/${lessons[0].id}`,
        icon: GraduationCap, hint: `${lessons.length} 课`,
      }] : [];
    });

  const topics: NavLeaf[] = catalog.topics.map((topic) => {
    const published = topic.modules.flatMap((group) => group.lessons.filter((item) => item.status === "published"));
    const [label, icon] = subjects[topic.id] ?? [topic.title, BookOpen];
    const first = published[0];
    const start = first ? `#/topic/${topic.id}/${first.id}` : `#/topic/${topic.id}`;
    return { label, icon, hint: `${published.length} 节`, href: currentTopic === topic.id ? href : start };
  });

  const resources: NavLeaf[] = materials.map(([id, label, icon]) => ({
    label, icon, href: route.page === "document" && route.id === id ? href : `#/document/${id}`,
  }));
  if (mainlineBook) resources.push({
    label: "On Java 8 延伸", icon: BookOpen,
    href: showBookMaterial ? href : `#/topics/book/${mainlineBook.id}`,
  });
  // 搜索或正文可直接打开更多资料，只在阅读它时将原文加入菜单。
  if (route.page === "document" && !resources.some((item) => item.href === href)) {
    const doc = catalog.documents.find((item) => item.id === route.id);
    if (doc) resources.push({ label: doc.title, href, icon: FileText });
  }

  const groups: NavGroup[] = [
    { label: "Java 主线", open: !!lesson, items: mainline },
    { label: "专题课程", open: !!currentTopic && !showBookMaterial, items: topics },
    { label: "学习资料", open: route.page === "document" || showBookMaterial, items: resources },
  ];
  return { href, primary, groups };
}

function NavItem({ item, current, nested, close }: {
  item: NavLeaf; current: string; nested?: boolean; close?: () => void;
}) {
  const Icon = item.icon;
  const active = item.href === current;
  return <a className={`nav-item${nested ? " nav-item-nested" : ""}${active ? " active" : ""}`}
    href={item.href} aria-current={active ? "page" : undefined} onClick={close}>
    {Icon ? <Icon size={17} className="nav-item-icon" aria-hidden="true" /> :
      <span className="nav-item-index" aria-hidden="true">{String(item.index).padStart(2, "0")}</span>}
    <span className="nav-item-label">{item.label}</span>
    {item.read && <span className="nav-item-read" aria-label="已阅读">✓</span>}
    {item.hint && <span className="nav-item-hint">{item.hint}</span>}
  </a>;
}

export function SidebarNavigation({ route, state, close, compact = false }: {
  route: Route; state: LearningState; close?: () => void; compact?: boolean;
}) {
  const { href, primary, groups } = sidebarNavigation(route, state.lessons);
  const scroll = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      const area = scroll.current;
      const active = area?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!area || !active) return;
      // 只滚动侧栏，保留课程正文的阅读位置和键盘焦点。
      const bounds = area.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      if (item.bottom > bounds.bottom) area.scrollTop += item.bottom - bounds.bottom + 4;
      else if (item.top < bounds.top) area.scrollTop -= bounds.top - item.top + 4;
    });
    return () => cancelAnimationFrame(frame);
  }, [href]);

  return <div className={`nav-shell${compact ? " nav-shell-compact" : ""}`}>
    <nav ref={scroll} className="nav-scroll" aria-label="学习入口导航">
      <div className="nav-group nav-group-static nav-group-divider">
        <div className="nav-group-items">
          {primary.map((item) => <NavItem key={item.label} item={item} current={href} close={close} />)}
        </div>
      </div>
      {groups.map((group) => (
        <div key={group.label} className="nav-group">
          <details key={href} open={group.open} className="nav-group-details">
            <summary><span>{group.label}</span><ChevronRight size={14} className="nav-group-chevron" aria-hidden="true" /></summary>
            <div className="nav-group-items">
              {group.items.map((item) => <NavItem key={item.href} item={item} current={href} nested close={close} />)}
            </div>
          </details>
        </div>
      ))}
    </nav>
  </div>;
}
