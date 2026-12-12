import { expect, test } from "@playwright/test";

const resource = /\/content-bodies(?:-[\w-]+)?\.json(?:\?.*)?$/;
const payload = {
  documents: { "lab-user-guide": "纸张纹理测试标记", environment: "安装环境的测试正文" },
  topics: { "algo-array": { markdown: "数组切换后的正文", code: "" } },
};

test("正文获取失败时仍能搜索标题，重试后文档和搜索同时恢复", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let online = false;
  await page.route(resource, (route) => {
    if (route.request().resourceType() !== "fetch") return route.continue();
    return online ? route.fulfill({ json: payload }) : route.fulfill({ status: 503, body: "" });
  });
  await page.goto("./#/document/environment");
  await expect(page.getByRole("button", { name: "重新载入正文" })).toBeVisible();
  await page.getByRole("button", { name: "全局快速检索" }).click();
  const search = page.getByRole("dialog", { name: "全局搜索课程与资料" });
  await expect(search.getByRole("button", { name: "重试全文搜索" })).toBeVisible();
  const input = search.getByRole("textbox");
  await input.fill("输出与变量");
  await expect(search.getByRole("link").first()).toContainText("输出与变量");
  await input.fill("纸张纹理测试标记");
  online = true;
  await search.getByRole("button", { name: "重试全文搜索" }).click();
  await expect(search.getByRole("link").first()).toContainText("纸张纹理测试标记");
  await page.keyboard.press("Escape");
  await expect(page.locator("main")).toContainText("安装环境的测试正文");
  expect(errors).toEqual([]);
});

test("请求进行中切换阅读路由只展示最新课程，缺失条目可以重新载入", async ({ page }) => {
  let finish!: () => void;
  const release = new Promise<void>((resolve) => { finish = resolve; });
  let includeTopic = false;
  await page.route(resource, async (route) => {
    if (route.request().resourceType() !== "fetch") return route.continue();
    await release;
    return route.fulfill({ json: { ...payload, topics: includeTopic ? payload.topics : {} } });
  });
  await page.goto("./#/document/environment");
  await expect(page.locator("main")).toContainText("正在载入正文");
  await page.evaluate(() => { location.hash = "#/topic/topic-algo/algo-array"; });
  finish();
  await expect(page.getByRole("button", { name: "重新载入正文" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText("安装环境的测试正文");
  includeTopic = true;
  await page.getByRole("button", { name: "重新载入正文" }).click();
  await expect(page.locator(".lesson-markdown-body")).toContainText("数组切换后的正文");
});
