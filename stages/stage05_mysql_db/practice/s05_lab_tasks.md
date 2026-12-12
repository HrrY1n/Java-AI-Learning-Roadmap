# Stage 05 独立实践任务与 TODO 骨架

> **环境约定**：以下任务全部需要连接**独立的测试库**（如本机端口 3307 的测试容器或 `javaroadmap_lab_test` 库），绝不要指向生产库或个人其他项目数据库。凭据通过环境变量或本地忽略的 `db.local.properties` 传入，禁止写死密码。

## 任务 1：给演进项目补充“按姓名模糊搜索 + 分数区间过滤”（防注入与索引意识）

在 `my_practices/` 复制 `existing_course/src/main/java/com/javaroadmap/stage05/student/` 全部文件并修改包名后：
1. 先在练习副本的 `JdbcStudentRepository` 增加以下方法。如果同时把它加进共享接口 `StudentRepository`，记得让内存与文件实现也履行新契约：
   `List<Student> search(String namePrefix, int minScore, int maxScore);`
2. 实现要求：
   - 必须使用 `PreparedStatement` + `?` 参数绑定（`LIKE ?` 绑定 `namePrefix + "%"`），绝不允许拼字符串；
   - `evo_students` 预设了主键和学号唯一索引。测试姓名前缀匹配时，可以自行给 `name` 建索引，用 `EXPLAIN` 比较建索引前后的计划。固定的非空前缀有机会用于索引范围查找，开头的通配符会失去这个范围边界。
   - 本题可先使用不含 `%` 或 `_` 的姓名前缀。若要求字面匹配这两个字符，还要按 `LIKE` 规则转义；参数绑定本身会保留通配符语义。
   - 校验 `minScore > maxScore` 时直接抛出 `IllegalArgumentException`，不浪费一次无意义查库。
3. **渐进提示（卡住才看）**：
   - L1：用 `LIKE ?` 占位，把 `%` 拼在 `setString(1, prefix + "%")` 的 Java 参数值里，而不是写在 SQL 模板里 `LIKE '?%'`。
   - L2：SQL 中写 `WHERE name LIKE ? AND score BETWEEN ? AND ? ORDER BY id`。
   - L3：先判断 `namePrefix == null`（空串代表匹配全部）以及 `minScore > maxScore` 参数合法性，再去打开连接。
   - L4：`SQLSyntaxErrorException` 通常是因为写成 `LIKE ?%`——记住 `?` 本身已经代表整个字符串字面量，不能在外面再贴 `%`。

## 任务 2：独立实现事务转移/奖学金名额分配（TODO 骨架见下）

打开并复制 [skeleton/ScholarshipTransferLab.java](skeleton/ScholarshipTransferLab.java) 到你的 `my_practices/` 目录下完成并校验：
- **独立实现** `transferQuota(Connection conn, long fromDeptId, long toDeptId, int amount)`：在一个事务中扣减源院系名额并增加目标院系名额；若 `amount <= 0` 或目标院系不存在（`executeUpdate() == 0`！）或扣减后名额不足（`CHECK` 报错），必须**回滚整笔操作**。
- **使用已有助手** `sumAllQuota(Connection conn)` 验证划转成功或回滚后两院系总名额依然守恒（`15`）。

**特别常见漏洞（检验你是否真正理解 JDBC UPDATE）**：如果 `UPDATE ... WHERE id = ?` 的目标 `id` 根本不存在，MySQL **不会报错**，它只是正常返回受影响行数 **`executeUpdate() == 0`**！如果你不检查 `rowsAffected == 1` 就直接 `commit()`，源院系扣了钱却没有加给任何人，钱就丢了！

## 任务 3：索引失效改造与 `EXPLAIN` 验证

第 4 课 `App.java` 会准备 500 行实验数据，结束时删除 `lab_index_bench`。在练习副本中，把追加的 `printExplain` 调用放在第 5 组之后、末尾的 `DROP TABLE` 之前。若选择手工建表，`sql/03_indexes_bench.sql` 只创建空表，需要自行填入样本。

首先记录 `SELECT id, username FROM lab_index_bench WHERE score + 5 >= 95` 的执行计划。建一个以 `score` 为首列的索引，改写成等价的范围条件，再次记录 `type`、`key` 与估算的 `rows`。结合数据分布解释优化器选择了哪条路径，并验证两种条件选出的记录相同。
