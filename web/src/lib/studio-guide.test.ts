import { describe, expect, it } from "vitest";
import bank from "../studio.json";
import { createInitialState, type Evidence } from "./learning-store";
import { sha256 } from "./services";
import { isStudioEvidence, studioCoaching, studioPlan, type StudioId } from "./studio-guide";

const ids: StudioId[] = ["scores", "calculator", "menu", "refactor"];
const day = (n: number, hour = 0) => new Date(Date.UTC(2026, 0, n, hour));
const starter = (id: StudioId) => bank.find((item) => item.id === id)!.starterCode;
const reflection = { needsReview: true, error: "", understanding: "", nextStep: "", updatedAt: day(1).toISOString() };

async function run(id: StudioId, date = day(1), code = starter(id), passed = true): Promise<Evidence> {
  const exercise = bank.find((item) => item.id === id)!;
  const sourceHash = await sha256(code);
  return {
    exerciseId: `studio.${id}`, id: `${id}.${date.getTime()}.${sourceHash.slice(0, 8)}.${passed}`,
    createdAt: date.toISOString(), sourceHash, origin: "local-jdk", command: "javac", javaVersion: "25",
    allPassed: passed,
    cases: exercise.cases.map((test, i) => ({
      ...test, match: "exact", exitCode: 0, stderr: "",
      stdout: passed || i !== 1 ? test.expected : "其他输出", passed: passed || i !== 1,
    })),
  };
}

describe("工坊来源与当前源码", () => {
  it("空工坊从成绩统计开始，旧实验室同名草稿、提示、复盘和证据全部隔离", async () => {
    const state = createInitialState();
    for (const id of ids) {
      state.drafts[id] = { code: "旧实验室草稿", updatedAt: day(3).toISOString() };
      state.hints[id] = 4;
      state.reflections[id] = reflection;
      state.evidence.push({ ...await run(id), exerciseId: id });
    }
    const plan = await studioPlan(state, day(3));
    expect(plan.id).toBe("scores");
    expect(Object.keys(plan.items)).toEqual(ids);
    for (const item of Object.values(plan.items)) {
      expect(item).toMatchObject({ status: "new", dueAt: null, evidence: null });
      expect(item.reason).not.toContain("提示");
    }
  });

  it("只有本题完整、有序、精确匹配的本地用例可关联", async () => {
    for (const id of ids) expect(isStudioEvidence(id, await run(id))).toBe(true);
    const report = await run("scores");
    const cases = report.cases;
    const variants: Evidence[] = [
      { ...report, exerciseId: "scores" }, { ...report, exerciseId: "studio.menu" },
      { ...report, origin: "remote" as Evidence["origin"] },
      { ...report, cases: cases.slice(1) }, { ...report, cases: [...cases, cases[0]] },
      { ...report, cases: [...cases].reverse() }, { ...report, cases: cases.map(() => cases[0]) },
      ...([{ match: "contains" }, { label: "自定义" }, { input: cases[0].input + " " },
        { expected: cases[0].expected + "\n" }] as const).map((change) => ({
        ...report, cases: [{ ...cases[0], ...change }, ...cases.slice(1)],
      })),
    ];
    const state = createInitialState();
    state.evidence = variants;
    for (const altered of variants) expect(isStudioEvidence("scores", altered)).toBe(false);
    expect((await studioPlan(state, day(2))).items.scores.status).toBe("new");
  });

  it("保存起始模板仍可开始，改动草稿或查看提示有各自的推荐理由", async () => {
    const state = createInitialState();
    state.drafts["studio.scores"] = { code: starter("scores"), updatedAt: day(1).toISOString() };
    state.hints["studio.scores"] = 2;
    state.hints["studio.menu"] = 3;
    state.drafts["studio.menu"] = { code: "草稿", updatedAt: day(1).toISOString() };
    const plan = await studioPlan(state, day(2));
    expect(plan.items.scores.status).toBe("new");
    expect(plan.items.scores.reason).toContain("2");
    expect(plan.id).toBe("menu");
    expect(plan.items.menu.status).toBe("draft");
    expect(plan.reason).toContain("3");
  });

  it("按 UTF-8 原始源码选取最近匹配记录，改换行即过期，恢复旧版本可找回它的证据", async () => {
    const state = createInitialState();
    const source = "// 成绩 😀\r\n";
    const good = await run("scores", day(1), source);
    const other = await run("scores", day(2), "另一个版本", false);
    state.evidence = [other, good];
    state.drafts["studio.scores"] = { code: source.replace("\r\n", "\n"), updatedAt: day(3).toISOString() };
    const stale = (await studioPlan(state, day(3))).items.scores;
    expect(stale).toMatchObject({ status: "stale", evidence: other, dueAt: null });
    state.drafts["studio.scores"].code = source;
    expect((await studioPlan(state, day(3))).items.scores).toMatchObject({
      status: "due", evidence: good, dueAt: day(2).toISOString(),
    });
    expect(state.evidence).toEqual([other, good]);
  });
});

describe("推荐顺序与间隔复习", () => {
  it("失败的用例在复盘标记、到期旧题、未完成草稿和新题之前", async () => {
    const state = createInitialState();
    const fail = await run("menu", day(2), starter("menu"), false);
    state.evidence = [await run("calculator"), fail];
    state.reflections["studio.menu"] = reflection;
    state.reflections["studio.refactor"] = { ...reflection };
    state.drafts["studio.scores"] = { code: "已动笔", updatedAt: day(1).toISOString() };
    const failed = await studioPlan(state, day(3));
    expect(failed.id).toBe("menu");
    expect(failed.items.menu).toMatchObject({ status: "failed", evidence: fail, dueAt: null });
    expect(failed.reason).toContain(fail.cases[1].label);
    state.evidence = state.evidence.filter((item) => item !== fail);
    delete state.reflections["studio.menu"];
    expect((await studioPlan(state, day(3))).id).toBe("refactor");
    state.reflections["studio.refactor"].needsReview = false;
    expect((await studioPlan(state, day(3))).id).toBe("calculator");
    expect((await studioPlan(state, day(1))).id).toBe("scores");
  });

  it("手动标记复习保留当前证据；另一个版本的旧成绩不会给新草稿贴上通过", async () => {
    const state = createInitialState();
    const old = await run("scores");
    state.evidence.push(old);
    state.reflections["studio.scores"] = { ...reflection, needsReview: true };
    const current = (await studioPlan(state, day(4))).items.scores;
    expect(current).toMatchObject({ status: "review", evidence: old, dueAt: day(2).toISOString() });
    state.drafts["studio.scores"] = { code: "", updatedAt: day(3).toISOString() };
    expect((await studioPlan(state, day(4))).items.scores).toMatchObject({
      status: "review", evidence: null, dueAt: null,
    });
  });

  it("从验证时间精确计算间隔，提前复跑不推迟复习，到期通过后递增至 14 天", async () => {
    const state = createInitialState();
    const report = await run("scores", day(1, 20));
    state.evidence.push(report, await run("scores", day(2, 3)));
    const before = new Date(day(2, 20).getTime() - 1);
    expect((await studioPlan(state, before)).items.scores).toMatchObject({
      status: "passed", dueAt: day(2, 20).toISOString(),
    });
    expect((await studioPlan(state, day(2, 20))).items.scores.status).toBe("due");
    for (const [done, next] of [[2, 5], [5, 12], [12, 26], [26, 40]]) {
      state.evidence.unshift(await run("scores", day(done, 20)));
      expect((await studioPlan(state, day(done, 20))).items.scores).toMatchObject({
        status: "passed", dueAt: day(next, 20).toISOString(),
      });
    }
  });

  it("失败后重置间隔；同一时刻有互相冲突的成绩时优先提示失败", async () => {
    const state = createInitialState();
    const fail = await run("scores", day(3), starter("scores"), false);
    const pass = await run("scores", day(3));
    for (const pair of [[fail, pass], [pass, fail]]) {
      state.evidence = [await run("scores"), await run("scores", day(2)), ...pair];
      expect((await studioPlan(state, day(3))).items.scores.status).toBe("failed");
      state.evidence.push(await run("scores", day(4)));
      expect((await studioPlan(state, day(4))).items.scores.dueAt).toBe(day(5).toISOString());
    }
  });

  it("多题到期从等待最久的开始，全部通过时推荐最早要复习的题", async () => {
    const state = createInitialState();
    state.evidence = await Promise.all(ids.map((id, i) => run(id, day(1, i === 2 ? 0 : 8))));
    const passed = await studioPlan(state, day(1, 12));
    expect(passed.id).toBe("menu");
    expect(passed.items.menu.status).toBe("passed");
    const overdue = await studioPlan(state, day(4));
    expect(overdue.id).toBe("menu");
    expect(overdue.items.menu.status).toBe("due");
  });
});

it("四题各有四级不同的线索以及可复制的调试和复盘提问", () => {
  expect(Object.keys(studioCoaching)).toEqual(ids);
  const prompts = new Set<string>();
  for (const guide of Object.values(studioCoaching)) {
    expect(guide.hints).toHaveLength(4);
    expect(new Set(guide.hints).size).toBe(4);
    for (const field of [guide.question, guide.principle, ...guide.hints, guide.debug, guide.review]) {
      expect(field.trim()).not.toBe("");
      expect(prompts.has(field)).toBe(false);
      prompts.add(field);
    }
  }
});
