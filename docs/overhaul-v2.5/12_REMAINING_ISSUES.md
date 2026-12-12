# 13 · 遗留问题（V2.5 · 如实声明）

## 一、数据库集成的验证范围

1. `mybatis-lab` 默认校验绑定，在已有 MySQL 8 测试库上可显式运行 `StudentMapperMySqlIT`。已在隔离的 MySQL 8.4 上通过，执行步骤与实测结果见[数据库实验](07_DATABASE_INTEGRATION.md)。
2. `student-api` 的 HTTP 请求由内存仓库处理。连接 MySQL 仍需要 Spring 数据源、仓库适配和真实 HTTP 契约测试。

## 二、教学范围的有意边界（非缺陷）

1. 认证、日志框架配置、Docker 部署、Redis：按 consolidation/04 路线留待后续 Stage。
2. 内存仓库在同一进程内同步分配 id、检查学号和保存记录。服务重启会清空数据。
3. `MyBatisLabApp` 演示 Mapper 绑定；执行真实 SQL 使用独立的集成测试。
4. Stage06 不配 Web 预测题/判题练习（stdout 比对判题器不适用工程任务）：练习走本地工程任务模式（06 文档）。

## 三、测试基建已知事项

1. macOS 无头 Chromium 两类平台行为已有两层容错（Tab-跳过按钮 → programmatic focus 驱动；教材索引 hover 重渲染 → 鼠标移出）。若未来再出现新的 macos 抖动形态，按同一"分类失败形态"模式扩展。
2. E2E CI 覆盖 72 用例（ubuntu/windows/macos 三系统跑全量）——比 V2.4 的方案 B 又进了一步；仍不是"全部用例上全部 OS"（visual 只在 ubuntu）。
3. `.mvn/wrapper/maven-wrapper.properties` 固定 Maven 3.9.9：升级时改一行 distributionUrl。

## 四、上一轮随分支携带的修正

11 个非 Stage06 文件的精度修正（stage01/03/04/05 措辞收敛，来自 V2.4 审计收尾）随 V2.5 提交进入历史——QA 已核验"方向正确无破坏"，清单见 10 文档 §二。
