import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeOutput, runProcess } from "./verify-practice.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const local = join(root, "learning-local");
const exercises = JSON.parse(await readFile(new URL("../src/studio.json", import.meta.url), "utf8"));
const usage = "用法：node web/scripts/studio.mjs init <id> [下载的.java] 或 check <id>；可选 scores、calculator、menu、refactor。";

const versionCommand = name => process.env.JAVA_HOME
  ? join(process.env.JAVA_HOME, "bin", process.platform === "win32" ? `${name}.exe` : name)
  : name;

async function sourceText(file) {
  const info = await stat(file);
  if (!info.isFile()) throw new Error("请选择普通的 .java 源文件。");
  if (info.size > 128 * 1024) throw new Error("Java 源文件超过 128 KiB，请检查文件选择。");
  const bytes = await readFile(file);
  if (bytes.length > 128 * 1024) throw new Error("Java 源文件超过 128 KiB，请检查文件选择。");
  const text = bytes.toString("utf8");
  if (!Buffer.from(text).equals(bytes)) throw new Error("Java 源文件需要使用 UTF-8 编码。");
  if (text.includes("\0")) throw new Error("Java 源文件含 NUL 字节，请以 UTF-8 文本保存。");
  return text;
}

// 忽略注释、文本块与字符串中的示例声明；另计大括号层级，避免将同名嵌套类认作入口。
function verifyIdentity(source, exercise) {
  const code = source.replace(
    /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\r\n]*|"""(?:\\[\s\S]|(?!""")[^\\])*"""|"(?:\\[\s\S]|[^"\\\r\n])*"|'(?:\\[\s\S]|[^'\\\r\n])*'/g,
    " ",
  );
  const packageName = code.match(/\bpackage\s+([\w$]+(?:\s*\.\s*[\w$]+)*)\s*;/)?.[1].replace(/\s/g, "");
  const tokens = /[{}]|\bpublic\s+(?:(?:final|abstract|strictfp|sealed|non-sealed)\s+)*class\s+([\w$]+)/g;
  let depth = 0, hasClass = false;
  for (const token of code.matchAll(tokens)) {
    if (token[0] === "{") depth++;
    else if (token[0] === "}") depth--;
    else if (depth === 0 && token[1] === exercise.className) hasClass = true;
  }
  if (packageName !== exercise.packageName || !hasClass) {
    throw new Error(`请选择本题源码：package ${exercise.packageName};，顶层 public class ${exercise.className}。`);
  }
}

async function directory(path) {
  try { await mkdir(path); } catch (error) { if (error.code !== "EEXIST") throw error; }
  if (!(await lstat(path)).isDirectory()) throw new Error(`需要普通目录：${relative(root, path)}`);
}

async function workspace(exercise, create) {
  let dir = local;
  for (const part of ["", "src", ...exercise.packageName.split(".")]) {
    if (part) dir = join(dir, part);
    if (create) await directory(dir);
    else if (!(await lstat(dir)).isDirectory()) throw new Error(`需要普通目录：${relative(root, dir)}`);
  }
  return join(dir, `${exercise.className}.java`);
}

async function initialize(exercise, draft) {
  const path = await workspace(exercise, true);
  try {
    const existing = await lstat(path);
    if (!existing.isFile()) throw new Error(`此路径不是普通源码文件：${relative(root, path)}`);
    if (draft) throw new Error(`已有草稿，未覆盖：${relative(root, path)}。可在编辑器中比较两份源码。`);
    console.log(`沿用已有草稿：${relative(root, path)}`);
    return;
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  if (draft && !draft.toLowerCase().endsWith(".java")) throw new Error("请选择从练习页下载的 .java 文件。");
  const source = draft ? await sourceText(resolve(draft)) : exercise.starterCode;
  verifyIdentity(source, exercise);
  // 独占创建，另一个 init 同时到达也不会覆盖已写入的学习者草稿。
  await writeFile(path, source, { flag: "wx", mode: 0o600 });
  console.log(`已初始化：${relative(root, path)}\n验证：node web/scripts/studio.mjs check ${exercise.id}`);
}

async function invalidatePrevious(report, exercise) {
  let stat;
  try { stat = await lstat(report); } catch (error) { if (error.code === "ENOENT") return; throw error; }
  if (!stat.isFile()) throw new Error(`报告路径不是普通文件：${relative(root, report)}`);
  let previous;
  try { previous = JSON.parse(await readFile(report, "utf8")); } catch (error) {
    if (error.code === "ENOENT") return;
    if (!(error instanceof SyntaxError)) throw error;
  }
  if (previous?.version !== 1 || previous.evidence?.exerciseId !== `studio.${exercise.id}`) {
    throw new Error(`报告位置已有其他文件，请先移走：${relative(root, report)}`);
  }
  await rm(report, { force: true });
}

// 证据以 UTF-8 文本导入。让意外打印的 NUL 可见，并保留诊断以提示原始输出包含二进制字节。
function evidenceOutput(result) {
  if (!result.stdout.includes("\0") && !result.stderr.includes("\0")) return result;
  return {
    ...result,
    stdout: result.stdout.replaceAll("\0", "␀"),
    stderr: result.stderr.replaceAll("\0", "␀") + "\n[训练工坊] 原始输出中的 NUL 字节显示为 ␀。",
  };
}

async function check(exercise) {
  const report = join(local, `${exercise.id}.practice.json`);
  // 只撤下该练习工具生成的旧报告。编译错误或缺少 JDK 时不会留下貌似属于本轮的结果。
  await directory(local);
  await invalidatePrevious(report, exercise);
  let sourcePath, source;
  try {
    sourcePath = await workspace(exercise, false);
    if (!(await lstat(sourcePath)).isFile()) throw new Error("练习源码必须是普通文件。");
    source = await sourceText(sourcePath);
  } catch (error) {
    if (error.code === "ENOENT") throw new Error(`未找到草稿，请先运行 node web/scripts/studio.mjs init ${exercise.id}`);
    throw error;
  }
  verifyIdentity(source, exercise);
  const version = await runProcess(versionCommand("java"), ["-version"]);
  if (version.exitCode !== 0) throw new Error(`JDK 检查失败：${version.stderr || version.stdout}`);
  const temp = await mkdtemp(join(tmpdir(), "learning-studio-"));
  const pending = join(local, `.${exercise.id}.${randomUUID()}.tmp`);
  try {
    const file = `${exercise.className}.java`;
    await writeFile(join(temp, file), source);
    await mkdir(join(temp, "out"));
    const compileArgs = ["-encoding", "UTF-8", "-proc:none", "-d", "out", file];
    const compile = await runProcess(versionCommand("javac"), compileArgs, { cwd: temp, timeout: 20_000 });
    if (compile.exitCode !== 0) throw new Error(`编译失败，本次没有生成报告。\n${compile.stderr || compile.stdout}`);
    const runArgs = ["-Dfile.encoding=UTF-8", "-Dstdout.encoding=UTF-8", "-Dstderr.encoding=UTF-8", "-Duser.language=en", "-Duser.country=US", "-cp", "../out", `${exercise.packageName}.${exercise.className}`];
    const cases = [];
    for (const [i, preset] of exercise.cases.entries()) {
      const cwd = join(temp, `case-${i + 1}`);
      await mkdir(cwd);
      const actual = await runProcess(versionCommand("java"), runArgs, { cwd, input: preset.input });
      const passed = actual.exitCode === 0 && normalizeOutput(actual.stdout) === normalizeOutput(preset.expected);
      cases.push({ ...preset, ...evidenceOutput(actual), passed, match: "exact" });
      console.log(`${passed ? "通过" : "未通过"} · ${preset.label}`);
      if (!passed) console.log(`  预期 ${JSON.stringify(preset.expected)}\n  实际 ${JSON.stringify(actual.stdout.slice(0, 450))}（退出码 ${actual.exitCode}）${actual.stderr ? `\n  错误 ${actual.stderr.slice(0, 450)}` : ""}`);
    }
    // 学习存储的版本字段上限为 2,000 字符，仅保留版本行；某些环境另向 stderr 输出启动选项。
    const versionText = normalizeOutput(version.stderr || version.stdout);
    const versionLine = versionText.split("\n").find(line => /^(?:openjdk|java) version\s/i.test(line)) ?? versionText;
    const evidence = {
      id: randomUUID(), exerciseId: `studio.${exercise.id}`, sourceHash: createHash("sha256").update(source).digest("hex"),
      createdAt: new Date().toISOString(), origin: "local-jdk", javaVersion: versionLine.replaceAll("\0", "␀").slice(0, 2_000),
      command: `javac ${compileArgs.join(" ")}\njava ${runArgs.join(" ")}`, cases, allPassed: cases.every(c => c.passed),
    };
    if (await sourceText(sourcePath) !== source) throw new Error("运行期间源码发生变化，请重新验证当前草稿。");
    const content = JSON.stringify({ version: 1, source, evidence }, null, 2) + "\n";
    if (Buffer.byteLength(content, "utf8") > 10_000_000) throw new Error("报告超过网页导入上限 10 MB，请减少调试输出后再验证。");
    await writeFile(pending, content, { flag: "wx", mode: 0o600 });
    await rename(pending, report);
    console.log(`实测 ${cases.filter(c => c.passed).length}/${cases.length} 项通过。报告：${relative(root, report)}`);
    return evidence.allPassed;
  } finally {
    await rm(temp, { recursive: true, force: true });
    await rm(pending, { force: true });
  }
}

async function main(args) {
  const [action, id, draft] = args;
  const exercise = exercises.find(e => e.id === id);
  if (!exercise || !(action === "init" && (args.length === 2 || args.length === 3) || action === "check" && args.length === 2)) throw new Error(usage);
  if (action === "init") await initialize(exercise, draft);
  else if (!await check(exercise)) process.exitCode = 1;
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
