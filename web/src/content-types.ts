export interface LessonStep {
  label: string;
  body: string;
}

export interface LessonCodeFile {
  path: string;
  className: string;
  packageName: string;
  code: string;
}

export interface Lesson {
  id: string;
  kind: "foundation" | "deep-dive";
  /** 所属 Stage（V1.2 起提供，用于跨阶段导航与目录分组） */
  stageId: string;
  /** 所属 Module（V1.2 起提供，对应 web/content/stages.json 的 modules） */
  moduleId: string;
  title: string;
  summary: string;
  sourcePath: string;
  markdown: string;
  code: string;
  codePath: string;
  packageName: string;
  className: string;
  /** 课程目录内全部 Java 文件（按路径排序；主入口由 codePath 指定，V1.3 起提供） */
  codeFiles: LessonCodeFile[];
  /** Maven 讲义引用的构建文件、Mapper XML 和测试源码。 */
  moduleFiles?: { path: string; code: string }[];
  relatedLessonIds: string[];
  exerciseIds: string[];
  predictionIds: string[];
  steps: LessonStep[];
}

export interface ExerciseCase {
  id: string;
  label: string;
  input: string;
  expected: string;
  kind: "normal" | "boundary" | "invalid";
}

export interface Exercise {
  id: string;
  title: string;
  sourcePath: string;
  markdown: string;
  hints: string[];
  starterCode: string;
  className: string;
  packageName: string;
  lessonIds: string[];
  cases: ExerciseCase[];
  referencePaths: string[];
  note?: string;
  /** 练习需要 stdin 输入（V1.3 起提供；决定本地运行说明是否包含 --input-file） */
  needsInput?: boolean;
}

export interface Prediction {
  id: string;
  title: string;
  sourcePath: string;
  answerPath: string;
  code: string;
  prompt: string;
  answer: string;
  explanation: string;
  lessonIds: string[];
  modifiedAnswer?: string;
  /** 修改后的代码（V2.1 起显式提供；缺省时 UI 用历史 replace 兜底） */
  modifiedCode?: string;
}

export interface Modification {
  id: string;
  title: string;
  sourcePath: string;
  markdown: string;
  lessonIds: string[];
  referencePaths: string[];
  note?: string;
}

export type ContentState =
  | "published"
  | "materials"
  | "draft"
  | "planned";

export interface StageModule {
  id: string;
  title: string;
}

export interface Stage {
  id: string;
  title: string;
  scope: string;
  status: string;
  materialState: string;
  sourcePath?: string;
  /** 内容发布状态（V1.2 起提供；与学习者的掌握状态无关） */
  contentState: ContentState;
  /** 首批课程已发布、阶段内容仍在持续建设（V1.3 起提供） */
  building?: boolean;
  /** 阶段内专题模块（V1.2 起提供） */
  modules: StageModule[];
  prerequisites: string;
  evidence: string;
}

export interface SourceDocument {
  id: string;
  title: string;
  sourcePath: string;
  /** 正文在 content-bodies.json（V2.1 起懒加载） */
  markdown?: string;
}

export interface ReferenceResource {
  sourcePath: string;
  url: string;
}

export interface WorkspaceConfig {
  /** 工作台 CURRENT 任务逐项对应的站内路由 */
  currentTaskRoutes: string[];
  /** 首页『值得再看一遍』推荐（课程 ID + 展示文案） */
  reviewPicks: Array<{ id: string; label: string }>;
}

export type TopicStatus = "published" | "building" | "materials" | "planned";

export interface BookReference {
  bookTitle: string;
  chapter: string;
  pdfPageStart: number;
  pdfPageEnd: number;
  printPage?: string;
  notes?: string;
}

export interface GitCommandStep {
  command: string;
  explanation: string;
  repoStateBefore: string;
  repoStateAfter: string;
}

export interface TopicCheck {
  question: string;
  choices: string[];
  answer: number;
  hint: string;
  why: string;
  transfer: string;
}

export type LessonPriority = "now" | "next" | "advanced";

export interface TopicLesson {
  id: string;
  topicId: string;
  moduleId: string;
  title: string;
  summary: string;
  status: TopicStatus;
  kind: "concept" | "code" | "interactive-lab" | "command-lab";
  /** 学习优先级只用于导航分层，不构成学习门禁或掌握判定。 */
  priority?: LessonPriority;
  bookReference?: BookReference;
  stageLinks?: string[];
  /** 独立 Markdown 原文的仓库相对路径；内嵌课程没有该字段。 */
  sourcePath?: string;
  /** 主源码文件的仓库相对路径（code 存在时提供，多文件编译命令用） */
  codePath?: string;
  packageName?: string;
  className?: string;
  exercisePrompt?: string;
  exerciseStarter?: string;
  verificationTask?: string;
}

export interface TopicModule {
  id: string;
  title: string;
  description: string;
  status: TopicStatus;
  lessons: TopicLesson[];
}

export interface TopicSourceBook {
  title: string;
  version: string;
  totalPages: number;
  format: string;
}

export interface Topic {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  status: TopicStatus;
  description: string;
  stageLinks: string[];
  sourceBook: TopicSourceBook;
  modules: TopicModule[];
}

export interface OnJavaLink {
  stageId: string;
  lessonId: string;
  topicTitle: string;
  bookChapter: string;
  pdfPages: string;
  overlapType: "full-overlap" | "extension" | "gap-supplement" | "advanced";
  rationale: string;
  modernJdkDiff?: string;
}

export interface BookChapterOutline {
  chapter: string;
  title: string;
  pdfPages: string;
}

export interface BookIndexEntry {
  id: string;
  title: string;
  subtitle: string;
  version: string;
  author: string;
  totalPages: number;
  format: string;
  topicId: string;
  status: "integrated-core" | "integrated-topic" | "indexed-future";
  summary: string;
  keyChapters: BookChapterOutline[];
}

export interface Catalog {
  lessons: Lesson[];
  exercises: Exercise[];
  predictions: Prediction[];
  modifications: Modification[];
  stages: Stage[];
  documents: SourceDocument[];
  currentTasks: string[];
  references: ReferenceResource[];
  /** 工作台固定入口配置（V1.2 起提供） */
  workspace: WorkspaceConfig;
  /** V1.4 新增：专题学习体系 */
  topics: Topic[];
  /** V1.4 新增：On Java 8 补充关联 */
  onJavaLinks: OnJavaLink[];
  /** V1.4 新增：外部权威教材库索引 */
  booksIndex: BookIndexEntry[];
}
