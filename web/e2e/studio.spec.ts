import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import tasks from "../src/studio.json" with { type: "json" };

test("四题共用同一批预设，输入、预测与展开的预期输出相符", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto("/#/home");
  await page.locator("main .desk-exercise").click();
  for (const task of tasks) {
    await page.locator(`.st-nav a[href="#/studio/${task.id}"]`).click();
    const list = page.getByRole("combobox", { name: "切换用例" });
    await expect(list.locator("option")).toHaveCount(task.cases.length);
    for (const [i, example] of task.cases.entries()) {
      await list.selectOption(String(i));
      await expect(page.locator(".st-cells strong")).toHaveText(example.input.trim().split(/\s+/));
      const correct = task.id === "menu" ? `${example.input.trim().split("\n").length} 次`
        : task.id === "calculator" ? example.expected.startsWith("结果") ? "计算结果"
          : example.expected.includes("数字") ? "输入提示" : "运算错误"
        : example.expected === "暂无成绩数据" ? "提示暂无数据"
        : `${example.expected.split("：").at(-1)} 人`;
      const choices = page.locator(".st-choices button");
      await choices.filter({ hasNotText: correct }).first().click();
      await expect(page.locator(".st-output")).toHaveCount(0);
      await choices.filter({ hasText: correct }).click();
      await expect(page.locator(".st-feedback")).toContainText("预测正确");
      expect(await page.locator(".st-output pre").textContent()).toBe(example.expected);
    }
  }
  await page.reload();
  await expect(page.locator(".st-runbar")).toContainText("待尝试");
});

test("调试和审查只包含公开上下文，复习从首页和学习记录返回原题", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/studio/calculator");
  await page.getByRole("button", {name: "网页草稿"}).click();
  const editor = page.getByLabel("Java 代码草稿");
  await editor.fill((await editor.inputValue()) + "\n// 私有草稿标记");
  await page.getByLabel("切换用例").selectOption("5");
  for (let i = 1; i <= 4; i++) await page.getByRole("button", {name: `查看 L${i}`}).click();
  await expect(page.locator(".st-hint")).toHaveCount(4);
  await page.getByRole("button", {name: "准备 AI 提问"}).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("除数为零");
  await expect(dialog).not.toContainText("私有草稿标记");
  await dialog.getByRole("button", {name: "代码审查"}).click();
  await expect(dialog).toContainText("P0 功能");
  await expect(dialog).not.toContainText("私有草稿标记");
  await page.keyboard.press("Escape");
  await page.getByLabel("把这个问题留到下次复习").check();
  await expect(page.locator(".st-status")).toHaveText("待复习");
  await expect(page.locator(".topbar .save-status")).toContainText("已保存到此浏览器");
  await page.goto("/#/home");
  await expect(page.locator(".desk-exercise")).toHaveAttribute("href", "#/studio/calculator");
  await page.goto("/#/review");
  const queue = page.getByRole("region", { name: "工坊复习安排" });
  const entry = queue.getByRole("link", { name: /简单计算器/ });
  await expect(entry).toHaveAttribute("href", "#/studio/calculator");
  await expect(entry).toContainText("待复习");
  await expect(queue.getByRole("link")).toHaveCount(1);
  await entry.click();
  await expect(page).toHaveURL(/#\/studio\/calculator$/);
  await expect(page.locator(".st-hint")).toHaveCount(4);
  await page.getByRole("button", {name: "VS Code 实测"}).click();
  await expect(dialog).toContainText("node web/scripts/studio.mjs check calculator");
  await expect(dialog).toContainText("SimpleCalculator.java");
});

test("六档布局不越界，工坊键盘可达，日夜模式通过 WCAG AA 扫描", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto("/#/studio/scores");
  await expect(page.locator(".desk-exercise")).toHaveCount(0);
  await expect(page.locator(".st-hero")).toBeVisible();
  for (const width of [1440, 1240, 936, 768, 390, 320]) {
    await page.setViewportSize({width, height: 850});
    const metrics = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      gap: document.querySelector(".st-hero")!.getBoundingClientRect().left -
        document.querySelector("aside.sidebar")!.getBoundingClientRect().right,
    }));
    expect(metrics.overflow).toBeLessThanOrEqual(1);
    expect(metrics.gap).toBeGreaterThan(0);
  }
  const opener = page.getByRole("button", { name: "VS Code 实测" });
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.locator("dialog").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  for (const theme of ["light","dark"] as const) {
    await page.emulateMedia({colorScheme: theme, reducedMotion:"reduce"});
    await page.setViewportSize({width: theme === "light" ? 1440 : 390, height: 840});
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const scan = await new AxeBuilder({page}).include("main")
      .withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze();
    expect(scan.violations).toEqual([]);
  }
});
