import { expect, test, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { LearningState } from "../src/lib/learning-store";
import type { StudioReport } from "../src/lib/studio-report";

const run = promisify(execFile);
const web = fileURLToPath(new URL("../", import.meta.url));
const key = "studio.scores";

async function scoresReport(root: string) {
  for (const name of ["scripts/studio.mjs", "scripts/verify-practice.mjs", "src/studio.json"]) {
    const target = join(root, "web", name);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(web, name), target);
  }
  const cli = join(root, "web", "scripts", "studio.mjs");
  const options = { cwd: root, timeout: 60_000 };
  await run(process.execPath, [cli, "init", "scores"], options);
  // 模板保留 TODO。check 实际编译、执行四个输入，退出 1 并生成失败报告。
  await expect(run(process.execPath, [cli, "check", "scores"], options)).rejects.toMatchObject({ code: 1 });
  const path = join(root, "learning-local", "scores.practice.json");
  const report: StudioReport = JSON.parse(await readFile(path, "utf8"));
  expect(report.evidence.exerciseId).toBe(key);
  expect(report.evidence.cases).toHaveLength(4);
  expect(report.evidence.cases.every(row => !row.passed && row.exitCode === 0 && row.stdout === "")).toBe(true);
  return { path, report };
}

// 在 Playwright 的新浏览器上下文中只读这一道测试题的记录，用于等待真正写盘再刷新。
async function storedScores(page: Page) {
  return page.evaluate(async (exerciseId) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("javaroadmap-lab", 1);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      const state = await new Promise<LearningState | undefined>((resolve, reject) => {
        const read = db.transaction("learning", "readonly").objectStore("learning").get("snapshot");
        read.onsuccess = () => resolve(read.result);
        read.onerror = () => reject(read.error);
      });
      return {
        code: state?.drafts[exerciseId]?.code,
        evidence: state?.evidence.filter(run => run.exerciseId === exerciseId) ?? [],
      };
    } finally {
      db.close();
    }
  }, key);
}

test("真实 CLI 报告可导入并留存，移动端改稿后拒绝静默覆盖或污染记录", async ({ page }) => {
  test.setTimeout(120_000);
  const root = await mkdtemp(join(tmpdir(), "studio-browser-import-"));
  try {
    const { path, report } = await scoresReport(root);
    await page.goto("./#/studio/scores");
    const main = page.getByRole("main");
    const importButton = main.getByRole("button", { name: "导入报告", exact: true });
    const dialog = page.getByRole("dialog");
    const choose = dialog.locator('input[type="file"]');
    const confirm = dialog.getByRole("button", { name: "确认导入", exact: true });

    await importButton.click();
    await choose.setInputFiles(path);
    await confirm.click();
    await expect(dialog).toBeHidden();
    const results = main.getByRole("heading", { name: "实测对照", exact: true });
    await expect(results).toBeVisible();
    await expect(main).toContainText("0 / 4 通过");
    await expect(main.getByText("没有收到输出", { exact: true })).toBeVisible();
    const saved = { code: report.source, evidence: [report.evidence] };
    await expect.poll(() => storedScores(page)).toEqual(saved);
    await page.reload();
    await expect(results).toBeVisible();
    await expect(main).toContainText("0 / 4 通过");
    await expect(main.getByText("没有收到输出", { exact: true })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    const draftTab = main.getByRole("button", { name: "网页草稿", exact: true })
      .or(main.getByRole("tab", { name: "网页草稿", exact: true }));
    await draftTab.click();
    const editor = main.getByRole("textbox", { name: "Java 代码草稿", exact: true });
    await expect(editor).toHaveValue(report.source);
    const edited = (await editor.inputValue()) + "\n// 移动端补充的观察\n";
    await editor.fill(edited);
    await expect(main).toContainText("待重测");
    const changed = { code: edited, evidence: [report.evidence] };
    await expect.poll(() => storedScores(page)).toEqual(changed);

    await importButton.click();
    await choose.setInputFiles(path);
    await expect(dialog).toContainText("源码不同");
    const consent = dialog.getByRole("checkbox", { name: "我确认用报告源码替换网页草稿" });
    await expect(consent).not.toBeChecked();
    await expect(confirm).toBeDisabled();
    await consent.check();
    await expect(confirm).toBeEnabled();
    await dialog.getByRole("button", { name: "取消", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(editor).toHaveValue(edited);

    // 破坏原始源码指纹，保留真实的用例和报告 ID，验证错误导入不能影响成功导入的记录。
    await importButton.click();
    await choose.setInputFiles({
      name: "wrong-hash.practice.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ ...report, evidence: { ...report.evidence, sourceHash: "0".repeat(64) } })),
    });
    await expect(dialog.getByRole("alert")).toContainText("指纹");
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("button", { name: "取消", exact: true }).click();
    await expect(editor).toHaveValue(edited);
    await page.reload();
    await expect(main).toContainText("待重测");
    await expect.poll(() => storedScores(page)).toEqual(changed);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
