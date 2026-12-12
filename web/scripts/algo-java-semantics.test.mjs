import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import { mkdtemp, mkdir, rm, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateCatalog } from "./generate-content.mjs";

const exec = promisify(execFile);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const catalog = await generateCatalog({ write: false });

function algoLesson(lessonId) {
  return catalog.topics
    .find((t) => t.id === "topic-algo")
    .modules.flatMap((m) => m.lessons)
    .find((l) => l.id === lessonId);
}

/**
 * 在一次性临时目录中编译并运行指定课程源码，返回真实 stdout。
 * 只做编译运行验证，不修改仓库内任何文件。
 */
async function runLessonApp(relSourceRoot, packageName, probe = null) {
  const sandbox = await mkdtemp(path.join(os.tmpdir(), "algo-semantics-"));
  try {
    const sourceDir = path.join(repoRoot, relSourceRoot, "com");
    const outDir = path.join(sandbox, "out");
    await mkdir(outDir, { recursive: true });
    const javaFiles = [];
    async function collect(dir) {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await collect(full);
        else if (entry.name.endsWith(".java")) javaFiles.push(full);
      }
    }
    await collect(sourceDir);
    if (probe !== null) {
      const probeFile = path.join(sandbox, "BoundaryProbe.java");
      fs.writeFileSync(probeFile, `package ${packageName};
import java.util.Arrays;
public class BoundaryProbe {
  public static void main(String[] args) { ${probe} }
}`);
      javaFiles.push(probeFile);
    }
    await exec("javac", ["-encoding", "UTF-8", "-d", outDir, ...javaFiles], {
      timeout: 60_000,
    });
    const { stdout } = await exec(
      "java",
      [
        "-ea",
        "-Dstdout.encoding=UTF-8",
        "-Dstderr.encoding=UTF-8",
        "-Dfile.encoding=UTF-8",
        "-cp",
        outDir,
        `${packageName}.${probe === null ? "App" : "BoundaryProbe"}`,
      ],
      {
        timeout: 60_000,
        encoding: "utf8",
      },
    );
    return stdout;
  } finally {
    await rm(sandbox, { recursive: true, force: true });
  }
}

test("栈课程括号匹配：普通字符不参与匹配，空串合法，错误闭合与未闭合非法", async () => {
  const stdout = await runLessonApp(
    "stages/topics/algorithms/stack",
    "com.javaroadmap.algo.stack",
  );

  assert.match(stdout, /括号合法性 \{\[\(\)\]\}：true/, "有效嵌套应判定合法");
  assert.match(stdout, /括号合法性 \{\[\(\]\)\}：false/, "错误闭合应判定非法");
  assert.match(stdout, /括号合法性 \(a\)：true/, "(a) 应为 true");
  assert.match(stdout, /括号合法性 \(a：false/, "(a 应为 false");
  assert.match(stdout, /括号合法性 空字符串：true/, "空字符串应视为合法");
  assert.match(stdout, /括号合法性 纯普通字符abc：true/, "纯普通字符应为 true");
});

test("环形队列边界：size 计数法、回绕 FIFO 正确、空/满异常保护且不用 -1 哨兵", async () => {
  const stdout = await runLessonApp(
    "stages/topics/algorithms/queue",
    "com.javaroadmap.algo.queue",
  );

  assert.match(stdout, /队首 peek：100/);
  assert.match(stdout, /出队 pop：100/);
  assert.match(stdout, /回绕后队首出队：200/, "回绕后应按 FIFO 取出 200");
  assert.match(stdout, /队满保护（size == capacity）：队列已满/);
  assert.match(stdout, /队空保护（size == 0）：队列为空/);
  assert.doesNotMatch(stdout, /pop\(\) 返回 -1|返回 -1 表示/);
});

test("队列课程正文：明确区分 size 计数法与预留空位法，并说明 -1 哨兵反模式", () => {
  const lesson = algoLesson("algo-queue");

  assert.match(lesson.markdown, /size 计数法（配套 Java 源码采用）/);
  assert.match(lesson.markdown, /预留空位法（网站交互图解采用）/);
  assert.match(lesson.markdown, /6 个槽位最多同时存放 5 个元素/);
  assert.match(lesson.markdown, /不返回 `-1` 之类的哨兵值/);
  // 正文声称引用源码：类名与源码一致，不再出现与源码矛盾的 ArrayQueue 版本
  assert.match(lesson.markdown, /class CircularQueue/);
  assert.doesNotMatch(lesson.markdown, /class ArrayQueue/);
});

test("栈课程正文：普通字符约定与源码行为一致", () => {
  const lesson = algoLesson("algo-stack");

  assert.match(lesson.markdown, /`\(a\)` 合法/);
  assert.match(lesson.markdown, /`\(a` 因左括号未闭合而非法/);
  assert.match(lesson.markdown, /纯文本 `abc` 合法/);
  assert.match(lesson.markdown, /普通字符（字母、数字等）不参与匹配/);
});

test("时间复杂度正文：全排列归入 O(n!) 而非 O(2^n)", () => {
  const lesson = algoLesson("algo-time-complexity");

  const exponentRow = lesson.markdown
    .split("\n")
    .find((line) => line.includes("$O(2^n)$"));
  assert.ok(exponentRow, "应存在指数阶行");
  assert.doesNotMatch(exponentRow, /全排列/);

  const factorialRow = lesson.markdown
    .split("\n")
    .find((line) => line.includes("$O(n!)$"));
  assert.ok(factorialRow, "应存在阶乘阶行");
  assert.match(factorialRow, /全排列/);
});

// 共享检查器：覆盖有/无修饰符方法、构造器、类声明（见 scripts/lesson-source-check.mjs）
import { collectDeclarations, findMissingDeclarations } from "./lesson-source-check.mjs";

const normalize = (s) => s.replace(/\s+/g, " ").trim();

// 行尾归一化：仓库 blob 统一为 LF，topics.json 内联副本可能带 CRLF。
// Windows 检出（core.autocrlf=true）时工作区与内联恰好同为 CRLF，差异被掩盖；
// Linux CI 检出为 LF 才暴露内联副本的 CRLF。归一化只统一换行符本身，
// 缩进、空格与代码内容仍逐字比较。
const normalizeNewlines = (text) =>
  text.trim().split(String.fromCharCode(13, 10)).join(String.fromCharCode(10));

function fencedJavaBlocks(markdown) {
  const blocks = [];
  const re = /```java\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(markdown)) !== null) blocks.push(m[1]);
  return blocks;
}

test("正文 java 代码块中的每个声明都必须在对应落盘源码中逐个存在（逐方法核对，不允许多选一）", () => {
  const fileMap = {
    "algo-complexity-eval": "stages/topics/algorithms/complexity/com/javaroadmap/algo/complexity/App.java",
    "algo-iteration-recursion": "stages/topics/algorithms/recursion/com/javaroadmap/algo/recursion/App.java",
    "algo-time-complexity": "stages/topics/algorithms/big_o/com/javaroadmap/algo/bigo/App.java",
    "algo-space-complexity": "stages/topics/algorithms/space/com/javaroadmap/algo/space/App.java",
    "algo-array": "stages/topics/algorithms/array/com/javaroadmap/algo/array/App.java",
    "algo-linkedlist": "stages/topics/algorithms/linkedlist/com/javaroadmap/algo/linkedlist/App.java",
    "algo-stack": "stages/topics/algorithms/stack/com/javaroadmap/algo/stack/App.java",
    "algo-queue": "stages/topics/algorithms/queue/com/javaroadmap/algo/queue/App.java",
    "algo-ds-basics": "stages/topics/algorithms/ds_basics/com/javaroadmap/algo/dsbasics/App.java",
    "algo-hash-table": "stages/topics/algorithms/hash_table/com/javaroadmap/algo/hashtable/App.java",
    "algo-binary-tree": "stages/topics/algorithms/binary_tree/com/javaroadmap/algo/binarytree/App.java",
    "algo-heap": "stages/topics/algorithms/heap/com/javaroadmap/algo/heap/App.java",
    "algo-graph": "stages/topics/algorithms/graph/com/javaroadmap/algo/graph/App.java",
    "algo-binary-search": "stages/topics/algorithms/binary_search/com/javaroadmap/algo/binarysearch/App.java",
    "algo-sorting": "stages/topics/algorithms/sorting/com/javaroadmap/algo/sorting/App.java",
    "algo-divide-conquer": "stages/topics/algorithms/divide_conquer/com/javaroadmap/algo/divideconquer/App.java",
    "algo-backtracking": "stages/topics/algorithms/backtracking/com/javaroadmap/algo/backtracking/App.java",
    "algo-dynamic-programming": "stages/topics/algorithms/dynamic_programming/com/javaroadmap/algo/dynamicprogramming/App.java",
    "algo-greedy": "stages/topics/algorithms/greedy/com/javaroadmap/algo/greedy/App.java",
    "algo-deque": "stages/topics/algorithms/deque/com/javaroadmap/algo/deque/App.java",
    "algo-bst": "stages/topics/algorithms/bst/com/javaroadmap/algo/bst/App.java",
    "algo-balanced-tree": "stages/topics/algorithms/avl/com/javaroadmap/algo/avl/App.java",
    "algo-heap-topk": "stages/topics/algorithms/heap_topk/com/javaroadmap/algo/heaptopk/App.java",
    "algo-binary-boundary": "stages/topics/algorithms/binary_boundary/com/javaroadmap/algo/binaryboundary/App.java",
    "algo-selection-heapsort": "stages/topics/algorithms/selection_heapsort/com/javaroadmap/algo/selectionheapsort/App.java",
    "algo-non-comparison-sort": "stages/topics/algorithms/non_comparison_sort/com/javaroadmap/algo/noncomparisonsort/App.java",
    "algo-backtracking-subset": "stages/topics/algorithms/subset_sum/com/javaroadmap/algo/subsetsum/App.java",
    "algo-dp-knapsack": "stages/topics/algorithms/knapsack/com/javaroadmap/algo/knapsack/App.java",
    "algo-edit-distance": "stages/topics/algorithms/edit_distance/com/javaroadmap/algo/editdistance/App.java",
  };

  let checkedDecls = 0;
  for (const [lessonId, relFile] of Object.entries(fileMap)) {
    const lesson = algoLesson(lessonId);
    const blocks = fencedJavaBlocks(lesson.markdown);
    assert.ok(blocks.length > 0, `${lessonId} 正文应包含 java 代码块`);
    const source = normalize(fs.readFileSync(path.join(repoRoot, relFile), "utf8"));

    for (const block of blocks) {
      const decls = collectDeclarations(block);
      assert.ok(
        decls.length > 0,
        `${lessonId} 的 java 代码块应至少包含一个方法或类声明`,
      );
      for (const decl of decls) {
        assert.ok(
          source.includes(decl),
          `${lessonId} 正文声明「${decl}」在源码 ${relFile} 中不存在（名称、参数或返回类型不一致）`,
        );
        checkedDecls++;
      }
    }
  }
  // 确认本测试真的逐方法核对到了足量声明，而不是静默空转
  assert.ok(checkedDecls >= 40, `逐方法核对应覆盖至少 40 个声明，实际 ${checkedDecls}`);
});

test("一致性检查的正反例：篡改正文声明必须能被发现", () => {
  // 反例 1：方法名被改动
  const doctoredName = fencedJavaBlocks(algoLesson("algo-stack").markdown)[0]
    .replace("isValidParentheses", "isBalancedBrackets");
  const stackSource = normalize(
    fs.readFileSync(path.join(repoRoot, "stages/topics/algorithms/stack/com/javaroadmap/algo/stack/App.java"), "utf8"),
  );
  const missing1 = findMissingDeclarations(
    "```java\n" + doctoredName + "\n```",
    stackSource,
  );
  assert.ok(missing1.length > 0, "方法名被篡改后必须检出不一致");
  assert.match(missing1[0], /isBalancedBrackets/);

  // 反例 2：参数列表被改动
  const doctoredParams = fencedJavaBlocks(algoLesson("algo-array").markdown)[0]
    .replace("insert(int[] arr, int size, int index, int element)", "insert(int[] values, int len, int pos, int val)");
  const arraySource = normalize(
    fs.readFileSync(path.join(repoRoot, "stages/topics/algorithms/array/com/javaroadmap/algo/array/App.java"), "utf8"),
  );
  const missing2 = findMissingDeclarations(
    "```java\n" + doctoredParams + "\n```",
    arraySource,
  );
  assert.ok(missing2.length > 0, "参数列表被篡改后必须检出不一致");

  // 正例：真实课程应全部通过（findMissingDeclarations 返回空数组）
  for (const lessonId of ["algo-stack", "algo-array", "algo-queue"]) {
    const lesson = algoLesson(lessonId);
    const relFile = {
      "algo-stack": "stages/topics/algorithms/stack/com/javaroadmap/algo/stack/App.java",
      "algo-array": "stages/topics/algorithms/array/com/javaroadmap/algo/array/App.java",
      "algo-queue": "stages/topics/algorithms/queue/com/javaroadmap/algo/queue/App.java",
    }[lessonId];
    const missing = findMissingDeclarations(
      lesson.markdown,
      fs.readFileSync(path.join(repoRoot, relFile), "utf8"),
    );
    assert.deepEqual(missing, [], `${lessonId} 真实课程不应有不一致声明`);
  }
});

test("链表课程展示两个同包源码文件，且正文说明必须一起编译", () => {
  const lesson = algoLesson("algo-linkedlist");
  assert.ok(Array.isArray(lesson.codeFiles) && lesson.codeFiles.length === 1);
  const nodeFile = lesson.codeFiles[0];
  assert.equal(nodeFile.className, "ListNode");
  assert.equal(nodeFile.packageName, "com.javaroadmap.algo.linkedlist");
  assert.match(nodeFile.code, /public class ListNode/);
  // 比较前对两份源码做一致的 CRLF/CR/LF 归一化，内容仍严格逐字比较。
  assert.equal(
    normalizeNewlines(nodeFile.code),
    normalizeNewlines(
      fs.readFileSync(path.join(repoRoot, nodeFile.path), "utf8"),
    ),
  );
  assert.match(lesson.markdown, /两个同包文件/);
  assert.match(lesson.markdown, /一起编译/);
});

test("数组课程如实说明固定容量边界：满时抛异常，扩容是动态数组封装层行为", () => {
  const lesson = algoLesson("algo-array");
  assert.match(lesson.markdown, /固定容量/);
  assert.match(lesson.markdown, /并不会自动扩容|不会自动扩容/);
  assert.match(lesson.markdown, /新建一个更大的数组并把旧元素整体复制过去/);
  const source = fs.readFileSync(
    path.join(repoRoot, "stages/topics/algorithms/array/com/javaroadmap/algo/array/App.java"),
    "utf8",
  );
  assert.match(source, /本示例是固定容量数组/);
  assert.match(source, /IndexOutOfBoundsException/);
  assert.doesNotMatch(source, /物理地址空间/);
  assert.match(source, /模拟值/);
});

test("基数排序与非比较排序：支持五位数边界与非负前置校验，负数被明确拦截", async () => {
  const stdout = await runLessonApp(
    "stages/topics/algorithms/non_comparison_sort",
    "com.javaroadmap.algo.noncomparisonsort",
  );
  assert.match(stdout, /五位数边界：\[9, 10000, 54321\]/);
  assert.match(stdout, /负数拦截：基数排序（当前实现）仅支持非负整数，收到负数：-1/);
});


test("算法讲义中的精简 Java 示例可与登记的辅助类一起独立编译", async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "jrl-excerpts-"));
  try {
    const files = [];
    const topic = catalog.topics.find((item) => item.id === "topic-algo");
    for (const lesson of topic.modules.flatMap((module) => module.lessons)) {
      if (lesson.status !== "published") continue;
      const fence = lesson.markdown.match(/```java\n([\s\S]*?)\n```/);
      if (!fence || fence[1].trim() === lesson.code.trim()) continue;
      const dir = lesson.id;
      await mkdir(path.join(temp, dir));
      for (const source of [{ className: lesson.className, code: fence[1] }, ...lesson.codeFiles]) {
        const relative = path.join(dir, source.className + ".java");
        fs.writeFileSync(path.join(temp, relative), source.code);
        files.push(relative);
      }
    }
    assert.ok(files.length > 0);
    await exec("javac", ["-encoding", "UTF-8", "--release", "17", "-d", "out", ...files], { cwd: temp, timeout: 30000 });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

// 探针与相应课程同包，允许通过配套类的方法验证可复现的边界输入。
const boundaryCases = [
  ["recursion", "recursion", `
    assert App.sumByLoop(65535) == 2147450880;
    assert App.sumByRecursion(5) == App.sumByLoop(5);
    assert App.fib(0) == 0 && App.fib(7) == 13;
    try { App.sumByLoop(Integer.MAX_VALUE); throw new AssertionError("计数器回绕"); }
    catch (IllegalArgumentException expected) { }
    try { App.sumByRecursion(65536); throw new AssertionError("求和超出 int"); }
    catch (IllegalArgumentException expected) { }
    try { App.fib(47); throw new AssertionError("第 47 项超出 int"); }
    catch (IllegalArgumentException expected) { }
  `],
  ["selection_heapsort", "selectionheapsort", `
    for (int[] a : new int[][]{{}, {5}, {7, 7, -5, Integer.MAX_VALUE, 0, Integer.MIN_VALUE}}) {
      int[] reference = a.clone();
      Arrays.sort(reference);
      App.heapSort(a);
      assert Arrays.equals(a, reference);
    }
  `],
  ["hash_table", "hashtable", `
    App.SimpleHashMap table = new App.SimpleHashMap(1);
    table.put("Aa", 1);
    table.put("BB", 2);
    table.put("Aa", 3);
    assert table.get("Aa") == 3 && table.get("BB") == 2;
    assert table.get("unknown") == null && table.maxChainLength() == 2;
    try { new App.SimpleHashMap(0); throw new AssertionError("桶数必须为正"); }
    catch (IllegalArgumentException expected) { }
  `],
  ["complexity", "complexity", `
    assert App.sumConstant(0) == 0;
    assert App.sumConstant(3_037_000_499L) == 4_611_686_016_981_624_750L;
    try { App.sumConstant(3_037_000_500L); throw new AssertionError("乘积溢出必须被报告"); }
    catch (ArithmeticException expected) { }
  `],
  ["space", "space", `
    assert App.constantSpace(new int[]{Integer.MIN_VALUE}) == Integer.MIN_VALUE;
    try { App.constantSpace(new int[0]); throw new AssertionError("空数组没有最大值"); }
    catch (IllegalArgumentException expected) { }
  `],
  ["array", "array", `
    int[] values = {2, 3, 4};
    try { App.remove(values, 4, 0); throw new AssertionError("无效长度"); }
    catch (IndexOutOfBoundsException expected) { }
    assert Arrays.equals(values, new int[]{2, 3, 4});
  `],
  ["heap_topk", "heaptopk", `
    int[] data = {-8, -2, -2};
    assert Arrays.equals(App.topK(data, 5), new int[]{-8, -2, -2});
    assert Arrays.equals(App.topK(data, 2), new int[]{-2, -2});
    assert App.topK(data, 0).length == 0 && App.topK(new int[0], 3).length == 0;
    try { App.topK(data, -1); throw new AssertionError("负 k"); }
    catch (IllegalArgumentException expected) { }
  `],
  ["divide_conquer", "divideconquer", `
    int[] splits = {0};
    assert App.rangeSum(new int[0], 0, -1, splits) == 0 && splits[0] == 0;
    assert App.rangeSum(new int[]{2, -1, 8}, 0, 2, splits) == 9 && splits[0] == 2;
  `],
  ["dynamic_programming", "dynamicprogramming", `
    assert App.climbStairs(0) == 1 && App.climbStairs(45) == 1_836_311_903;
    try { App.climbStairs(46); throw new AssertionError("int 溢出"); }
    catch (IllegalArgumentException expected) { }
    assert App.coinChange(new int[0], 0) == 0 && App.coinChange(new int[0], 1) == -1;
    assert App.coinChange(new int[]{3, 4}, 6) == 2;
    try { App.coinChange(new int[]{-1}, 2); throw new AssertionError("非法面额"); }
    catch (IllegalArgumentException expected) { }
  `],
  ["knapsack", "knapsack", `
    assert App.knapsack01(new int[]{2}, new int[]{5}, 4) == 5;
    assert App.unboundedKnapsack(new int[]{2}, new int[]{5}, 4) == 10;
    try { App.unboundedKnapsack(new int[]{0}, new int[]{5}, 4); throw new AssertionError("无限价值"); }
    catch (IllegalArgumentException expected) { }
  `],
  ["greedy", "greedy", `
    int[][] intervals = {{0, Integer.MAX_VALUE}, {Integer.MIN_VALUE, -1}};
    assert App.selectActivities(intervals).size() == 2;
    assert App.selectActivities(new int[][]{{0, 1}, {1, 2}}).size() == 2;
  `],
];
for (const [directory, packageSuffix, probe] of boundaryCases) {
  test(`真实 Java 边界输入：${directory}`, async () => {
    await runLessonApp(`stages/topics/algorithms/${directory}`, `com.javaroadmap.algo.${packageSuffix}`, probe);
  });
}
