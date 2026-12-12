import { expect, test, type Locator, type Page } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 } });

async function openLab(page: Page, route: string, name: string) {
  await page.goto(`./#/topic/${route}`);
  const lab = page.getByRole("region", { name, exact: true });
  await expect(lab).toBeVisible();
  await expect(lab.getByRole("button", { name: "重置", exact: true })).toBeDisabled();
  await expect(lab.getByRole("button", { name: "上一步", exact: true })).toBeDisabled();
  await expectFitsViewport(lab);
  return lab;
}

async function expectFitsViewport(lab: Locator) {
  // 同时检查页面宽度和实验面板内部，捕获被父容器裁去的宽表格或控件。
  expect(await lab.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.left >= -1 && rect.right <= innerWidth + 1 &&
      el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
  })).toBe(true);
}

async function advance(lab: Locator, count: number) {
  const next = lab.getByRole("button", { name: "下一步", exact: true });
  for (let i = 0; i < count; i++) await next.click();
}

test("二分基础课命中即停；切换目标后能观察缺失并重置", async ({ page }) => {
  const lab = await openLab(page, "topic-algo/algo-binary-search", "二分查找怎样缩小区间？");
  await expect(lab.getByLabel("命中规则")).toHaveValue("any");
  await advance(lab, 1);
  await expect(lab).toContainText(/返回下标\s*3/);
  await expect(lab.getByRole("button", { name: "下一步" })).toBeDisabled();
  await lab.getByLabel("目标值").selectOption("3");
  await expect(lab).toContainText("待查 [0, 7]");
  await advance(lab, 3);
  await expect(lab.getByRole("status")).toContainText("未找到目标，返回 -1");
  await lab.getByRole("button", { name: "重置" }).click();
  await expect(lab.getByLabel("目标值")).toHaveValue("3");
  await expect(lab.getByRole("button", { name: "上一步" })).toBeDisabled();
});

test("重复值的首末边界分属不同下标，上一步恢复待查区间", async ({ page }) => {
  const lab = await openLab(page, "topic-algo/algo-binary-boundary", "二分查找怎样缩小区间？");
  const rule = lab.getByLabel("命中规则");
  await expect(rule).toHaveValue("first");
  await advance(lab, 3);
  await expect(lab).toContainText(/返回下标\s*2/);
  await lab.getByRole("button", { name: "上一步" }).click();
  await expect(lab).toContainText("待查 [2, 2]");
  await rule.selectOption("last");
  await expect(lab).toContainText("待查 [0, 7]");
  await advance(lab, 3);
  await expect(lab).toContainText(/返回下标\s*4/);
});

test("直接映射缓存展示访问次序、冲突替换以及容量改变后的命中数", async ({ page }) => {
  const lab = await openLab(page, "topic-csapp/csapp-memory-hierarchy", "同一批元素，哪种访问更容易命中？");
  await advance(lab, 2);
  await expect(lab.locator(".mech-readout")).toContainText(/命中\s*1\s*未命中\s*1/);
  await lab.getByLabel("访问顺序").selectOption("column");
  await advance(lab, 2);
  await expect(lab.getByRole("status")).toContainText("替换块 0");
  await expect(lab.locator(".mech-readout")).toContainText(/命中\s*0\s*未命中\s*2/);
  await lab.getByLabel("缓存行数").selectOption("8");
  await expect(lab.locator(".mech-slots > div")).toHaveCount(8);
  await advance(lab, 16);
  await expect(lab.locator(".mech-readout")).toContainText(/命中\s*8\s*未命中\s*8/);
  await expect(lab.getByRole("button", { name: "下一步" })).toBeDisabled();
  await expectFitsViewport(lab);
});

test("CPU 时间片及策略变更会重置队列，时间线与作业指标对应", async ({ page }) => {
  const lab = await openLab(page, "topic-ostep/ostep-cpu-scheduling", "三个作业如何轮到 CPU？");
  const job = (name: string) => lab.getByRole("row").filter({ has: lab.page().getByRole("rowheader", { name, exact: true }) });
  await advance(lab, 1);
  await expect(job("A").getByRole("cell")).toHaveText(["4", "0", "—"]);
  await lab.getByLabel("时间片").selectOption("1");
  await advance(lab, 1);
  await expect(job("A").getByRole("cell")).toHaveText(["7", "0", "—"]);
  await lab.getByLabel("调度策略").selectOption("sjf");
  await expect(lab.getByLabel("时间片")).toHaveCount(0);
  await advance(lab, 1);
  await expect(job("C").getByRole("cell")).toHaveText(["0", "0", "1"]);
  await advance(lab, 2);
  await expect(job("A").getByRole("cell")).toHaveText(["0", "5", "13"]);
  await expect(lab.locator(".mech-timeline .mech-filled")).toHaveCount(13);
  await expectFitsViewport(lab);
});

test("TCP 的发送确认与接收交付分开，乱序和满窗各有独立边界", async ({ page }) => {
  const lab = await openLab(page, "topic-network/net-reliable-tcp", "接收端交付后，发送端何时知道？");
  const metric = (name: string) => lab.locator(".mech-metrics > div").filter({ has: page.getByText(name, { exact: true }) }).locator("dd");
  await advance(lab, 1);
  await expect(metric("在途 ACK")).toHaveText("33");
  await expect(metric("发送端已收 ACK")).toHaveText("—");
  await advance(lab, 1);
  await expect(lab.getByRole("status")).toContainText("丢失");
  await advance(lab, 2);
  await expect(lab.getByRole("status")).toContainText("重复段丢弃");
  await expect(metric("剩余窗口")).toHaveText("96 B");
  await advance(lab, 1);
  await expect(metric("发送端已收 ACK")).toHaveText("33");
  await lab.getByLabel("传输情形").selectOption("reorder");
  await advance(lab, 3);
  await expect(lab.getByRole("status")).toContainText("丢弃乱序段");
  await expect(metric("接收端期望")).toHaveText("33");
  await advance(lab, 3);
  await expect(metric("发送端已收 ACK")).toHaveText("65");
  await expect(lab.locator(".mech-segments > div").filter({ hasText: "65–96" })).toContainText("未交付");
  await lab.getByLabel("传输情形").selectOption("full");
  await advance(lab, 10);
  await expect(metric("剩余窗口")).toHaveText("0 B");
  await expect(metric("发送端已收 ACK")).toHaveText("129");
  await expect(lab.locator(".mech-segments > div").filter({ hasText: "129–160" })).toContainText("未交付");
  await expectFitsViewport(lab);
});
