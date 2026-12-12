import { describe, expect, it } from "vitest";
import { sidebarNavigation } from "./components/SidebarNavigation";
import { catalog } from "./catalog";

const navigation = (page: string, id = "", subId = "") => sidebarNavigation({ page, id, subId }, {});
type Navigation = ReturnType<typeof sidebarNavigation>;
const expanded = (nav: Navigation) => nav.groups.filter((group) => group.open).map((group) => group.label);
const active = (nav: Navigation) => [...nav.primary, ...nav.groups.flatMap((group) => group.items)]
  .filter((link) => link.href === nav.href);

describe("学习导航", () => {
  it("首页有七个固定入口，三个目录收起，链接均不重复", () => {
    const nav = navigation("home");
    expect(nav.primary.map((item) => item.label)).toEqual([
      "学习工作台", "学习路线", "专题学习", "训练工坊", "编程实验室", "预测与修改", "学习记录",
    ]);
    expect(nav.groups.map((item) => item.label)).toEqual(["Java 主线", "专题课程", "学习资料"]);
    expect(expanded(nav)).toEqual([]);
    expect(active(nav).map((item) => item.label)).toEqual(["学习工作台"]);
    const hrefs = [...nav.primary, ...nav.groups.flatMap((group) => group.items)].map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("路线页列出有课的阶段，课程页只列出当前阶段，保留阅读状态", () => {
    const route = navigation("roadmap");
    expect(expanded(route)).toEqual([]);
    const stageCount = new Set(catalog.lessons.map((lesson) => lesson.stageId)).size;
    expect(route.groups[0].items).toHaveLength(stageCount);
    expect(active(route).map((item) => item.label)).toEqual(["学习路线"]);
    for (const lesson of catalog.lessons) {
      const nav = sidebarNavigation({ page: "lesson", id: lesson.id }, {
        [lesson.id]: { read: true, updatedAt: "2026-01-01T00:00:00Z", position: 1 },
      });
      expect(expanded(nav)).toEqual(["Java 主线"]);
      expect(nav.groups[0].items.map((item) => item.href)).toEqual(catalog.lessons
        .filter((item) => item.stageId === lesson.stageId).map((item) => `#/lesson/${item.id}`));
      expect(active(nav)).toMatchObject([{ label: lesson.title, read: true }]);
    }
  });

  it("各练习和记录深链接只选中主入口，不展开其他分组", () => {
    for (const [page, id, label] of [
      ["studio", "calculator", "训练工坊"], ["lab", "s03-delete-student", "编程实验室"],
      ["practice", "A3-modified", "预测与修改"], ["review", "", "学习记录"],
    ]) {
      const nav = navigation(page, id);
      expect(active(nav).map((item) => item.label)).toEqual([label]);
      expect(expanded(nav)).toEqual([]);
    }
  });

  it("专题首页、专题课及自测深链接只保留一个当前入口", () => {
    const hub = navigation("topics");
    expect(active(hub).map((item) => item.label)).toEqual(["专题学习"]);
    expect(expanded(hub)).toEqual([]);
    for (const topic of catalog.topics) {
      const published = topic.modules.flatMap((m) => m.lessons).filter((lesson) => lesson.status === "published");
      const first = published[0];
      expect(hub.groups[1].items.some((leaf) => leaf.href === `#/topic/${topic.id}/${first.id}`)).toBe(true);
      for (const lesson of published) {
        const nav = sidebarNavigation({ page: "topic", id: topic.id, subId: lesson.id, openCheck: true }, {});
        expect(active(nav)).toHaveLength(1);
        expect(active(nav)[0].href).toBe(`#/topic/${topic.id}/${lesson.id}/check`);
        expect(expanded(nav)).toEqual(["专题课程"]);
      }
    }
  });

  it("教材页只打开对应目录，学习资料包含入门指南和直接打开的其他原文", () => {
    for (const book of catalog.booksIndex) {
      const nav = navigation("topics", "book", book.id);
      expect(active(nav)).toHaveLength(1);
      expect(expanded(nav)).toEqual([book.topicId === "mainline-java" ? "学习资料" : "专题课程"]);
    }
    for (const doc of catalog.documents) {
      const nav = navigation("document", doc.id);
      expect(expanded(nav)).toEqual(["学习资料"]);
      expect(active(nav)).toHaveLength(1);
    }
    expect(active(navigation("document", "stage01-guide"))[0].label).toBe("入门指南");
    expect(active(navigation("document", "ai-learning", "03"))[0].href).toBe("#/document/ai-learning/03");
  });
});
