import { expect, test } from "@playwright/test";
import catalog from "../src/generated/catalog.json" with { type: "json" };

test("工作台根据最后一课切换练习与路线，无编程题时可以直达本课源码", async ({ page }) => {
  await page.goto("/#/home");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "开始学习" })).toHaveAttribute("href", "#/lesson/day01");
  await expect(main.locator(".desk-lead a")).toHaveCount(1);
  await expect(main.getByRole("link", { name: /预测输出/ })).toHaveAttribute("href", "#/practice/A2");
  await expect(main.getByRole("link", { name: /AI 的建议/ })).toHaveAttribute("href", "#/document/ai-learning/01");
  await page.goto("/#/lesson/s06-rest-crud");
  await expect(main.locator("h1")).toContainText("REST API");
  await expect(page.locator(".topbar .save-status")).toContainText("已保存到此浏览器");
  await page.goto("/#/home");
  await expect(main.getByRole("link", { name: "继续学习" })).toHaveAttribute("href", "#/lesson/s06-rest-crud");
  await expect(main.getByRole("link", { name: "全部课程" })).toHaveAttribute("href", "#/roadmap/06");
  await main.getByRole("link", { name: /运行本课示例/ }).click();
  await expect(main.locator("#minimal-code")).toBeFocused();
  const file = main.locator(".reader-file[open]");
  await expect(file.locator(":scope > summary")).toContainText("StudentApiController.java");
  await expect(file.locator("pre")).toBeInViewport();
  await expect(file.locator(".source-path")).toBeHidden();
  await file.locator(".reader-path summary").click();
  await expect(file.locator(".source-path")).toContainText("/StudentApiController.java");
  await expect(page.locator(".sidebar [aria-current=page]")).toHaveCount(1);
});

test("实验室可以换题，关联课程和参考实现分别展开", async ({ page }) => {
  await page.goto("/#/lab/scores");
  const picker = page.getByRole("combobox", { name: "切换编程题" });
  await expect(picker.locator("option")).toHaveCount(catalog.exercises.length);
  await picker.selectOption("s02-bank-account");
  await expect(page).toHaveURL(/#\/lab\/s02-bank-account$/);
  await expect(picker).toHaveValue("s02-bank-account");
  await page.locator(".lab-lessons summary").click();
  await expect(page.locator(".problem-links a").first()).toBeVisible();
  await expect(page.locator(".reference-access")).not.toHaveAttribute("open");
  await page.goBack();
  await expect(picker).toHaveValue("scores");
});

test("手机底栏不会遮住页面末尾的操作", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const route of ["home", "lesson/day01", "topics", "practice", "roadmap"]) {
    await page.goto("/#/" + route);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => document.readyState === "complete");
    // 首次打开后立即滑到底部，页面不能被异步恢复进度的动作拉回顶部。
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    if (route === "lesson/day01") await expect(page.locator(".reader-progress")).toContainText("100%");
    const last = page.locator("main :is(a, summary, button):visible").last();
    await expect(last).toBeInViewport();
    const limit = await page.locator(".mobile-bottom-nav").evaluate(nav => nav.getBoundingClientRect().top);
    expect(await last.evaluate(el => el.getBoundingClientRect().bottom), route).toBeLessThanOrEqual(limit);
  }
});
