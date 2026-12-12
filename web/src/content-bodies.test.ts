import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const content = { documents: { guide: "文档正文" }, topics: { intro: { markdown: "课程正文", code: "" } } };
const json = (body: unknown) => Response.json(body);

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe("按需加载课程正文", () => {
  it("请求合并，共享成功结果；页面重新读取时使用缓存", async () => {
    const fetchBody = vi.fn().mockResolvedValue(json(content));
    vi.stubGlobal("fetch", fetchBody);
    const { loadContentBodies } = await import("./content-bodies");
    const first = loadContentBodies();
    expect(loadContentBodies()).toBe(first);
    const result = await first;
    expect(result).toEqual(content);
    expect(await loadContentBodies()).toBe(result);
    expect(fetchBody).toHaveBeenCalledTimes(1);
  });

  it("网络、HTTP、无效 JSON 和残缺资源的失败均可重试", async () => {
    const fetchBody = vi.fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response("bad json"))
      .mockResolvedValueOnce(json({ topics: { bad: { markdown: 1 } }, documents: {} }))
      .mockResolvedValueOnce(json(content));
    vi.stubGlobal("fetch", fetchBody);
    const { loadContentBodies } = await import("./content-bodies");
    for (let attempt = 0; attempt < 4; attempt++) {
      await expect(loadContentBodies()).rejects.toThrow();
    }
    await expect(loadContentBodies()).resolves.toEqual(content);
    expect(fetchBody).toHaveBeenCalledTimes(5);
  });
  it("拒绝损坏的互动题、依赖源码和 Git 步骤", async () => {
    const question = { question: "Q", choices: ["A", "B", "C"], answer: 1, hint: "h", why: "w", transfer: "t" };
    const payload = (extra: object) => json({ documents: {}, topics: { demo: { markdown: "m", code: "", ...extra } } });
    const fetchBody = vi.fn()
      .mockResolvedValueOnce(payload({ check: { ...question, choices: ["a", " a ", "b"] } }))
      .mockResolvedValueOnce(payload({ check: { ...question, answer: 3 } }))
      .mockResolvedValueOnce(payload({ dependencies: [{ path: "File.java" }] }))
      .mockResolvedValueOnce(payload({ gitSteps: [{ command: "git status" }] }))
      .mockResolvedValueOnce(payload({ check: question }));
    vi.stubGlobal("fetch", fetchBody);
    const { loadContentBodies } = await import("./content-bodies");
    for (let i = 0; i < 4; i++) await expect(loadContentBodies()).rejects.toThrow("正文资源格式错误");
    await expect(loadContentBodies()).resolves.toMatchObject({ topics: { demo: { check: question } } });
  });

});
