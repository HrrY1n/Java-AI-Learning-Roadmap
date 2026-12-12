# Stage 06 第 7 课 · MyBatis 的两种验证方式

`student-api` 演示 HTTP、参数校验和内存 CRUD。`mybatis-lab` 是单独的 Maven 工程，包含七条访问 `lab_students` 的 SQL 与可选的真实数据库实验。Spring Boot 工程尚未提供 MySQL 仓库，设置 Spring profile 也不会把 HTTP 数据写入数据库。

## 先验证接口与 XML 绑定

从仓库根目录运行：

```bash
cd stages/stage06_backend_foundations/mybatis-lab
./mvnw test
```

Windows 使用 `.\mvnw.cmd test`。默认测试只构建 SqlSessionFactory，检查语句注册与参数占位符，无需安装 MySQL。要验证 SQL 执行、生成的主键或回滚，再做下面的实验。

## 在隔离的 MySQL 8 中执行七条 SQL

使用已有的 MySQL 8 测试库和可创建临时表的账号。空库即可，无需导入 Stage 05 脚本。测试创建连接专属的 InnoDB 临时表 `lab_students`，自行生成样本；结束时连接关闭，临时表自动消失。已有同名常驻表也不会被修改。

在上一步的模块目录中设置环境变量。下面使用示例数据库名和用户名，端口、账号和口令按自己的隔离环境填写。在 macOS 的 zsh 中可通过隐藏输入设置口令：

```zsh
export JRL_MYSQL_URL='jdbc:mysql://127.0.0.1:3307/javaroadmap_lab_test'
export JRL_MYSQL_USER='lab_user'
read -rs 'JRL_MYSQL_PASSWORD?测试库口令：'
export JRL_MYSQL_PASSWORD
./mvnw -Dtest=StudentMapperMySqlIT test
unset JRL_MYSQL_PASSWORD
```

Windows PowerShell 可在已配置这三个环境变量的终端运行 `.\mvnw.cmd "-Dtest=StudentMapperMySqlIT" test`。测试用到的 JDBC 驱动由 Maven 提供。显式运行时若缺少配置、数据库无法连接或 SQL 行为与预期不一致，命令会失败。

| 实验动作 | 可观察的结果 |
| --- | --- |
| 插入 S001、按返回的 id 查询、更新再按学号查询 | 自增 id 已回填，学生姓名及更新后的成绩能读回 |
| 批量插入 S002、S003 再列出所有学生 | 两个 id 均已回填，可以查到三条记录 |
| 先写 S004，再尝试重复写入 S001 | 触发 MySQL 唯一约束 1062；回滚后 S004 消失，已提交的三条记录保留 |
| 按 id 删除 S001 | 影响一行，按原 id 再查为空 |

手工对照 Stage 05 时，[约束实验 SQL](../../stages/stage05_mysql_db/sql/01_constraints.sql) 建立的是常驻 `lab_students` 表，种子学号为 `S2026001` 等。[演进项目 SQL](../../stages/stage05_mysql_db/sql/04_student_system.sql) 使用手工指定 id 的 `evo_students` 表。这两个教学脚本会重建各自的表，仅用于相应的独立练习。

## 一次实测结果

2026-12-13 在 macOS ARM64、JDK 25、Connector/J 8.4.0 和隔离的 MySQL 8.4.13.1 上，先运行 Stage 05 的 `verify_mysql.sh`，再运行以上集成测试。五课与学生演进项目均正常结束。重复学号返回 1062，越界分数返回 3819。转账提交后，旧事务的快照仍读到 100，新查询读到 70 和 80。索引实验的同一查询在这份数据上由 ALL 变为 range，估算行数从 500 变为 10，实际计划由优化器选择。

StudentMapperMySqlIT 运行 1 项，通过 1 项。测试前后读取常驻 `lab_students` 表并按主键比对，内容一致。默认 `./mvnw test` 只检查绑定，复现实库结果需单独执行上述命令。
