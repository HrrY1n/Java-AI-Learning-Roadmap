import { describe, expect, it, vi } from "vitest";
import exercises from "../studio.json";
import { createInitialState } from "./learning-store";
import { sha256 } from "./services";
import { mergeStudioReport, parseStudioReport, type StudioReport } from "./studio-report";

const scores = exercises.find((item) => item.id === "scores")!;
const key = "studio.scores";
const firstRun = "2026-05-01T00:00:00.000Z";
const secondRun = "2026-05-02T00:00:00.000Z";

function asFile(data: unknown): File {
  return new File([JSON.stringify(data)], "verification.json", { type: "application/json" });
}

async function fixture(exercise = scores, source = exercise.starterCode): Promise<StudioReport> {
  // Synthetic output for validating the transport format. No test here executes learner code.
  const cases = exercise.cases.map((item) => ({
    ...item, stdout: item.expected + "\n", stderr: "", exitCode: 0, match: "exact" as const, passed: true,
  }));
  return {
    version: 1, source,
    evidence: {
      id: "run-1", exerciseId: "studio." + exercise.id, sourceHash: await sha256(source),
      createdAt: firstRun, origin: "local-jdk", command: "javac ...; java ...",
      javaVersion: "test JDK", cases, allPassed: true,
    },
  };
}

describe("工坊报告文件", () => {
  it.each(exercises)("接受 $id 的实际预设数量、顺序和值", async (exercise) => {
    const report = await fixture(exercise);
    await expect(parseStudioReport(asFile(report), exercise.id)).resolves.toEqual(report);
  });

  it("保留源码的 CRLF、中文和有效代理对，输出按本地验证器的 exact 规则比较", async () => {
    const source = scores.starterCode.replaceAll("\n", "\r\n") + "// 中文 😀\r\n";
    const report = await fixture(scores, source);
    report.evidence.cases[0].stdout = report.evidence.cases[0].expected.replaceAll("\n", "\r\n") + "  \r\n";
    await expect(parseStudioReport(asFile(report), "scores")).resolves.toEqual(report);
    await expect(parseStudioReport(asFile({ ...report, source: source.replaceAll("\r\n", "\n") }), "scores"))
      .rejects.toThrow("指纹");
  });

  it("接受真实格式的失败记录，复核标准输出、退出状态与总体结果", async () => {
    const report = await fixture();
    const row = report.evidence.cases[0];
    row.exitCode = 7;
    row.stderr = "运行中止";
    await expect(parseStudioReport(asFile(report), "scores")).rejects.toThrow("不一致");
    row.passed = false;
    await expect(parseStudioReport(asFile(report), "scores")).rejects.toThrow("总体");
    report.evidence.allPassed = false;
    await expect(parseStudioReport(asFile(report), "scores")).resolves.toEqual(report);
    row.exitCode = 0;
    row.stdout = "答案不同";
    await expect(parseStudioReport(asFile(report), "scores")).resolves.toEqual(report);
  });

  it("拒绝不属于当前练习的证据、裸 ID 和普通实验室报告", async () => {
    const report = await fixture();
    await expect(parseStudioReport(asFile(report), "menu")).rejects.toThrow("另一道");
    await expect(parseStudioReport(asFile(report), "__proto__")).rejects.toThrow("练习");
    await expect(parseStudioReport(asFile({ ...report, evidence: { ...report.evidence, origin: "remote" } }), "scores"))
      .rejects.toThrow("验证来源");
    report.evidence.exerciseId = "scores";
    await expect(parseStudioReport(asFile(report), "scores")).rejects.toThrow("另一道");
    await expect(parseStudioReport(asFile(report.evidence), "scores")).rejects.toThrow("版本");
  });

  it("报告不能自选、遗漏、重排或放宽预设用例", async () => {
    const original = await fixture();
    const cases = original.evidence.cases;
    const wrong = [
      cases.slice(1), [...cases, cases[0]], [...cases].reverse(),
      [{ ...cases[0], label: "自定义" }, ...cases.slice(1)],
      [{ ...cases[0], input: cases[0].input + "\n" }, ...cases.slice(1)],
      [{ ...cases[0], expected: cases[0].expected + "\n", stdout: cases[0].expected + "\n" }, ...cases.slice(1)],
      [{ ...cases[0], match: "contains" }, ...cases.slice(1)],
    ];
    for (const changed of wrong) {
      const file = asFile({ ...original, evidence: { ...original.evidence, cases: changed } });
      await expect(parseStudioReport(file, "scores")).rejects.toThrow("用例");
    }
  });

  it("即使源码哈希吻合，也拒绝错误包、嵌套类或注释与文本块冒充的入口", async () => {
    const packageLine = "package " + scores.packageName + ";";
    const declaration = "public class " + scores.className;
    for (const source of [
      "/* " + packageLine + " */\npackage other;\n" + declaration + " {}",
      packageLine + "\nclass Wrong { " + declaration + " {} }",
      packageLine + '\n// ' + declaration + '\nclass Wrong { String text = """\n' + declaration + '\n"""; }',
    ]) {
      const report = await fixture(scores, source);
      await expect(parseStudioReport(asFile(report), "scores")).rejects.toThrow("顶层");
    }
    const legitimate = packageLine.replaceAll(".", " . ") + "\npublic /* 注释 */ final class " + scores.className + " {}";
    await expect(parseStudioReport(asFile(await fixture(scores, legitimate)), "scores")).resolves.toHaveProperty("source", legitimate);
  });

  it("在读取前检查总字节数，按 UTF-8 限制源码并拒绝损坏的 JSON 和文本", async () => {
    const tooLarge = new File([], "too-large");
    Object.defineProperty(tooLarge, "size", { value: 10_000_001 });
    const read = vi.spyOn(tooLarge, "arrayBuffer");
    await expect(parseStudioReport(tooLarge, "scores")).rejects.toThrow("10 MB");
    expect(read).not.toHaveBeenCalled();

    const correct = await fixture();
    const boundary = correct.source + " ".repeat(128 * 1024 - new TextEncoder().encode(correct.source).length);
    await expect(parseStudioReport(asFile(await fixture(scores, boundary)), "scores")).resolves.toHaveProperty("source", boundary);
    await expect(parseStudioReport(asFile({ ...correct, source: boundary + "文" }), "scores")).rejects.toThrow("128 KiB");
    for (const source of ["", " \n", "\u0000", "\uD800"]) {
      await expect(parseStudioReport(asFile({ ...correct, source }), "scores")).rejects.toThrow("有效文本");
    }
    await expect(parseStudioReport(new File(["{"], "bad"), "scores")).rejects.toThrow("JSON");
    await expect(parseStudioReport(new File([new Uint8Array([0xff])], "bad"), "scores")).rejects.toThrow("UTF-8");
    await expect(parseStudioReport(asFile({ ...correct, version: 2 }), "scores")).rejects.toThrow("版本");
    await expect(parseStudioReport(asFile({ ...correct, future: "extra" }), "scores")).rejects.toThrow("格式");
  });
});

describe("工坊报告的原子合并", () => {
  it("一次写入 namespaced 草稿与实测，连续导入同一内容不改变状态", async () => {
    const report = await fixture();
    const state = createInitialState();
    state.drafts.scores = { code: "原实验室的其他草稿", updatedAt: secondRun };
    state.hints[key] = 2;
    const result = mergeStudioReport(state, report);
    expect(result.drafts[key].code).toBe(report.source);
    expect(result.evidence).toEqual([report.evidence]);
    expect(result.drafts.scores).toEqual(state.drafts.scores);
    expect(result.hints).toEqual(state.hints);
    expect(result.lessons).toEqual({});
    expect(state.evidence).toEqual([]);
    expect(mergeStudioReport(result, report)).toBe(result);
  });

  it("草稿不同时必须明确覆盖，重复 ID 有不同内容时即使允许覆盖也必须拒绝", async () => {
    const report = await fixture();
    const state = createInitialState();
    state.drafts[key] = { code: "最新工作", updatedAt: secondRun };
    expect(() => mergeStudioReport(state, report)).toThrow("确认覆盖");
    expect(state.drafts[key].code).toBe("最新工作");
    expect(state.evidence).toEqual([]);
    const result = mergeStudioReport(state, report, true);
    expect(result.drafts[key].code).toBe(report.source);
    const altered = structuredClone(report);
    altered.evidence.command = "不同命令";
    expect(() => mergeStudioReport(result, altered, true)).toThrow("ID");
    expect(result.evidence).toEqual([report.evidence]);
  });

  it("源码一致时旧实测可加入历史，保留草稿编辑时间和较新的验证", async () => {
    const old = await fixture();
    const recent = structuredClone(old);
    recent.evidence.id = "run-2";
    recent.evidence.createdAt = secondRun;
    const state = mergeStudioReport(createInitialState(), recent);
    const result = mergeStudioReport(state, old);
    expect(result.drafts[key]).toEqual(state.drafts[key]);
    expect(result.evidence.map((item) => item.id)).toEqual(["run-2", "run-1"]);
  });

  it("备份仅保留新实测时也阻止旧源码自动覆盖，重导已收录报告不会暗中恢复旧草稿", async () => {
    const old = await fixture();
    const recent = await fixture(scores, old.source + "\n// 后续调整");
    recent.evidence.id = "run-2";
    recent.evidence.createdAt = secondRun;
    const state = createInitialState();
    state.evidence = [recent.evidence];
    expect(() => mergeStudioReport(state, old)).toThrow("早于");
    const restored = mergeStudioReport(state, old, true);
    restored.drafts[key] = { code: "报告导入后又有编辑", updatedAt: secondRun };
    expect(() => mergeStudioReport(restored, old)).toThrow("覆盖");
    expect(restored.drafts[key].code).toBe("报告导入后又有编辑");
    expect(restored.evidence).toHaveLength(2);
  });

  it("存储容量不足时整个合并失败，不留下孤立草稿", async () => {
    const report = await fixture();
    const state = createInitialState();
    state.evidence = Array.from({ length: 500 }, (_, index) => ({ ...report.evidence, id: "existing-" + index }));
    expect(() => mergeStudioReport(state, report)).toThrow("过多");
    expect(state.drafts[key]).toBeUndefined();
    expect(state.evidence).toHaveLength(500);
  });
});
