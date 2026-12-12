import { expect, test } from "@playwright/test";

test("无编程题的课使用自己的讲义辅导，换阶段后提示与反馈独立", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/lesson/s03-hashmap");
  await page.getByRole("button", { name: "课程辅导" }).click();
  const dialog = page.getByRole("dialog", { name: "课程辅导" });
  await expect(dialog).toContainText("HashMap");
  await expect(dialog).not.toContainText("成绩统计");
  await dialog.getByText("独立练习", { exact: true }).click();
  await expect(dialog.locator("details[open] .prose")).toBeVisible();
  await dialog.getByRole("link", { name: /判断题/ }).click();
  const check = page.getByRole("region", { name: "验证 AI 建议" });
  const selector = check.getByRole("combobox");
  await expect(selector).toHaveValue("03");
  await expect(check.getByRole("status")).toBeEmpty();
  await check.getByText("两条，都保留").click();
  await expect(check.getByRole("status")).toContainText("再试一次");
  await check.getByText("一条，保留 95").click();
  await expect(check.getByRole("status")).toContainText("换个场景");
  for (const [i, answer] of [1, 0, 2, 1, 2, 0].entries()) {
    await selector.selectOption({ index: i });
    await expect(check.getByRole("status")).toBeEmpty();
    await check.locator(".check-choices button").nth(answer).click();
    await expect(check.getByRole("status")).toContainText("判断正确");
    await expect(check.getByRole("link")).toHaveAttribute("href", /^#\/lesson\//);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
  await page.goto("/#/lesson/s02-object-construction");
  await page.getByRole("button", { name: "课程辅导" }).click();
  await expect(dialog.getByText("独立练习", { exact: true })).toBeVisible();
});

test("整份答案只标记所属阶段，刷新后保留", async ({ page }) => {
  for (const [id, total] of [["predictions-source", 9], ["stage03-predictions-source", 15]] as const) {
    await page.goto(`/#/document/${id}`);
    await page.getByRole("button", { name: /answers.md.*主动解锁/ }).first().click();
    await page.getByRole("button", { name: "我确认查看参考答案" }).click();
    await expect(page.getByRole("dialog", { name: "参考实现 · 已主动解锁" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".topbar .save-status")).toContainText("已保存到此浏览器");
    await page.goto("/#/review");
    await page.reload();
    await expect(page.locator(".prediction-records small")).toHaveCount(total);
    await expect(page.locator('.prediction-records a[href="#/practice/S02A1"]')).not.toContainText("已看解析");
  }
});

test("缓存中的过期答案文件不能写入参考查看记录", async ({ page }) => {
  await page.route("**/reference/*.json", (route) => route.fulfill({
    json: { sourcePath: "wrong.md", language: "markdown", content: "无关内容" },
  }));
  await page.goto("/#/document/predictions-source");
  await page.getByRole("button", { name: /answers.md.*主动解锁/ }).first().click();
  await page.getByRole("button", { name: "我确认查看参考答案" }).click();
  await expect(page.getByRole("dialog")).toContainText("参考资源格式错误");
  await page.keyboard.press("Escape");
  await page.goto("/#/review");
  await expect(page.locator(".prediction-records a")).toHaveCount(25);
  await expect(page.locator(".prediction-records small")).toHaveCount(0);
});

test("本地运行指引按课程类型提供完整命令", async ({ page }) => {
  await page.goto("/#/lesson/s05-sql-basics");
  const run = page.locator(".run-instructions");
  await expect(run).toContainText("可清空的 MySQL");
  await expect(run.locator("pre").first()).toContainText('jar" com.javaroadmap.');
  await expect(run.locator("pre").last()).toContainText('out;C:');
  await page.goto("/#/lesson/s06-http-server-basics");
  await expect(run).toContainText("StudentHttpServer --selftest");
  await expect(run).toContainText(".\\mvnw.cmd test");
  await expect(run).not.toContainText("javac");
  await page.goto("/#/lesson/s06-rest-crud");
  await expect(run).toContainText("student-api");
  await expect(run).toContainText("spring-boot:run");
  await page.goto("/#/lesson/s06-mybatis-mapper");
  await expect(run).toContainText("mybatis-lab");
  await expect(run).not.toContainText("spring-boot:run");
  const sources = page.locator(".module-sources");
  await sources.locator("summary", { hasText: "StudentMapper.xml" }).click();
  await expect(sources.locator("details[open] pre")).toContainText("INSERT INTO lab_students");
  await page.goto("/#/lesson/s06-junit-testing");
  await expect(sources).toContainText("batchRollbackOnConflict");
});
