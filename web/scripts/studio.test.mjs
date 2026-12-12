import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = fileURLToPath(new URL("../", import.meta.url));
const exercises = JSON.parse(await readFile(join(web, "src/studio.json"), "utf8"));

// 每个测试创建独立仓库副本，CLI 永远不会进入学习者的 learning-local 目录。
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), "studio-cli-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const name of ["scripts/studio.mjs", "scripts/verify-practice.mjs", "src/studio.json"]) {
    const target = join(root, "web", name);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(web, name), target);
  }
  return {
    root,
    cli: (...args) => {
      const run = spawnSync(process.execPath, [join(root, "web/scripts/studio.mjs"), ...args], { cwd: root, encoding: "utf8", timeout: 60_000 });
      if (run.error) throw run.error;
      return run;
    },
    file: ex => join(root, "learning-local/src", ...ex.packageName.split("."), `${ex.className}.java`),
    report: id => join(root, "learning-local", `${id}.practice.json`),
  };
}

const scores = exercises[0];
test("四份目录共享题号、原有类名与唯一的精确输入输出", () => {
  assert.deepEqual(exercises.map(ex => [ex.id, ex.className]), [
    ["scores", "ScoreStatistics"], ["calculator", "SimpleCalculator"], ["menu", "LearningMenu"], ["refactor", "ScoreRefactor"],
  ]);
  for (const ex of exercises) {
    assert.equal(ex.packageName, `com.javaroadmap.lab.stage01.${ex.id}`);
    assert.match(ex.starterCode, /\/\/ TODO:/);
    assert.equal(new Set(ex.cases.map(c => c.input)).size, ex.cases.length);
    for (const c of ex.cases) assert.ok(c.label && c.input.endsWith("\n") && c.expected);
  }
});

test("init 生成全部可编译模板，用真实 JDK 运行所有预设并记录失败结果", { timeout: 120_000 }, async t => {
  const dir = await setup(t);
  for (const ex of exercises) {
    const init = dir.cli("init", ex.id);
    assert.equal(init.status, 0, init.stderr);
    assert.equal(await readFile(dir.file(ex), "utf8"), ex.starterCode);
    const check = dir.cli("check", ex.id);
    assert.equal(check.status, 1);
    const json = JSON.parse(await readFile(dir.report(ex.id), "utf8"));
    assert.equal(json.version, 1);
    assert.equal(json.source, ex.starterCode);
    assert.equal(json.evidence.exerciseId, `studio.${ex.id}`);
    assert.equal(json.evidence.sourceHash, createHash("sha256").update(json.source).digest("hex"));
    assert.deepEqual(json.evidence.cases.map(({label,input,expected}) => ({label,input,expected})), ex.cases);
    assert.ok(json.evidence.cases.every(c => c.match === "exact" && c.stdout === "" && !c.passed && c.exitCode === 0));
    assert.equal(json.evidence.allPassed, false);
  }
});

test("从下载的 .java 导入，保留源码和行尾；重复初始化或导入不能覆盖", async t => {
  const dir = await setup(t);
  const download = join(dir.root, "我的草稿 (1).java");
  const source = scores.starterCode.replaceAll("\n", "\r\n").replace("public class", "public final class");
  await writeFile(download, source);
  const init = dir.cli("init", "scores", download);
  assert.equal(init.status, 0, init.stderr);
  assert.equal(await readFile(dir.file(scores), "utf8"), source);
  assert.equal(dir.cli("init", "scores").status, 0);
  await writeFile(download, scores.starterCode);
  const duplicate = dir.cli("init", "scores", download);
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /未覆盖/);
  assert.equal(await readFile(dir.file(scores), "utf8"), source);
});

test("拒绝错误题号、错误包名、注释与嵌套同名类、无效编码", async t => {
  const dir = await setup(t), draft = join(dir.root, "Draft.java");
  assert.equal(dir.cli("init", "../outside").status, 1);
  for (const text of [
    scores.starterCode.replace(scores.packageName, "com.example.wrong"),
    `package ${scores.packageName}; // public class ${scores.className}\nclass Other {}`,
    `package ${scores.packageName}; class Outer { public class ${scores.className} {} }`,
    `package ${scores.packageName}; /* public class ${scores.className} {}`,
    scores.starterCode.replace("// TODO:", "// \0 TODO:"),
    Buffer.from([0xff, 0xfe]),
  ]) {
    await writeFile(draft, text);
    assert.equal(dir.cli("init", "scores", draft).status, 1);
    await assert.rejects(readFile(dir.file(scores)), { code: "ENOENT" });
  }
});

test("通过报告绑定实测源码；保留大小写、行首空格与空行；编译失败撤下旧报告", { timeout: 60_000 }, async t => {
  const dir = await setup(t);
  dir.cli("init", "scores");
  // 仅在测试临时目录构造固定响应的桩，以检验 CLI 比较、进程输入和证据格式。
  const answers = scores.cases.map(c => `case ${JSON.stringify(c.input)} -> ${JSON.stringify(c.expected)};`).join("\n");
  const source = `package ${scores.packageName};\npublic class ${scores.className} {
    public static void main(String[] args) throws Exception {
      String input = new String(System.in.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
      String output = switch (input) { ${answers} default -> "其他"; };
      System.out.print(output.replace("\\n", "  \\r\\n") + "\\t\\r\\n");
    }
  }\n`;
  await writeFile(dir.file(scores), source);
  const success = dir.cli("check", "scores");
  assert.equal(success.status, 0, success.stderr + success.stdout);
  const passed = JSON.parse(await readFile(dir.report("scores"), "utf8"));
  assert.equal(passed.source, source);
  assert.equal(passed.evidence.allPassed, true);
  assert.match(passed.evidence.javaVersion, /version/);
  assert.ok(passed.evidence.cases.every(c => c.passed && c.match === "exact"));
  await writeFile(dir.file(scores), source.replace('System.out.print(output.replace', 'System.out.print(" " + output.replace'));
  assert.equal(dir.cli("check", "scores").status, 1);
  assert.equal(JSON.parse(await readFile(dir.report("scores"), "utf8")).evidence.allPassed, false);
  await writeFile(dir.file(scores), source.replace("throws Exception", "throws"));
  const bad = dir.cli("check", "scores");
  assert.match(bad.stderr, /编译失败/);
  assert.equal(bad.status, 1);
  await assert.rejects(readFile(dir.report("scores")), { code: "ENOENT" });
});


test("未闭合文本块仍能交给 JDK 给出编译诊断", async t => {
  const dir = await setup(t), draft = join(dir.root, "Draft.java");
  const source = `package ${scores.packageName}; public class ${scores.className} {
  String text = \"\"\"
  没写完的 Java 文本块
}`;
  await writeFile(draft, source);
  assert.equal(dir.cli("init", "scores", draft).status, 0);
  const check = dir.cli("check", "scores");
  assert.equal(check.status, 1);
  assert.match(check.stderr, /编译失败/);
  await assert.rejects(readFile(dir.report("scores")), { code: "ENOENT" });
});

test("超时、超长的 stdout/stderr 与二进制输出仍保存可导入的逐项失败报告", { timeout: 40_000 }, async t => {
  const dir = await setup(t);
  dir.cli("init", "scores");
  const source = `package ${scores.packageName};
  public class ${scores.className} {
    public static void main(String[] args) throws Exception {
      switch (System.in.read()) {
        case '5' -> Thread.sleep(20000);
        case '1' -> System.out.print("X".repeat(90000));
        case '2' -> System.err.print("Y".repeat(90000));
        default -> { System.out.write(0); System.out.flush(); }
      }
    }
  }`;
  await writeFile(dir.file(scores), source);
  assert.equal(dir.cli("check", "scores").status, 1);
  const bytes = await readFile(dir.report("scores"));
  assert.ok(bytes.length <= 10_000_000);
  const { evidence } = JSON.parse(bytes);
  const [timeout, loud, error, binary] = evidence.cases;
  assert.equal(timeout.exitCode, -1);
  assert.match(timeout.stderr, /运行超时/);
  assert.equal(loud.exitCode, -1);
  assert.match(loud.stderr, /64 KiB/);
  assert.equal(error.exitCode, -1);
  assert.match(error.stderr, /64 KiB/);
  assert.equal(binary.stdout, "␀");
  assert.match(binary.stderr, /NUL/);
  assert.ok(evidence.javaVersion.length <= 2_000);
  for (const c of evidence.cases) {
    assert.equal(c.passed, false);
    assert.ok(c.stdout.length <= 100_000 && c.stderr.length <= 100_000);
    assert.ok(!c.stdout.includes("\0") && !c.stderr.includes("\0"));
  }
});
