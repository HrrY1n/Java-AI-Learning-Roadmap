// 目录构建与内容合法性校验：Catalog 组装的唯一实现。
// 输入全部来自 web/content/ 元数据与仓库 Markdown/Java 权威来源；
// 本模块不做任何写入（写入由 generate-content.mjs CLI 负责）。
import path from "node:path";
import { contentError } from "./errors.mjs";
import {
  javaFiles,
  javaIdentity,
  listJsonFiles,
  readJson,
  readSource,
  requireSection,
  sections,
} from "./load.mjs";

const CONTENT_STATES = ["published", "materials", "draft", "planned"];
const KIND_RANK = { foundation: 0, "deep-dive": 1 };

// 取首个一级标题作为展示标题；去掉代码标记，缺失时使用中性默认名。
export function cleanTitle(markdown) {
  return markdown.match(/^# (.+)$/m)?.[1].replace(/`/g, "") ?? "学习资料";
}

/* ---------- 课程发现与注册 ---------- */

async function loadLessonMetadata(contentRoot, stageEntries) {
  const lessons = [];
  // 只有正式发布的阶段才进行课程发现；materials/draft 阶段的目录不进入 Catalog
  for (const stage of stageEntries.filter(
    (item) => item.contentState === "published",
  )) {
    for (const file of await listJsonFiles(
      contentRoot,
      `lessons/stage${stage.id}`,
    )) {
      const meta = await readJson(contentRoot, `lessons/stage${stage.id}/${file}`);
      lessons.push({ file: `lessons/stage${stage.id}/${file}`, stage, meta });
    }
  }
  return lessons;
}

// 仅发现已发布阶段的课程，读取 Java 源码并校验包、主入口及课程顺序覆盖。
async function buildLessons(repoRoot, contentRoot, stageEntries) {
  const records = await loadLessonMetadata(contentRoot, stageEntries);
  const lessons = [];
  for (const { file, stage, meta } of records) {
    const context = { file, lesson: meta.id };
    for (const field of ["id", "title", "summary", "stageId", "moduleId", "kind", "contentState"])
      if (meta[field] === undefined)
        throw contentError(`课程元数据缺少字段 ${field}`, context);
    if (meta.stageId !== stage.id)
      throw contentError(
        `课程声明的 stageId(${meta.stageId}) 与所在目录/清单(${stage.id})不一致`,
        context,
      );
    if (!["foundation", "deep-dive"].includes(meta.kind))
      throw contentError(`非法课程类型 kind=${meta.kind}`, context);
    const moduleIds = (stage.modules ?? []).map((module) => module.id);
    if (!moduleIds.includes(meta.moduleId))
      throw contentError(
        `moduleId=${meta.moduleId} 不属于 Stage ${stage.id} 已注册的模块（${moduleIds.join("、") || "无"}）`,
        context,
      );
    if (meta.contentState !== "published") continue; // 未发布课程不进入 Catalog
    const codeDirectory = meta.codeDirectory;
    const directoryFiles = await javaFiles(repoRoot, codeDirectory);
    if (directoryFiles.length === 0)
      throw contentError("课程目录中没有 Java 源码", { ...context, codeDirectory });
    const codeContents = [];
    for (const codePath of directoryFiles) {
      const code = await readSource(repoRoot, codePath, context);
      codeContents.push({ codePath, code, ...javaIdentity(code, codePath) });
    }
    // 主文件 = 包含 main 方法的文件（多文件课程）；否则取第一个
    const primary =
      codeContents.find((item) => /public\s+static\s+void\s+main/.test(item.code)) ??
      codeContents[0];
    const codePath = primary.codePath;
    const code = primary.code;
    const markdown = meta.bodyPath
      ? await readSource(repoRoot, meta.bodyPath, context)
      : "";
    // 后端课只显示清单中指定的构建文件、映射和测试，不扫描本地配置或构建目录。
    const moduleFiles = [];
    if (meta.moduleFiles !== undefined) {
      const root = codePath.split("/src/main/java/")[0];
      if (!Array.isArray(meta.moduleFiles) || !/^stages\/stage06_backend_foundations\/(maven-lab|student-api|mybatis-lab)$/.test(root))
        throw contentError("moduleFiles 只能登记在后端模块课程中", context);
      for (const relative of meta.moduleFiles) {
        if (typeof relative !== "string" ||
            !/^(?:pom\.xml|src\/test\/java\/(?:\w+\/)*\w+\.java|src\/main\/resources\/(?:\w+\/)*[\w-]+\.xml)$/.test(relative))
          throw contentError("不支持的模块文件路径", context);
        const file = path.posix.join(root, relative);
        moduleFiles.push({ path: file, code: await readSource(repoRoot, file, context) });
      }
    }
    lessons.push({
      id: meta.id,
      ...(moduleFiles.length ? { moduleFiles } : {}),
      kind: meta.kind,
      stageId: meta.stageId,
      moduleId: meta.moduleId,
      title: meta.title,
      summary: meta.summary,
      sourcePath: meta.bodyPath ?? codePath,
      markdown,
      code,
      codePath,
      ...javaIdentity(code, codePath),
      codeFiles: codeContents.map((item) => ({
        path: item.codePath,
        className: item.className,
        packageName: item.packageName,
        code: item.code,
      })),
      relatedLessonIds: meta.relatedLessonIds ?? [],
      exerciseIds: meta.exerciseIds ?? [],
      predictionIds: meta.predictionIds ?? [],
      steps: (meta.steps ?? []).map(({ label, body }) => ({ label, body })),
    });
  }
  validateLessonOrderCoverage(stageEntries, lessons);
  lessons.sort(canonicalLessonOrder(stageEntries));
  return lessons;
}

/**
 * 规范课程顺序：阶段 → stages.json 模块声明顺序 → 模块内 lessonOrder → 类型 → 字母序。
 * 未声明 lessonOrder 的模块（如 Stage 01）退回原有的 类型+字母序，行为不变。
 */
function canonicalLessonOrder(stageEntries) {
  const stageIndex = new Map(
    stageEntries.map((stage, index) => [stage.id, index]),
  );
  const moduleIndex = new Map();
  const lessonIndex = new Map();
  for (const stage of stageEntries) {
    (stage.modules ?? []).forEach((module, mIdx) => {
      moduleIndex.set(`${stage.id}/${module.id}`, mIdx);
      (module.lessonOrder ?? []).forEach((lessonId, lIdx) => {
        const key = `${stage.id}/${lessonId}`;
        if (lessonIndex.has(key))
          throw contentError(
            `lessonOrder 重复登记课程 ${lessonId}（Stage ${stage.id}）`,
          );
        lessonIndex.set(key, lIdx);
      });
    });
  }
  return (a, b) =>
    (stageIndex.get(a.stageId) ?? 99) - (stageIndex.get(b.stageId) ?? 99) ||
    (moduleIndex.get(`${a.stageId}/${a.moduleId}`) ?? 99) -
      (moduleIndex.get(`${b.stageId}/${b.moduleId}`) ?? 99) ||
    (lessonIndex.get(`${a.stageId}/${a.id}`) ?? 999) -
      (lessonIndex.get(`${b.stageId}/${b.id}`) ?? 999) ||
    KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
    a.id.localeCompare(b.id);
}

/** 声明了 lessonOrder 的模块必须覆盖该模块全部已发布课程，不多不少。 */
function validateLessonOrderCoverage(stageEntries, lessons) {
  for (const stage of stageEntries) {
    for (const module of stage.modules ?? []) {
      if (!module.lessonOrder) continue;
      const declared = new Set(module.lessonOrder);
      const published = lessons.filter(
        (lesson) => lesson.stageId === stage.id && lesson.moduleId === module.id,
      );
      for (const lesson of published) {
        if (!declared.has(lesson.id))
          throw contentError(
            `Stage ${stage.id} 模块 ${module.id} 声明了 lessonOrder 但缺少课程 ${lesson.id}`,
          );
      }
      for (const lessonId of module.lessonOrder) {
        if (!published.some((lesson) => lesson.id === lessonId))
          throw contentError(
            `Stage ${stage.id} 模块 ${module.id} 的 lessonOrder 登记了不存在或未发布的课程 ${lessonId}`,
          );
      }
    }
  }
}

/* ---------- 练习 ---------- */

async function buildExercises(repoRoot, contentRoot, stageEntries) {
  const built = [];
  for (const stage of stageEntries.filter(
    (item) => item.contentState === "published",
  )) {
    for (const file of await listJsonFiles(
      contentRoot,
      `exercises/stage${stage.id}`,
    )) {
      const relative = `exercises/stage${stage.id}/${file}`;
      const meta = await readJson(contentRoot, relative);
      const context = { file: relative, exercise: meta.id };
      if (meta.contentState && meta.contentState !== "published") continue;
      for (const field of [
        "id",
        "title",
        "className",
        "statementAnchor",
        "statementSource",
        "hintSource",
        "todo",
        "cases",
        "referenceFiles",
        "order",
      ])
        if (meta[field] === undefined)
          throw contentError(`练习元数据缺少字段 ${field}`, context);
      // 用例契约校验：对象结构、字段类型、非空、kind 枚举
      if (!Array.isArray(meta.cases) || meta.cases.length < 3)
        throw contentError("练习至少需要 3 组用例（正常/边界/非法）", context);
      for (const [caseIndex, entry] of meta.cases.entries()) {
        const caseContext = { ...context, case: caseIndex + 1 };
        if (
          !entry ||
          typeof entry !== "object" ||
          Array.isArray(entry) ||
          !("label" in entry) ||
          !("input" in entry) ||
          !("expected" in entry) ||
          !("kind" in entry)
        )
          throw contentError(
            "用例必须是包含 label/input/expected/kind 字段的对象",
            caseContext,
          );
        for (const field of ["label", "input", "expected"])
          if (typeof entry[field] !== "string" || entry[field].trim() === "")
            throw contentError(`用例字段 ${field} 必须是非空字符串`, caseContext);
        if (!["normal", "boundary", "invalid"].includes(entry.kind))
          throw contentError(
            `用例 kind 必须是 normal/boundary/invalid，实际 ${entry.kind}`,
            caseContext,
          );
        if (entry.input.length > 100_000 || entry.expected.length > 100_000)
          throw contentError("用例输入/预期输出过长", caseContext);
      }
      const statementSource = await readSource(
        repoRoot,
        meta.statementSource,
        context,
      );
      const preHint = statementSource.split("## 渐进提示")[0];
      const statements = sections(preHint, 2);
      const statement = requireSection(statements, meta.statementAnchor, {
        ...context,
        statementSource: meta.statementSource,
      });
      const hintSectionSource = await readSource(
        repoRoot,
        meta.hintSource,
        context,
      );
      const hintSections = sections(
        hintSectionSource.split("## 渐进提示")[1] ?? "",
        3,
      );
      const hintSection = requireSection(hintSections, meta.statementAnchor, {
        ...context,
        hintSource: meta.hintSource,
      });
      const hints = [
        ...hintSection.body.matchAll(/^- \*\*L[1-4][^*]*\*\*[：:]?\s*(.+)$/gm),
      ].map((match) => match[1].trim());
      if (hints.length !== 4)
        throw contentError(
          `练习必须有四级提示，实际解析到 ${hints.length} 条`,
          context,
        );
      const packageNamePrefix = stage.packageNamePrefix;
      if (!packageNamePrefix)
        throw contentError("阶段清单缺少 packageNamePrefix", {
          stage: stage.id,
        });
      if (!stage.slug)
        throw contentError("阶段清单缺少 slug（stages/ 下的目录名）", {
          stage: stage.id,
        });
      // Java 包段与练习 ID 分离：含连字符的 ID 必须提供 packageSegment；
      // 省略时仅当 ID 本身是合法 Java 标识符才可直接回退。
      const packageSegment = meta.packageSegment ?? meta.id;
      if (!/^[a-z][a-z0-9_]*$/.test(packageSegment))
        throw contentError(
          `Java 包段非法：${packageSegment}（只允许小写字母/数字/下划线，且以字母开头）。请在练习元数据中提供 packageSegment`,
          context,
        );
      const packageName = `${packageNamePrefix}.${packageSegment}`;
      if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(packageName))
        throw contentError(`生成的 Java 包名非法：${packageName}`, context);
      built.push({
        stageId: stage.id,
        order: meta.order,
        exercise: {
        id: meta.id,
        title: statement.title.replace(/^练习 \d+[：:]\s*/, ""),
        sourcePath: meta.statementSource,
        markdown: statement.body.replace(/\n---\s*$/, "").trim(),
        hints,
        starterCode: `package ${packageName};\n\npublic class ${meta.className} {\n    public static void main(String[] args) {\n        // TODO: ${meta.todo}\n    }\n}\n`,
        className: meta.className,
        packageName,
        lessonIds: meta.lessonIds ?? [],
        note: meta.note ?? null,
        needsInput: meta.needsInput === true,
        cases: meta.cases.map(
          ({ label, input, expected, kind }, caseIndex) => ({
            id: `${meta.id}-${caseIndex + 1}`,
            label,
            input,
            expected,
            kind,
          }),
        ),
        referencePaths: (meta.referenceFiles ?? []).map(
          (file) =>
            `stages/${stage.slug}/existing_course/answers/main/java/com/javaroadmap/stage${stage.id}/answers/${file}`,
        ),
        },
      });
    }
  }
  built.sort((a, b) => a.order - b.order);
  return {
    exercises: built.map(({ order, stageId, exercise }) => exercise),
    stageByExercise: new Map(
      built.map(({ stageId, exercise }) => [exercise.id, stageId]),
    ),
    // 锚点仅用于来源文档小节过滤，不进入公开 catalog
    anchorsByExercise: new Map(
      built.map(({ exercise }) => [exercise.id, exercise.statementAnchor ?? ""]),
    ),
  };
}

/* ---------- 预测题与修改题 ---------- */

async function buildPredictionsAndModifications(
  repoRoot,
  contentRoot,
  stageEntries,
) {
  const predictions = [];
  const modifications = [];
  for (const stage of stageEntries.filter(
    (item) => item.contentState === "published",
  )) {
    const relative = `predictions/stage${stage.id}.json`;
    let manifest;
    try {
      manifest = await readJson(contentRoot, relative);
    } catch (error) {
      if (error.code === "ENOENT") continue; // 该阶段暂无预测/修改内容
      throw error;
    }
    const context = { file: relative, stage: stage.id };
    const source = await readSource(repoRoot, manifest.statementSource, context);
    const answers = sections(
      await readSource(repoRoot, manifest.answerSource, context),
      2,
    );
    const answerMap = new Map(
      answers.map((section) => [section.title, section.body]),
    );
    for (const section of sections(source, 3)) {
      const id = section.title.match(/^((?:S\d{2})?[AB]\d+)/)?.[1];
      if (!id) continue;
      const body = section.body.split("\n## ")[0].trim();
      // 预测题以 A 结尾（含阶段命名空间 S02A1），修改题以 B 结尾
      const isPrediction = /A\d+$/.test(id);
      if (isPrediction) {
        const config = manifest.predictions[id];
        if (!config)
          throw contentError(`预测题 ${id} 缺少元数据注册`, context);
        if (config.contentState && config.contentState !== "published")
          continue; // 未发布预测题不进入 Catalog
        const answerBody = answerMap.get(id);
        const textBlocks = [
          ...(answerBody ?? "").matchAll(/```text\n([\s\S]*?)```/g),
        ].map((match) => match[1].trimEnd());
        // V2.1：变体题的"修改后代码"显式化——题面含第二个 java 块即为 modifiedCode；
        // 缺省时 UI 保留 replace("i < 3","i <= 3") 的历史兜底（仅未迁移旧数据会走到）。
        const javaBlocks = [
          ...body.matchAll(/```java\n([\s\S]*?)```/g),
        ].map((match) => match[1].trimEnd());
        const code = javaBlocks[0];
        const modifiedCode = javaBlocks[1];
        if (!code || !textBlocks[0])
          throw contentError(`预测题 ${id} 缺少题面代码或答案块`, context);
        const explanation = answerBody.includes("为什么：")
          ? answerBody.split("为什么：")[1].trim()
          : answerBody.replace(/```text\n[\s\S]*?```/g, "").trim();
        predictions.push({
          id,
          title: section.title.replace(/^(?:S\d{2})?[AB]\d+\s*/, ""),
          sourcePath: manifest.statementSource,
          answerPath: manifest.answerSource,
          code,
          prompt: body.replace(/```java\n[\s\S]*?```\n?/g, "").trim(),
          answer: textBlocks[0],
          explanation,
          lessonIds: config.lessonIds ?? [],
          ...(config.modifiedAnswer ? { modifiedAnswer: textBlocks[1] } : {}),
          ...(config.modifiedAnswer && modifiedCode ? { modifiedCode } : {}),
        });
      } else {
        const config = manifest.modifications[id];
        if (!config)
          throw contentError(`修改题 ${id} 缺少元数据注册`, context);
        if (config.contentState && config.contentState !== "published")
          continue; // 未发布修改题不进入 Catalog
        modifications.push({
          id,
          title: section.title.replace(/^(?:S\d{2})?[AB]\d+\s*/, ""),
          sourcePath: manifest.statementSource,
          markdown: body.split("\n---")[0].trim(),
          lessonIds: config.lessonIds ?? [],
          ...(config.note ? { note: config.note } : {}),
          referencePaths: config.referencePaths ?? [],
        });
      }
    }
  }
  return { predictions, modifications };
}

/* ---------- Stage 知识地图（权威来源仍是仓库文档） ---------- */

async function buildStages(repoRoot, contentRoot) {
  const manifest = await readJson(contentRoot, "stages.json");
  const stageEntries = manifest.stages;
  const seenStageIds = new Set();
  for (const stage of stageEntries) {
    if (seenStageIds.has(stage.id))
      throw contentError(`Stage ${stage.id} 在 stages.json 中重复注册`, {
        stage: stage.id,
      });
    seenStageIds.add(stage.id);
    if (!CONTENT_STATES.includes(stage.contentState))
      throw contentError(
        `contentState 必须是 ${CONTENT_STATES.join("/")}`,
        { stage: stage.id, actual: stage.contentState },
      );
    const seenModuleIds = new Set();
    for (const module of stage.modules ?? []) {
      if (!module.id || !module.title)
        throw contentError("Module 必须包含 id 与 title", {
          stage: stage.id,
        });
      if (seenModuleIds.has(module.id))
        throw contentError(
          `Stage ${stage.id} 存在重复 Module ID：${module.id}`,
          { stage: stage.id },
        );
      seenModuleIds.add(module.id);
    }
  }
  const roadmap = await readSource(repoRoot, "public-roadmap.md");
  const progress = await readSource(repoRoot, "public-progress.md");
  const progressRows = new Map();
  for (const line of progress.split("\n")) {
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    const match = cells[0]?.match(/^(\d{2})\s+(.+)$/);
    if (match)
      progressRows.set(match[1], { title: match[2], status: cells[1] });
  }
  const mapSection = roadmap
    .split("## 统一 14 Stage 知识地图")[1]
    ?.split("\n未开始的阶段")[0];
  if (!mapSection)
    throw contentError("权威路线表（统一 14 Stage 知识地图）未找到");
  const stages = [];
  for (const line of mapSection.split("\n")) {
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    const id = cells[0]?.match(/^(?:\[)?(\d{2})(?:\])?/)?.[1];
    if (!id) continue;
    const entry = stageEntries.find((item) => item.id === id);
    if (!entry)
      throw contentError(`Stage ${id} 未在 web/content/stages.json 注册`);
    const progressRow = progressRows.get(id);
    if (!progressRow) throw contentError(`Stage ${id} 在 public-progress.md 中缺少状态行`);
    const sourcePath = cells[0].match(/\]\(([^)]+)\)/)?.[1];
    stages.push({
      id,
      title: progressRow.title,
      scope: cells[1],
      status: progressRow.status,
      materialState: cells[2],
      ...(sourcePath ? { sourcePath } : {}),
      contentState: entry.contentState,
      modules: entry.modules ?? [],
      building: entry.building ?? false,
      prerequisites: entry.prerequisites ?? "",
      evidence: cells[3],
    });
  }
  if (stages.length !== 14)
    throw contentError(`权威路线必须包含 14 个 Stage，实际解析 ${stages.length}`);
  const registered = stageEntries.map((item) => item.id).sort();
  if (registered.join(",") !== stages.map((item) => item.id).join(","))
    throw contentError("stages.json 注册与权威路线的 Stage 集合不一致");
  return { stages, stageEntries };
}

/* ---------- 只读文档 ---------- */

async function buildDocuments(repoRoot, contentRoot, stages, lessons, extras) {
  const manifest = await readJson(contentRoot, "documents.json");
  const sources = manifest.documents.map(({ id, sourcePath }) => ({
    id,
    sourcePath,
  }));
  for (const stage of stages) {
    if (stage.id !== "01" && stage.sourcePath)
      sources.push({ id: `stage${stage.id}-guide`, sourcePath: stage.sourcePath });
  }
  for (const lesson of lessons.filter((item) => item.kind === "deep-dive"))
    sources.push({ id: `${lesson.id}-source`, sourcePath: lesson.sourcePath });
  sources.push(...extras);
  const documents = [];
  for (const { id, sourcePath, strip } of sources) {
    let markdown = await readSource(repoRoot, sourcePath, { document: id });
    // 练习题面文档中的分级提示只允许出现在实验室，源文档视图一律剥离
    if (
      markdown.includes("## 渐进提示") &&
      (sourcePath.includes("/exercises/") || sourcePath.endsWith("_exercises.md"))
    )
      markdown = markdown.split("## 渐进提示")[0].trim();
    // 整文件来源文档沿用单条发布门禁：未发布小节不进入公开产物
    markdown = stripUnpublishedSections(markdown, strip);
    documents.push({ id, title: cleanTitle(markdown), sourcePath, markdown });
  }
  const documentIds = new Set(documents.map((item) => item.id));
  if (documentIds.size !== documents.length)
    throw contentError("文档 ID 重复", {
      duplicates: documents
        .map((item) => item.id)
        .filter((id, index, all) => all.indexOf(id) !== index),
    });
  return documents;
}

// 题面来源文档按标题分节；未发布的预测/修改/练习小节在此整段剥离，
// 与单条目的 published 门禁保持同一边界，防止 draft 题面经"来源文档"视图泄露。
function stripUnpublishedSections(markdown, strip) {
  if (!strip || !Array.isArray(strip.keep)) return markdown;
  const keep = new Set(strip.keep);
  const lines = markdown.split("\n");
  const kept = [];
  let skipping = false;
  let changed = false;
  for (const line of lines) {
    if (strip.kind === "ids") {
      const match = /^###\s+((?:S\d{2})?[AB]\d+)\b/.exec(line);
      if (match) skipping = !keep.has(match[1]);
      // draft 小节严格是 ### 作用域：跨组的一级/二级标题必须结束跳过，
      // 否则组内最后一个 draft 会吞掉后续分组的标题行。
      else if (/^#{1,2}\s/.test(line)) skipping = false;
    } else {
      const match = /^##\s+(.+?)\s*$/.exec(line);
      if (match) {
        const text = match[1];
        skipping = ![...keep].some(
          (anchor) => text === anchor || text.startsWith(anchor),
        );
      }
    }
    if (skipping) changed = true;
    else kept.push(line);
  }
  return changed ? kept.join("\n") : markdown;
}

/* ---------- 稳定 ID 契约（防静默删除/改名） ---------- */

function checkRegistry(contentRoot, catalog, { allowUnknownIds = false } = {}) {
  let registry;
  try {
    registry = readJsonSync(contentRoot, "registry.json");
  } catch (error) {
    if (error.code === "ENOENT") return; // 测试 fixture 不携带 ID 契约
    throw error;
  }
  const known = new Set(registry.knownIds ?? []);
  const retired = new Set(registry.retired ?? []);
  // suspended：已登记但暂时下线（如 draft 阶段），允许日后回归
  const suspended = new Set(registry.suspended ?? []);
  const renames = registry.renames ?? {};
  const current = new Set([
    ...catalog.lessons.map((item) => item.id),
    ...catalog.exercises.map((item) => item.id),
    ...catalog.predictions.map((item) => item.id),
    ...catalog.modifications.map((item) => item.id),
  ]);
  const problems = [];
  if (!allowUnknownIds)
    for (const id of current)
      if (!known.has(id))
        problems.push(
          `新 ID「${id}」尚未登记进稳定 ID 契约：首次正式发布前请运行 npm run content -- --update-registry 显式登记`,
        );
  for (const id of known)
    if (
      !current.has(id) &&
      !retired.has(id) &&
      !suspended.has(id) &&
      !Object.keys(renames).includes(id)
    )
      problems.push(
        `ID「${id}」从目录中消失：请在 registry.json 显式登记 retired、suspended 或 renames`,
      );
  for (const id of retired)
    if (current.has(id)) problems.push(`已下线 ID「${id}」重新出现`);
  for (const [oldId, newId] of Object.entries(renames)) {
    if (current.has(oldId))
      problems.push(`改名映射中的旧 ID「${oldId}」仍在目录中`);
    if (!current.has(newId))
      problems.push(`改名映射的新 ID「${newId}」不在目录中`);
    // 改名登记只约束目录 ID 集合：用户 IndexedDB 记录以 ID 为键保留原样，
    // 不会（也不应）被构建过程静默改写；见 new-lesson-guide.md 第 9 节。
  }
  for (const id of current)
    if (retired.has(id)) problems.push(`ID「${id}」已登记下线却仍在目录中`);
  if (problems.length) throw contentError("稳定 ID 契约校验失败", { problems });
  return current;
}

// 稳定 ID 校验只依赖单份本地 JSON，使用同步读取让失败直接中断构建。
import { readFileSync } from "node:fs";
function readJsonSync(contentRoot, relative) {
  return JSON.parse(readFileSync(path.resolve(contentRoot, relative), "utf8"));
}

/* ---------- 专题课程加载 ---------- */

// 从独立 Markdown 与 Java 示例目录加载专题课程，避免把全部正文长期复制进 topics.json。
async function buildTopicModules(repoRoot, contentRoot, topics) {
  let manifests = [];
  try {
    const files = await listJsonFiles(contentRoot, "topic-lessons");
    manifests = await Promise.all(
      files.map((file) => readJson(contentRoot, `topic-lessons/${file}`)),
    );
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (manifests.length === 0) return;

  const topicById = new Map(topics.map((topic) => [topic.id, topic]));
  for (const manifest of manifests) {
    const topic = topicById.get(manifest.topicId);
    if (!topic)
      throw contentError(`专题课程清单指向未知 topicId：${manifest.topicId}`, {
        file: manifest.topicId,
      });
    const modules = [];
    for (const rawModule of manifest.modules ?? []) {
      const lessons = [];
      for (const rawLesson of rawModule.lessons ?? []) {
        const context = {
          topic: manifest.topicId,
          module: rawModule.id,
          lesson: rawLesson.id,
        };
        for (const field of ["id", "title", "summary", "status", "kind", "bodyPath"])
          if (rawLesson[field] === undefined)
            throw contentError(`专题课程缺少字段 ${field}`, context);
        if (rawLesson.status !== "published") continue; // 未发布专题课不进入 Catalog
        const markdown = await readSource(repoRoot, rawLesson.bodyPath, context);
        let codeFiles = [];
        if (rawLesson.codeDirectory) {
          const directoryFiles = await javaFiles(repoRoot, rawLesson.codeDirectory);
          if (directoryFiles.length === 0)
            throw contentError("专题 Java 课程目录没有源码", {
              ...context,
              codeDirectory: rawLesson.codeDirectory,
            });
          const codeContents = [];
          for (const codePath of directoryFiles) {
            const code = await readSource(repoRoot, codePath, context);
            codeContents.push({
              codePath,
              code,
              ...javaIdentity(code, codePath),
            });
          }
          const primary =
            codeContents.find((item) =>
              /public\s+static\s+void\s+main/.test(item.code),
            ) ?? codeContents[0];
          codeFiles = codeContents;
          rawLesson.codePath = primary.codePath;
          rawLesson.code = primary.code;
          rawLesson.packageName = primary.packageName;
          rawLesson.className = primary.className;
        }
        lessons.push({
          id: rawLesson.id,
          topicId: manifest.topicId,
          moduleId: rawModule.id,
          title: rawLesson.title,
          summary: rawLesson.summary,
          status: rawLesson.status,
          kind: rawLesson.kind,
          priority: rawLesson.priority,
          bookReference: rawLesson.bookReference,
          stageLinks: rawLesson.stageLinks ?? [],
          sourcePath: rawLesson.bodyPath,
          markdown,
          ...(rawLesson.code ? { code: rawLesson.code } : {}),
          codePath: rawLesson.codePath,
          packageName: rawLesson.packageName,
          className: rawLesson.className,
          codeFiles: codeFiles.map((item) => ({
            path: item.codePath,
            className: item.className,
            packageName: item.packageName,
            code: item.code,
          })),
        });
      }
      modules.push({ ...rawModule, lessons });
    }
    topic.modules = modules;
  }
}

// 只打包课程明确登记的文件。同目录里可能还有读者自己写的 Java 草稿。
async function attachAlgorithmSources(repoRoot, topic) {
  const lessons = topic.modules.flatMap((module) => module.lessons)
    .filter((lesson) => lesson.status === "published");
  const normalize = (text) => text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  const published = new Set();
  for (const lesson of lessons) {
    const context = { topic: topic.id, lesson: lesson.id };
    const { codePath, packageName, className } = lesson;
    const match = /^stages\/topics\/algorithms\/([\w-]+)\//.exec(codePath);
    if (!match || !/^com\.javaroadmap\.algo(?:\.\w+)+$/.test(packageName))
      throw contentError("算法示例目录或包名不正确", context);
    const dir = `${match[0]}${packageName.replaceAll(".", "/")}`;
    async function loadFile(file, name, embedded, label) {
      if (!/^\w+$/.test(name) || file !== `${dir}/${name}.java` || published.has(file))
        throw contentError("算法源码路径不正确或重复", { ...context, file });
      published.add(file);
      const code = await readSource(repoRoot, file, context);
      const identity = javaIdentity(code, file);
      if (identity.packageName !== packageName || identity.className !== name ||
          typeof embedded !== "string" || normalize(embedded) !== normalize(code))
        throw contentError(`算法${label}源码与仓库文件不一致`, { ...context, file });
      return { path: file, ...identity, code };
    }
    lesson.code = (await loadFile(codePath, className, lesson.code, "主")).code;
    const dependencies = [];
    for (const extra of lesson.codeFiles ?? []) {
      if (extra.packageName !== packageName)
        throw contentError("算法辅助类与主类必须同包", { ...context, file: extra.path });
      dependencies.push(await loadFile(extra.path, extra.className, extra.code, "辅助"));
    }
    lesson.codeFiles = dependencies;
  }
}

// JSON.parse 默认允许重复键并静默保留最后一项。逐个扫描结构符号和完整的 JSON
// 字符串，只检查根对象的题目 ID，避免把题干里的标点和选项内容当作键。
function topicCheckMap(raw, file) {
  let checks;
  try {
    checks = JSON.parse(raw);
  } catch (error) {
    throw contentError(`专题题库 JSON 解析失败：${error.message}`, { file });
  }
  if (!checks || typeof checks !== "object" || Array.isArray(checks))
    throw contentError("专题题库必须是按课程 ID 索引的对象", { file });
  let depth = 0;
  const keys = new Set();
  for (const token of raw.matchAll(/("(?:\\.|[^"\\])*")(\s*:)?|([{}\[\]])/g)) {
    if (token[3]) depth += "{[".includes(token[3]) ? 1 : -1;
    else if (depth === 1 && token[2]) {
      const key = JSON.parse(token[1]);
      if (keys.has(key)) throw contentError("同一专题小节重复登记检查题", { file, lesson: key });
      keys.add(key);
    }
  }
  return checks;
}

export async function attachTopicChecks(contentRoot, topics) {
  const files = new Set(await listJsonFiles(contentRoot, "topic-checks"));
  for (const topic of topics) {
    const lessons = (topic.modules ?? []).flatMap((module) => module.lessons ?? [])
      .filter((lesson) => lesson.status === "published");
    const filename = `${topic.id}.json`;
    if (!lessons.length && !files.has(filename)) continue;
    if (!files.delete(filename)) throw contentError("已发布专题缺少检查题文件", { topic: topic.id });
    const file = `topic-checks/${filename}`;
    const checks = topicCheckMap(await readSource(contentRoot, file), file);
    const remaining = new Set(Object.keys(checks));
    for (const lesson of lessons) {
      const context = { file, lesson: lesson.id };
      if (!remaining.delete(lesson.id)) throw contentError("专题小节缺少独立检查题或 ID 重复", context);
      const check = checks[lesson.id];
      const text = (value) => typeof value === "string" && value.trim().length > 0;
      if (!check || !["question", "hint", "why", "transfer"].every((field) => text(check[field])) ||
          !Array.isArray(check.choices) || check.choices.length !== 3 || !check.choices.every(text) ||
          new Set(check.choices.map((option) => option.trim())).size !== 3 ||
          !Number.isInteger(check.answer) || check.answer < 0 || check.answer >= 3)
        throw contentError("专题检查题需要题干、三个不同选项、0–2 的整数答案、提示、解析及迁移任务", context);
      lesson.check = check;
    }
    if (remaining.size) throw contentError("检查题未绑定到本专题已发布小节", { file, lesson: [...remaining].join(", ") });
  }
  if (files.size) throw contentError("检查题文件指向未知专题", { file: [...files].join(", ") });
}

/* ---------- Catalog 组装 ---------- */

// 从内容清单与仓库权威文档组装只读 Catalog；本函数不写磁盘，
// 发布门禁、稳定 ID 契约及资源存在性任一失败即终止构建。
export async function buildCatalog({
  repoRoot,
  contentRoot,
  allowUnknownIds = false,
} = {}) {
  const { stages, stageEntries } = await buildStages(repoRoot, contentRoot);
  const lessons = await buildLessons(repoRoot, contentRoot, stageEntries);
  const { exercises, stageByExercise, anchorsByExercise } =
    await buildExercises(repoRoot, contentRoot, stageEntries);
  const { predictions, modifications } = await buildPredictionsAndModifications(
    repoRoot,
    contentRoot,
    stageEntries,
  );
  const plan = await readSource(repoRoot, "public-plan.md");
  const currentSection = plan.split("## CURRENT")[1]?.split("## NEXT")[0] ?? "";
  const currentTasks = [...currentSection.matchAll(/^\d+\.\s+(.+)$/gm)].map(
    (match) => match[1],
  );
  const workspace = await readJson(contentRoot, "workspace.json");
  let topics = [];
  try {
    const rawTopics = await readJson(contentRoot, "topics.json");
    topics = rawTopics.topics ?? [];
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await buildTopicModules(repoRoot, contentRoot, topics);
  const algorithmTopic = topics.find((topic) => topic.id === "topic-algo");
  if (algorithmTopic) await attachAlgorithmSources(repoRoot, algorithmTopic);
  await attachTopicChecks(contentRoot, topics);
  let onJavaLinks = [];
  try {
    const rawOnJava = await readJson(contentRoot, "on_java_mapping.json");
    onJavaLinks = rawOnJava.links ?? [];
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  let booksIndex = [];
  try {
    const rawBooks = await readJson(contentRoot, "books_index.json");
    booksIndex = rawBooks.books ?? [];
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  // 练习/预测的来源文档视图：按已发布阶段的数据驱动生成（Stage 01 保持既有 ID）
  const extras = [];
  for (const stage of stageEntries.filter(
    (item) => item.contentState === "published",
  )) {
    const stageExercises = exercises.filter(
      (exercise) => stageByExercise.get(exercise.id) === stage.id,
    );
    if (stageExercises.length > 0) {
      extras.push({
        id:
          stage.id === "01"
            ? "exercises-source"
            : `stage${stage.id}-exercises-source`,
        sourcePath: stageExercises[0].sourcePath,
        // 来源文档只保留已发布练习的锚点小节，与单条门禁同边界
        strip: {
          kind: "anchors",
          keep: stageExercises.map(
            (exercise) => anchorsByExercise.get(exercise.id) ?? "",
          ),
        },
      });
    }
    try {
      const manifest = await readJson(
        contentRoot,
        `predictions/stage${stage.id}.json`,
      );
      // 与 buildPredictionsAndModifications 同一宽松语义：缺省视为已发布
      const isPublished = (config) =>
        Boolean(config) && (!config.contentState || config.contentState === "published");
      const keepIds = [
        ...Object.entries(manifest.predictions ?? {}),
        ...Object.entries(manifest.modifications ?? {}),
      ]
        .filter(([, config]) => isPublished(config))
        .map(([id]) => id);
      extras.push({
        id:
          stage.id === "01"
            ? "predictions-source"
            : `stage${stage.id}-predictions-source`,
        sourcePath: manifest.statementSource,
        strip: { kind: "ids", keep: keepIds },
      });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  const documents = await buildDocuments(repoRoot, contentRoot, stages, lessons, extras);
  const referenceSources = [
    ...new Set([
      ...exercises.flatMap((exercise) => exercise.referencePaths),
      ...predictions.map((prediction) => prediction.answerPath),
      // 发布边界：只有正式发布 Stage 的参考文档/参考目录进入公开 Catalog
      ...stageEntries
        .filter((stage) => stage.contentState === "published")
        .flatMap((stage) => stage.referenceDocuments ?? []),
      ...(await Promise.all(
        stageEntries
          .filter((stage) => stage.contentState === "published")
          .flatMap((stage) => stage.referenceRoots ?? [])
          .map((root) => javaFiles(repoRoot, root)),
      )).flat(),
    ]),
  ];
  const references = referenceSources.map((sourcePath, index) => ({
    sourcePath,
    url: `reference/reference-${String(index + 1).padStart(2, "0")}.json`,
  }));
  const catalog = {
    lessons,
    exercises,
    predictions,
    modifications,
    stages,
    documents,
    currentTasks,
    references,
    workspace: {
      currentTaskRoutes: workspace.currentTaskRoutes ?? [],
      reviewPicks: workspace.reviewPicks ?? [],
    },
    topics,
    onJavaLinks,
    booksIndex,
  };
  validateCatalog(catalog);
  await validateResources(repoRoot, catalog);
  checkRegistry(contentRoot, catalog, { allowUnknownIds });
  return catalog;
}

/* ---------- 参考资源存在性 ---------- */

// 发布前逐一确认练习、修改题和懒加载参考引用的仓库文件存在。
async function validateResources(repoRoot, catalog) {
  const problems = [];
  const paths = [
    ...catalog.exercises.flatMap((item) => item.referencePaths),
    ...catalog.modifications.flatMap((item) => item.referencePaths),
    ...catalog.references.map((item) => item.sourcePath),
  ];
  for (const sourcePath of paths) {
    try {
      await readSource(repoRoot, sourcePath, {});
    } catch {
      problems.push(`参考资源缺失：${sourcePath}`);
    }
  }
  if (problems.length)
    throw contentError("参考资源校验失败", { problems });
}

/* ---------- 内容合法性校验 ---------- */

// 跨集合校验 ID、阶段、课程与练习引用；返回问题列表供发布门禁汇总报错。
export function validateCatalog(catalog) {
  const problems = [];
  const lessons = new Map(catalog.lessons.map((item) => [item.id, item]));
  const exercises = new Map(catalog.exercises.map((item) => [item.id, item]));
  const predictions = new Map(
    catalog.predictions.map((item) => [item.id, item]),
  );
  const modifications = new Map(
    catalog.modifications.map((item) => [item.id, item]),
  );
  const all = new Map([...lessons, ...exercises, ...predictions, ...modifications]);
  if (all.size !== catalog.lessons.length + catalog.exercises.length + catalog.predictions.length + catalog.modifications.length) {
    // 列出具体撞名 ID，方便定位是哪个集合之间的冲突
    const allIds = [
      ...catalog.lessons,
      ...catalog.exercises,
      ...catalog.predictions,
      ...catalog.modifications,
    ].map((item) => item.id);
    const duplicates = [
      ...new Set(allIds.filter((id, index) => allIds.indexOf(id) !== index)),
    ];
    problems.push(`存在重复 ID: ${duplicates.join(", ")}`);
  }
  const lessonIds = new Set(lessons.keys());
  for (const lesson of lessons.values()) {
    for (const id of lesson.relatedLessonIds)
      if (!lessonIds.has(id))
        problems.push(`课程 ${lesson.id} 关联了不存在的课程 ${id}`);
    for (const id of lesson.exerciseIds)
      if (!exercises.has(id))
        problems.push(`课程 ${lesson.id} 关联了不存在的练习 ${id}`);
    for (const id of lesson.predictionIds)
      if (!predictions.has(id))
        problems.push(`课程 ${lesson.id} 关联了不存在的预测题 ${id}`);
  }
  for (const activity of [
    ...exercises.values(),
    ...predictions.values(),
    ...modifications.values(),
  ]) {
    if (activity.lessonIds.length === 0)
      problems.push(`${activity.id} 未关联任何课程`);
    for (const id of activity.lessonIds)
      if (!lessonIds.has(id))
        problems.push(`${activity.id} 关联了不存在的课程 ${id}`);
  }
  for (const reference of catalog.references) {
    if (path.isAbsolute(reference.sourcePath))
      problems.push(`参考资源路径必须仓库相对：${reference.sourcePath}`);
  }
  // 专题集合在 topics/booksIndex 两处校验中共用，故提升到块外
  const topicIds = new Set();
  const topicLessonIds = new Set();
  if (Array.isArray(catalog.topics)) {
    const validStatuses = new Set(["published", "building", "materials", "planned"]);
    const stageIds = new Set(catalog.stages.map((s) => s.id));
    for (const topic of catalog.topics) {
      if (topicIds.has(topic.id)) problems.push(`存在重复专题 ID: ${topic.id}`);
      topicIds.add(topic.id);
      if (!validStatuses.has(topic.status))
        problems.push(`专题 ${topic.id} 的状态非法: ${topic.status}`);
      for (const sId of topic.stageLinks ?? []) {
        if (!stageIds.has(sId))
          problems.push(`专题 ${topic.id} 关联了不存在的 Stage ID: ${sId}`);
      }
      for (const module of topic.modules ?? []) {
        if (!validStatuses.has(module.status))
          problems.push(`模块 ${module.id} 的状态非法: ${module.status}`);
        for (const lesson of module.lessons ?? []) {
          if (topicLessonIds.has(lesson.id))
            problems.push(`存在重复专题小节 ID: ${lesson.id}`);
          topicLessonIds.add(lesson.id);
          if (!validStatuses.has(lesson.status))
            problems.push(`小节 ${lesson.id} 的状态非法: ${lesson.status}`);
          // 小节级 stageLinks 与专题级同规则：悬空会让读者页导航 404
          for (const sId of lesson.stageLinks ?? []) {
            if (!stageIds.has(sId))
              problems.push(
                `专题小节 ${lesson.id} 关联了不存在的 Stage ID: ${sId}`,
              );
          }
        }
      }
    }
    // 专题小节与主线课程共用路由/搜索命名空间，撞名会让直达入口歧义
    for (const id of topicLessonIds) {
      if (lessons.has(id))
        problems.push(`专题小节 ID 与主线课程 ID 撞名: ${id}`);
    }
  }
  if (Array.isArray(catalog.onJavaLinks)) {
    for (const link of catalog.onJavaLinks) {
      if (!lessons.has(link.lessonId))
        problems.push(`On Java 8 关联指向不存在的课程: ${link.lessonId}`);
    }
  }
  if (Array.isArray(catalog.booksIndex)) {
    // mainline-java 是 On Java 8 主线核心的固定伪专题引用，允许显式通过
    for (const book of catalog.booksIndex) {
      if (!topicIds.has(book.topicId) && book.topicId !== "mainline-java")
        problems.push(`教材 ${book.id} 指向不存在的专题: ${book.topicId}`);
    }
  }
  if (problems.length) throw contentError("目录校验失败", { problems });
  return catalog;
}
