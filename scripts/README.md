# 课程验证脚本

一组不依赖 Maven/Gradle 的轻量验证入口：逐条编译、运行仓库里的 Java 课程程序并校验输出，用于防止参考示例在改动后悄悄坏掉。两个脚本语义完全一致，任选其一：

```powershell
# Windows PowerShell
powershell -ExecutionPolicy Bypass -File scripts\verify_java.ps1
```

```bash
# macOS / Windows Git Bash
bash scripts/verify_java.sh
```

环境要求只有 JDK 17+（本机 JDK 25 已验证；macOS 使用系统自带 bash 3.2 即可运行）。

文档改动另跑 `python scripts/check_links.py`（macOS 使用 `python3`）与 `git diff --check`。链接脚本检查本地 Markdown 目标是否存在，不校验外部网页或标题锚点。

修改 Bash 超时逻辑时，再跑 `python scripts/test_verify_timeout.py`（macOS 使用 `python3`；Windows 需 Git for Windows）。该回归在带空格的临时目录里使用 CRLF 清单：验证运行 4 秒的程序不会被提前结束，运行 60 秒的程序会按 30 秒限制终止，并检查子进程已退出、原有笔记与 `out/` 内文件保持原样。

## 其他验证入口

- 后端模块使用 JDK 21+。运行 `bash scripts/verify_stage06.sh` 会依次测试三个 Maven 工程。第一次启动需要联网，默认无需数据库。真实 SQL 另按[数据库实验指南](../docs/overhaul-v2.5/07_DATABASE_INTEGRATION.md)运行。
- 在已安装 `requirements.txt` 的 Python 虚拟环境中运行 `python scripts/test_rag_examples.py`，验证中文检索、原文引用、无命中、索引更新和网页输入。可选的原生 FAISS 测试只在安装了 `faiss-cpu` 时运行。
- 进入 `web` 运行 `npm test`，再运行 `npm run build` 和 `npm run check:build`。浏览器验证见[网页说明](../web/README.md)。

## 专题 Java 示例

macOS 在仓库根目录运行 `python3 scripts/verify_topic_java.py`，Windows 使用 `py -3 scripts/verify_topic_java.py`。需要 Python 3 和 PATH 中的 JDK 17+。脚本从 `stages/topics/` 发现各专题的 `App.java`，同时编译同包辅助类、核对包路径和重复类，并以 Java 17 为编译目标。每个入口在独立临时工作目录运行，最长 30 秒。全程使用 Python 标准库和本地 JDK。

算法示例复用清单的关键输出。CSAPP、OSTEP 和网络示例还会核对回显、HTTP 状态与正文、UDP 数据报、原子计数、调度时间和日志恢复等。三个联网示例使用回环地址与临时端口，需要本机允许绑定 127.0.0.1。输出中的随机竞争结果和运行耗时不作为固定答案。新增专题入口时请为它登记关键输出，遗漏断言会在运行前报出。

## Java 示例怎样验证

1. 每条清单记录分配一个独立的临时目录，只复制该课程的 Java 源文件并保留相对包路径。源码根下的 `out/`、`data/` 与 `target/` 不参与复制。即使多个入口共用源码根，它们也分别编译运行。
2. 在副本内执行 `javac -encoding UTF-8 -d out`，以副本为工作目录运行指定主类并校验输出；读取自身源码的课程仍能按相对路径找到文件。交互输入来自清单指定的 `scripts/fixtures/`，每项有 30 秒超时。
3. 退出脚本时释放本次临时目录。清单第 4 列记录该课程可能产生的文件，便于阅读；不会据此删除工作区里的笔记、数据或编译输出。需要新样本输入时，将它作为显式 fixture 随课程维护。
4. 结尾输出 `N 通过 / M 失败`，失败时退出码为 1（可接 CI）。

manifest 每列含义见文件头注释；修改课程输出后同步更新对应行。Windows 上脚本强制要求输出 UTF-8（`-Dstdout.encoding=UTF-8`），否则中文预期会因控制台 GBK 而误报——这正是 [跨平台问题排查](../docs/跨平台问题排查.md) 第 7 条记录的问题。

## 有意不验证的内容

- `existing_course/answers/`：练习参考答案，供完成后对照；不作为参考实现的回归对象，也不应提前阅读。
- 各 Stage 的 `my_practices/`（个人练习）：你的代码可能长期处于未完成状态，验证脚本不应把它当作失败。个人练习的验证方式是练习文档里给出的手工验收清单。
- 故意设置的思考题输出（如"先预测再运行"）：教学价值在于你自己跑出来的结果。

通过验证只说明**参考代码能编译、能运行、输出符合记录**；它不代表掌握了知识，也不改变 学习者私有维护的真实进度 的任何状态。

## 平台说明（诚实边界）

- 清单当前含 108 项：Stage 01 共 19 项、Stage 02 共 24 项、Stage 03 共 28 项、Stage 04 共 5 项、专题共 32 项（算法 29，CSAPP、网络和 OSTEP 各 1）。运行结果以每次实际执行的 `verify_java.sh` / `verify_java.ps1` 输出为准，不将历史记录当作本次结果。
- macOS 使用系统自带的 Bash 3.2。Bash 版自行轮询并执行超时终止，不依赖外部 `timeout` 命令，也不降级为无限等待。`.ps1` 保留 UTF-8 BOM，Windows PowerShell 5.1 可正确读取中文；macOS 使用 `.sh` 版。
- GitHub Actions 工作流见 [verify.yml](../.github/workflows/verify.yml)：`main` 分支 push、Pull Request 和手动触发运行 Windows/macOS 检查（JDK 25，两台学习机的实际版本；不再跑 21 基线，文档最低要求 JDK 17+ 以本机验证为准）。配置存在不代表已通过，首次推送后必须查看真实结果；云端 macOS 通过也不能替代自己的 MacBook 实机验证。
