import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { Catalog } from "../src/content-types";
import type { ContentBodies } from "../src/content-bodies";

const tcp = "/#/topic/topic-network/net-reliable-tcp";
const saved = (page: Page) =>
  expect(page.locator(".topbar .save-status")).toContainText("已保存到此浏览器");
const review = (page: Page) => page.getByRole("region", { name: "专题复习" });
const panel = (page: Page) => page.getByRole("region", { name: "本课自测" });

test("逐课验证所有专题自测的提示、解析、迁移及窄屏布局", async ({ page }) => {
  test.setTimeout(150_000);
  const catalog: Catalog = JSON.parse(await readFile("src/generated/catalog.json", "utf8"));
  const bank: ContentBodies = JSON.parse(await readFile("src/generated/content-bodies.json", "utf8"));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const seen = new Set<string>();
  for (const topic of catalog.topics) {
    for (const lesson of topic.modules.flatMap((module) => module.lessons)) {
      if (lesson.status !== "published") continue;
      const check = bank.topics[lesson.id].check!;
      await page.goto(`/#/topic/${topic.id}/${lesson.id}`);
      const question = page.locator("#topic-question");
      await expect(question, lesson.id).toHaveText(check.question);
      const choices = page.locator(".topic-practice .check-choices button");
      const feedback = page.locator(".topic-feedback");
      await expect(feedback).toBeEmpty();
      await choices.nth((check.answer + 1) % 3).click();
      await expect(feedback).toContainText(check.hint);
      await expect(feedback).not.toContainText(check.why);
      await choices.nth(check.answer).click();
      await expect(feedback).toContainText(check.why);
      await expect(feedback).toContainText(check.transfer);
      await expect(page.locator(".katex-error")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), lesson.id).toBe(true);
      seen.add(lesson.id);
    }
  }
  expect(seen.size).toBe(91);
  await saved(page);
});

test("错题、主动标记和阅读相互独立，复习时先隐藏上一次答案", async ({ page }) => {
  await page.goto(tcp);
  const check = panel(page);
  await page.getByRole("button", { name: "本课自测", exact: true }).click();
  await expect(check).toBeInViewport();
  await expect(check).toBeFocused();
  await check.getByRole("button", { name: "给一点提示" }).click();
  await expect(check.locator(".topic-feedback")).toContainText("序号按数据字节计");
  await check.getByRole("button", { name: /ACK=2$/ }).click();
  await expect(check.locator(".topic-feedback")).not.toContainText("副本不占用");
  await check.getByLabel("现在怎么理解？").fill("我把字节编号和报文计数混淆了");
  await check.getByRole("checkbox").check();
  await saved(page);
  await page.reload();
  await expect(check).toContainText("已作答 1 次");
  await expect(page.getByRole("button", { name: "标记为已阅读", exact: true }))
    .toHaveAttribute("aria-pressed", "false");
  await page.goto("/#/review");
  const queue = review(page);
  await expect(queue.locator("details a")).toHaveCount(1);
  await expect(queue).toContainText("上次答错 · 自己标记");
  const note = page.locator("main .rv-note");
  await expect(note.getByRole("link", { name: "返回题目" })).toBeHidden();
  await note.locator("summary").click();
  await expect(note.getByText(/我把字节编号和报文计数混淆了/)).toBeVisible();
  await expect(note.getByRole("link", { name: "返回题目" })).toHaveAttribute("href", tcp.slice(1) + "/check");
  await queue.getByRole("link", { name: "先复习一题" }).click();
  await expect(check).toBeInViewport();
  await expect(check.locator(".topic-feedback")).toBeEmpty();
  await expect(check.getByLabel("现在怎么理解？")).toHaveValue("我把字节编号和报文计数混淆了");
  await check.getByRole("button", { name: /ACK=33$/ }).click();
  await expect(check).toContainText("副本不占用");
  await expect(check).toContainText("16 字节");
  await page.goto("/#/topics");
  await expect(queue).toContainText("自己标记");
  await expect(queue).not.toContainText("上次答错");
  await queue.locator("details a").click();
  await check.getByRole("checkbox").uncheck();
  await saved(page);
  await page.goto("/#/review");
  await expect(queue).toContainText("待复习 0 题");
  await expect(queue).toContainText("已答 1 / 91");
});

test("主动查看解析不会产生正确记录，备份可在全新浏览器恢复题目与复盘", async ({ page, browser, baseURL }) => {
  await page.goto("/#/topic/topic-algo/algo-complexity-eval");
  const check = panel(page);
  await check.getByRole("button", { name: "查看解析并记录" }).click();
  await expect(check).toContainText("参考解析");
  await expect(check).toContainText("已作答 0 次");
  await page.goto(tcp);
  await check.getByRole("button", { name: /ACK=65$/ }).click();
  await check.getByLabel("下一次验证什么？").fill("只重放首段");
  await saved(page);
  await page.getByRole("button", { name: "数据与备份", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出完整备份" }).click();
  const buffer = await readFile(await (await download).path());
  const backup = JSON.parse(buffer.toString());
  expect(Object.keys(backup.predictions)).toEqual(["net-reliable-tcp"]);
  expect(Object.keys(backup.referenceViews)).toEqual(["algo-complexity-eval"]);
  expect(Object.keys(backup.lessons)).toHaveLength(0);
  const other = await browser.newPage({ baseURL });
  try {
    await other.goto("/#/topics");
    await expect(other.getByRole("heading", { level: 1, name: "专题课程" })).toBeVisible();
    await expect(review(other)).toHaveCount(0);
    await other.getByRole("button", { name: "数据与备份", exact: true }).click();
    await other.getByLabel("选择学习备份文件").setInputFiles({ name: "topic.json", mimeType: "application/json", buffer });
    // 捕获弹窗关闭时的状态。只等“已保存”可能误读导入前的成功提示。
    const confirm = other.getByRole("button", { name: "确认合并学习记录" });
    const atClose = await confirm.evaluateHandle((button) => {
      const result = { status: "" };
      const observer = new MutationObserver(() => {
        if (button.isConnected) return;
        observer.disconnect();
        result.status = document.querySelector(".topbar .save-status")?.textContent?.trim() ?? "";
      });
      observer.observe(document.body, { childList: true, subtree: true });
      return result;
    });
    await confirm.click();
    await expect(confirm).toHaveCount(0);
    expect((await atClose.jsonValue()).status).toBe("正在保存");
    await saved(other);
    await other.reload();
    await expect(review(other)).toContainText("待复习 2 题");
    await expect(review(other)).toContainText("看过解析，未作答");
    await review(other).getByRole("link", { name: "先复习一题" }).click();
    await expect(panel(other).getByLabel("下一次验证什么？")).toHaveValue("只重放首段");
  } finally {
    await other.close();
  }
});

test("窄屏提问稿只包含本课公开题目与本次选择，换课不泄露上节草稿", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto(tcp + "/check");
  const check = panel(page);
  await check.getByRole("button", { name: /ACK=2$/ }).click();
  await check.getByLabel("哪里与预期不同？").fill("私有笔记 abc123");
  await check.locator(".topic-coach summary").click();
  const draft = check.getByLabel("提问稿", { exact: true });
  await expect(draft).toHaveValue(/我刚才选择了“ACK=2”/);
  await expect(draft).not.toHaveValue(/abc123|副本不占用/);
  await check.getByRole("button", { name: "出一道变式" }).click();
  await expect(draft).toHaveValue(/改变一个关键条件/);
  expect(await check.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.goto("/#/topic/topic-git/git-record-changes");
  await expect(check).toContainText("已作答 0 次");
  await expect(check.locator(".topic-coach")).not.toHaveAttribute("open");
  await check.locator(".topic-coach summary").click();
  await expect(draft).toHaveValue(/git add/);
  await expect(draft).not.toHaveValue(/ACK|abc123/);
});
