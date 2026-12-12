# JavaRoadmap Lab

**Learn · Build · Understand**

正式访问：[GitHub Pages](https://hrry1n.github.io/Java-AI-Learning-Roadmap/)。发布流程、线上验证和本地数据迁移见[Pages说明](../docs/javaroadmap_lab/pages.md)。

本地优先的 Java 学习工作台。围绕 Stage 01–06，把仓库课程、预测与修改、独立编程、课程提示和真实运行复盘串起来。网站不自动修改学习者私有维护的真实进度，不把参考实现算作独立完成。

## 环境与启动

需要 Node.js **24.x**（推荐，与 CI 一致）及 npm。阅读、预测、编辑、备份不依赖 JDK 或外部 API；本地运行自己的 Java 需要可用的 JDK，课程继续采用完整 `public static void main(String[] args)` 与显式包声明。

从仓库根目录执行。

Windows PowerShell：

```powershell
Set-Location web
npm ci
npm run dev
```

macOS Terminal：

```bash
cd web
npm ci
npm run dev
```

浏览器打开终端显示的地址，默认是 [http://127.0.0.1:5173](http://127.0.0.1:5173)。开发服务仅监听本机；端口被占用会明确失败，可以关闭占用服务或使用 `npm run dev -- --port 5174`。换端口会换浏览器存储来源，先导出学习备份。按 `Ctrl+C` 停止服务。

`npm ci` 按锁文件安装，不需要模型密钥或账号。`dev` 会先读取仓库生成课程数据；原文改变后重新运行 `npm run content`，需要时刷新页面。

## 一次学习怎么进行

首页或侧栏可进入 [AI 时代如何学编程](../docs/AI时代如何学编程.md)。网页提供六个可交互案例，选错先给线索，答对后解释运行机制并提出迁移任务。未关联编程练习的课程可在“课程辅导”中按当前讲义逐步练习。

1. 在工作台点“开始学习”进入第一课，之后点“继续学习”恢复上次阅读位置。侧栏“学习资料”里保留了[通用学习计划](../public-plan.md)。
2. 阅读 day01–day06 或相关概念深化课，先预测再到本地运行原例；“已阅读”只是阅读记录。
3. 进入“输出预测”填写真实输出，网站按确定答案判断；“条件修改”保留你的预测、观察与复盘。
4. 实验室从 TODO 骨架开始，自己写核心逻辑。草稿自动存到当前浏览器，看到保存成功后再关闭页面。
5. 卡住时逐级打开 L1–L4 课程提示；Debug 与 Review 是内置引导，界面标明未接入真实 AI。
6. 下载 Java 源码，按[本地运行指南](../docs/javaroadmap_lab/local-java.md)用 JDK 执行并导入实测记录；复盘页区分阅读、尝试、提示、参考查看与所列案例结果。

桌面默认 Monaco，手机默认轻量文本输入，可切换语法预览。编辑器提供 Java 语法高亮，**没有 Java 语言服务器、语义补全、编译器或浏览器 JVM**。完整参考源码需要明确确认后加载，不会替换草稿；查看会记录，历史参考的边界缺口另有说明。

## 训练工坊的本地验证

打开[训练工坊](http://127.0.0.1:5173/#/studio/scores)，可在网页保存草稿、查看本题用例、下载 Java 文件。AI 提问提示在浏览器内生成，由你选择是否复制给外部工具，不需要 API 密钥。工坊用 `studio.scores` 等独立标识保存草稿和实测记录，原实验室的同名练习仍使用原来的记录。

**从仓库根目录**在新终端执行。首次初始化时，以下两条 `init` 命令任选一条。第二条的文件路径替换为实际下载位置。

```bash
node web/scripts/studio.mjs init scores
node web/scripts/studio.mjs init scores "下载目录/ScoreStatistics.java"
```

保存 `learning-local/src/com/javaroadmap/lab/stage01/scores/ScoreStatistics.java` 后运行 `node web/scripts/studio.mjs check scores`。题号也可以换为 `calculator`、`menu`、`refactor`。四题分别有 4、9、4、4 组固定输入，覆盖正常、边界和非法情形。工坊为成绩数组和重构提供标准输入适配，菜单按页面给出的固定格式输出。比较时统一换行，忽略行尾空格、制表符和一个末尾换行。行首空格和额外空行仍参与比较。

- 在终端运行 `java -version`、`javac -version` 检查完整 JDK。CLI 优先使用 `JAVA_HOME`，否则使用 `PATH`。只运行自己编写、理解的源码。Java 子进程拥有当前用户权限，超时与输出上限不能隔离文件或网络访问。
- 若导入提示已有草稿，在编辑器里比较下载文件与现有源码，再手动合并。编译失败先看终端诊断，本轮不会生成报告。编译成功但有用例失败时仍会生成报告，可核对对应输入、预期、stdout、stderr 和退出码。
- 回到网页，在同一道题点击 **导入报告**，拖入或选择 `learning-local/<题号>.practice.json`。预览后确认合并。源码不同时先核对差异。报告包含本次运行的完整源码，`learning-local/` 已被 Git 忽略，另行下载或移动的文件也请按个人资料保存。用例通过只说明列出的行为符合约定，方法拆分的质量与取舍还需要自己解释。
- **学习记录**优先推荐当前版本未通过的题，再考虑手动标记和到期练习。首次通过后隔 1 天复习。到期后再通过，间隔依次延长到 3、7、14 天。提前重复运行不会推迟复习。

## 专题怎么练

进入“专题学习”，展开课程目录。每节都有一道自测题。可以先跳到题目写下自己的判断，也可以先读讲义再做。选错会先给线索，答对或主动看解析后，会显示推导和一个改变条件的新任务。把预测、实际结果和原因记在下方的复盘里。

| 想验证的问题 | 在本地打开课程，改变一个条件 |
| --- | --- |
| 二分查找为什么不能一命中就停？ | [查找](http://127.0.0.1:5173/#/topic/topic-algo/algo-binary-search) 与 [边界](http://127.0.0.1:5173/#/topic/topic-algo/algo-binary-boundary) 中查找重复值，再切换为首个或末个命中。 |
| 同一批数据为什么命中次数不同？ | [直接映射缓存](http://127.0.0.1:5173/#/topic/topic-csapp/csapp-memory-hierarchy) 中对比按行、按列，再把 2 行缓存改成 8 行。 |
| 先响应和先完成有什么区别？ | [CPU 调度](http://127.0.0.1:5173/#/topic/topic-ostep/ostep-cpu-scheduling) 中切换策略和时间片，读出作业的首次运行和完成时刻。 |
| 为什么收到重传段后没有多交付数据？ | [TCP 可靠传输](http://127.0.0.1:5173/#/topic/topic-network/net-reliable-tcp) 中让确认丢失，分别跟踪接收窗口、接收端期望和发送端已收 ACK。 |
| 暂存后再编辑，提交里是哪一版？ | [记录修改](http://127.0.0.1:5173/#/topic/topic-git/git-record-changes) 中比较三处版本，再在独立的临时仓库验证。 |

“专题复习”列出上次答错、只看过解析和手动标记的课。点击后会先隐藏上一次选择。答对会移除错题提醒，手动标记由自己取消。自测不会改变阅读标记或个人学习进度文件。模型实验只展示指定假设下的行为，实机验证请按课内命令执行。

“用本课内容向 AI 提问”在浏览器内组合课名、摘要、题干、选项和本次选择。可选提示、排错或变式，预览后自行复制。不会发送到外部服务，也不会自动附上私人复盘、代码草稿或答案解析。

## 备份与 Windows / Mac 迁移

打开顶部“数据与备份”，选择“导出完整备份”。文件包含代码草稿、课程位置、提示等级、预测作答、复盘、实测记录与主题。

在另一台设备用相同项目版本启动网站，选择备份文件，核对数量与时间后确认“合并”或“替换”。合并保留同项较新版本；发生同名草稿差异时会提示，重要版本应先分别备份。替换操作会先触发下载当前记录备份，请保留下载文件。

数据存储在当前站点来源的 IndexedDB 中，不随 Git 同步，不自动跨浏览器或跨设备同步。清理站点数据、隐私模式结束或换端口都可能使当前记录不可见。损坏和不兼容版本会拒绝导入；保存失败会明确提示，当前页面内容仍可导出保护。完整规则见[数据与服务边界](../docs/javaroadmap_lab/data-and-services.md)。

## 构建、测试与预览

以下命令均在 `web/` 运行：

```text
npm run typecheck
npm run check:fonts
npm test
npm run test:e2e
npm run build
npm run check:build
npm run preview
```

首次测试可用 `npx playwright install chromium` 安装浏览器。macOS 已安装 Edge 时，可以直接运行 `PLAYWRIGHT_CHANNEL=msedge npm run test:e2e`，或给 `npm run test:pages` 设置同一变量。浏览器报告默认写入 `web/test-artifacts/`，可由 `LAB_ARTIFACT_DIR` 指定其他位置。Java 验证需要 `java` 和 `javac`。

`npm test` 覆盖数据、服务、内容转换与本地验证工具；`test:e2e` 覆盖实际浏览器流程。`build` 先生成内容并执行严格 TypeScript 检查，再生成 `dist/`。生产预览默认是 [http://127.0.0.1:4173](http://127.0.0.1:4173)。请通过 HTTP 服务访问，不直接双击 `dist/index.html`。

`check:fonts`从生成目录、参考内容和界面文本收集汉字，直接读取自托管 WOFF2 的实际 cmap；新增课程若引入字体外汉字会让构建失败。`check:build`检查构建后的相对入口资源、Monaco/worker、自托管开源字体、懒加载参考文件，以及随字体分发的版权声明与许可证。字体来源、授权边界和本机回退说明见[字体与第三方许可说明](public/licenses/README.md)。网站CI在Ubuntu、Windows、macOS显式配置Node24和Temurin25，运行核心浏览器测试；PR另运行完整视觉扫描。失败日志、截图与trace通过Artifact保留。配置、实测结果与追加main必需检查的步骤见[V1.0质量验收](../docs/javaroadmap_lab/quality_v1/README.md)。

默认浏览器报告仍写入原验收产物目录；新一轮验收应设置独立`LAB_ARTIFACT_DIR`避免覆盖历史。设置`CI=true`时测试生产preview，先执行build；原命令顺序适用于默认开发模式。工具和E2E需要真实JDK；推荐JAVA_HOME指向完整JDK，运行原课程脚本时还应让PATH优先解析到同一JDK。

原 Java 课程回归仍从仓库根执行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\verify_java.ps1
```

```bash
bash scripts/verify_java.sh
```

参考课程回归不生成学生练习证据。具体已经执行的环境、命令、截图与限制见[验收记录](../docs/javaroadmap_lab/validation.md)，此处的可运行命令不代表已经在每种操作系统上实测。

### 其他仓库级命令与 CI 矩阵

| 命令 | 运行位置 | 作用 |
| --- | --- | --- |
| `npm run content` | `web/` | 从仓库 Markdown 与 Java 源文件重新生成课程数据 |
| `npm run verify:practice -- --exercise <id> --source <源码文件> --expect-file <预期输出文件>` | `web/` | 个人练习的单次精确验证；先运行 `npm run content`，替换占位符后按[本地 Java 验证指南](../docs/javaroadmap_lab/local-java.md)生成并导入实测证据 |
| `python scripts/check_links.py`（macOS 用 `python3`） | 仓库根 | 检查仓库 Markdown 相对链接 |
| `git diff --check` | 仓库根 | 检查改动的空白与行尾问题 |

网站 CI 在 Ubuntu / Windows / macOS（Node 24 + Temurin JDK 25）上运行类型检查、测试、生产构建与核心浏览器测试；Java 课程回归在 Windows / macOS（JDK 25，两台学习机的实际版本）运行，详见[验证脚本说明](../scripts/README.md)。推送到受保护的 `main` 时，`web/`、`stages/`、`docs/`、根目录 Markdown 或 Pages 工作流的变化会触发构建、部署和线上检查。详见 [Pages 工作流](../.github/workflows/pages.yml)。

## 静态部署

GitHub Pages使用独立Actions工作流，从受保护的main自动构建、验证、部署并执行线上冒烟。以 `web/` 为构建工作目录执行 `npm ci`、`npm run build`，仅将 `web/dist/` 上传为Pages Artifact；不会提交构建产物或公开本地Java CLI。不要上传源码树中的用户备份、草稿、证据、`node_modules/` 或系统环境文件。

Vite 使用 `base: './'`，页面使用 `#/...` 哈希导航；可以部署到域名根路径或例如 `/lab/` 的静态子目录，无需为课程路由配置服务端重写。保留整个 `dist/` 的相对目录结构，包括编辑器 worker、chunks 和 `reference/`。静态构建已包含当时的课程快照；仓库课程更新后需要重新构建。

新站点来源拥有新的本地存储空间，上线前先从旧地址导出备份，到新地址主动导入。正式托管建议使用 HTTPS，使浏览器指纹计算与下载等能力可用。Java 验证 CLI 留在本机，不能作为静态托管服务器的执行接口。

## 维护入口与范围

- [交付文档索引](../docs/javaroadmap_lab/README.md)：设计、架构、内容、数据与验收。
- [课程接入](../docs/javaroadmap_lab/content.md)：68 课、12 道编程题、25 道预测题、15 道修改题。另有 5 个专题共 91 节。
- [架构](../docs/javaroadmap_lab/architecture.md)：本地数据、内容生成与可替换服务的边界。
- [设计系统](../docs/javaroadmap_lab/design.md)：视觉方向、主题、排版与响应式规则。

`web/.gitignore` 排除依赖、构建、生成课程 JSON、参考资源、测试输出、缓存、环境文件和备份/证据 JSON。只提交源码、配置、锁文件和正式交付文档；课程和个人练习仍按仓库原结构维护。

当前外部能力边界：在线 Java 沙箱、真实模型调用、云同步与多用户账号没有启用。执行器与导师接口已分离；接入需要受控后端、隔离执行、认证、限流与费用控制，密钥不得进入前端源码或 `VITE_*` 环境变量。
