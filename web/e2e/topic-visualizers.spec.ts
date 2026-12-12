import { expect, test } from "@playwright/test";

test("Git 三个版本按步骤变化，合并后两个分支各在正确的提交", async ({ page }) => {
  await page.goto("./#/topic/topic-git/git-intro-basics");
  await page.getByRole("button", { name: "动手实验", exact: true }).click();
  await expect(page.locator("#topic-experiment")).toBeFocused();
  const demo = page.locator(".visualizer-card");
  await expect(demo).toBeInViewport();
  const files = demo.locator(".tree-file");
  await expect(files).toHaveText([
    "README.md · v2（尚未暂存）", "README.md · v1（与 HEAD 一致）", "C0 · README.md · v1",
  ]);
  await demo.getByRole("button", { name: "2. git add" }).click();
  await expect(files).toHaveText([
    "README.md · v2（与索引一致）", "README.md · v2（待提交）", "C0 · README.md · v1",
  ]);
  await demo.getByRole("button", { name: "3. git commit" }).click();
  await expect(files).toHaveText([
    "README.md · v2（与索引一致）", "README.md · v2（与 HEAD 一致）", "C1 · README.md · v2",
  ]);
  await expect(demo.locator(".visualizer-foot")).toContainText("无输出");
  await page.goto("./#/topic/topic-git/git-branch-create-merge");
  await expect(demo.locator(".merge-dag-diagram")).toContainText("C2 (HEAD → main，feature)");
  await demo.getByRole("button", { name: /Three-Way Merge/ }).click();
  await expect(demo.getByRole("img")).toHaveAccessibleName(/main 指向 C4，feature 指向 C3/);
  await expect(demo.locator(".visualizer-foot")).toContainText("第一父节点是 C2、第二父节点是 C3");
});

test("复杂度切换使用固定刻度，数组首尾地址相差四个 int", async ({ page }) => {
  await page.goto("./#/topic/topic-algo/algo-complexity-eval");
  const demo = page.locator(".visualizer-card");
  const fills = demo.locator(".ladder-fill");
  const width = (i: number) => fills.nth(i).evaluate(el => parseFloat((el as HTMLElement).style.width));
  await demo.getByRole("button", { name: "n=4", exact: true }).click();
  const constant = await width(0);
  const exponent = await width(5);
  await demo.getByRole("button", { name: "n=64", exact: true }).click();
  expect(await width(0)).toBe(constant);
  expect(await width(5)).toBeGreaterThan(exponent);
  expect(await width(5)).toBeCloseTo(100);
  await expect(demo.locator(".ladder-val").last()).toContainText("1.84 × 10^19");
  await page.goto("./#/topic/topic-algo/algo-array");
  await demo.getByRole("button", { name: /下标 0，/ }).click();
  await expect(demo.locator(".target-addr-badge")).toContainText("0x3E8");
  await demo.getByRole("button", { name: /下标 4，/ }).click();
  await expect(demo.locator(".target-addr-badge")).toContainText("0x3F8");
});

test("环形队列回绕后仍按 FIFO 出队，空队列拒绝继续出队", async ({ page }) => {
  await page.goto("./#/topic/topic-algo/algo-queue");
  const demo = page.locator(".visualizer-card");
  const push = demo.getByRole("button", { name: /入队 Enqueue/ });
  const pop = demo.getByRole("button", { name: /出队 Dequeue/ });
  await push.click();
  await push.click();
  await expect(push).toBeDisabled();
  await pop.click();
  await push.click();
  await pop.click();
  await push.click();
  await expect(demo.locator(".visualizer-foot")).toContainText("队首 → 队尾：30 → 40 → 50 → 60 → 70");
  await expect(demo.locator(".q-val").first()).toHaveText("70");
  for (let i = 0; i < 5; i++) await pop.click();
  await expect(pop).toBeDisabled();
  await expect(push).toBeEnabled();
  await expect(demo.locator(".visualizer-foot")).toContainText("【队列为空】");
});
