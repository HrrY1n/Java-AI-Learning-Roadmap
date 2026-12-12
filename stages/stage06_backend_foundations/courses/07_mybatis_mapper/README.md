# MyBatis 数据访问：SQL 可见性延续到后端应用

> 配套工程是 `mybatis-lab/`。默认测试解析并注册七条 SQL。准备好隔离的 MySQL 8 后，可单独运行 [真实数据库实验](../../../../docs/overhaul-v2.5/07_DATABASE_INTEGRATION.md) 验证它们的行为。

## 1. 为什么是 MyBatis 而不是 JPA：Stage 05 主线的延续

Stage 05 的立场是"SQL 可见性"：你手写 SQL、理解每一列与每个约束。Spring Data JPA 会把 SQL 藏进"实体关系自动推导"——学习阶段这会切断你与数据库的真实联系。**MyBatis 的核心立场恰好是"SQL 是你的"**：你在 XML/注解里写真实 SQL，MyBatis 只做参数绑定与结果映射两件体力活。

它替代的是课 5 讲过的 JDBC 模板代码：`PreparedStatement` 参数绑定、`ResultSet` 逐列读取、连接资源管理——**替代的是这些体力活，不是 SQL 本身，也不是事务语义**。

## 2. 从 JDBC 到 MyBatis 的对照（同一查询的两种写法）

以 Stage 05 约束实验的 `lab_students` 表为例，JDBC 按 id 查询的写法如下。

```java
PreparedStatement ps = connection.prepareStatement("SELECT id, student_no, name, score, email FROM lab_students WHERE id = ?");
ps.setInt(1, id);
try (ResultSet rs = ps.executeQuery()) {
    if (rs.next()) return new Student(rs.getInt("id"), rs.getString("student_no"), ...);
    return null;
}
```

MyBatis Mapper 版：

```java
public interface StudentMapper {
    @Select("SELECT id, student_no, name, score, email FROM lab_students WHERE id = #{id}")
    Student findById(int id);
}
```

对照读出三层含义：① SQL 一模一样（可见性保持）；② `#{id}` 替代 `?` + `setInt`——**参数绑定仍然是预编译的**，注入防护不变；③ 返回值直接是 Student 对象——`ResultSet` 手工映射被 MyBatis 的自动映射替代（列名 student_no ↔ 驼峰 studentNo 需要 `map-underscore-to-camel-case` 配置，见模块内 mybatis-lab 的配置文件）。

## 3. 读懂本模块的 Mapper（编译验证通过）

`mybatis-lab/` 的 `StudentMapper` 接口包含与 Stage 05 契约对应的语句：按 id 查、按学号查（`findByStudentNo`）、全查、插入（含回填自增 id）、更新分数、删除、批量插入——共 7 条。每条 SQL 都可以在 `xml` 或注解里找到原文——**不看懂 SQL 就写不出 Mapper**，这是它与 JPA 的本质区别。

**事务边界**由调用者控制。独立 MyBatis 模块用 `openSession(false)` 开启手动提交，再调用 `commit()` 或 `rollback()`。真库实验先写入一条新记录，再触发唯一学号冲突；回滚后查询，两次写入都未生效。将来接入 Spring 时可以由事务管理器接管这个边界。

## 4. 本模块在仓库中的位置与验证方式（如实声明）

```text
mybatis-lab/  （独立 Maven 模块：mybatis + mysql-connector-j 依赖）
├── pom.xml                      → ./mvnw compile 通过 = 代码可编译
├── src/main/java/.../StudentMapper.java
└── src/main/resources/com/javaroadmap/stage06/mybatis/StudentMapper.xml
```

在模块目录运行 `./mvnw test` 可以验证 XML 解析与接口绑定。设置三个 JDBC 环境变量后运行 `./mvnw -Dtest=StudentMapperMySqlIT test`，会在真实 MySQL 的临时表上执行增删改查、批量插入和回滚。[命令与验证范围](../../../../docs/overhaul-v2.5/07_DATABASE_INTEGRATION.md)

## 5. 比较现在的两个工程

```text
student-api  → Controller → Service → InMemoryStudentRepository
mybatis-lab  → SqlSession → StudentMapper → lab_students
```

上面是两个独立入口。`student-api` 当前只注册内存仓库。要让 HTTP 查询同一张表，还需要为服务提供实现 `StudentRepository` 的适配层、连接配置和接口契约测试。第 7 课可以先在 Mapper 层观察数据库如何分配 id 和约束唯一学号。

## 6. 排查 SQL 错误（MyBatis 时代的三板斧）

1. **看生成的 SQL**：`logging.level.com.javaroadmap.stage06.mybatis=DEBUG`（将来接入 Spring Boot 后使用）让 MyBatis 打印"Preparing:"与"Parameters:"两行——90% 的绑定错误当场现形（占位符个数、类型、顺序）。
2. **SQL 原文单独执行**：把 Preparing 行的 SQL 拷出来放 MySQL 客户端跑一遍，区分"SQL 错"还是"映射错"。
3. **读异常链**：独立模块先从 `PersistenceException` 往下找，看 JDBC 原因是 SQLIntegrityConstraintViolationException（约束冲突，如唯一学号 → 1062）还是语法错——Stage 05 的错误码知识（1062/3819/1452）在这里全部适用。

## 7. 修改一个条件（静态核对练习）

把 `StudentMapper.xml` 里插入语句的 `student_no` 列名改成 `no`（模拟列名笔误），再 `./mvnw compile`——**编译照样通过**：SQL 字符串编译器不检查。这正是"SQL 可见性"的另一面：错误要到运行时才炸。改回，并用课内"排查三板斧"的第 2 条说明：真库场景下这条错误会在第一次 INSERT 时以 `Unknown column 'no'` 暴露。

## 8. 独立练习与真库接入路线（供拥有 MySQL 环境后执行）

**练习**：对照已实现的 `findByStudentNo`（接口 + XML 两处），给 Mapper 自行补 `countStudents`（`SELECT COUNT(*)`）并把绑定测试的语句断言从 7 条扩到 8 条；完成后再按官方 MyBatis-Spring 文档把真库接入 `student-api` 的 `application-mysql.properties`。（工程综合任务另见 practice/s06_tasks.md 任务 7：给 student-api 加批量导入与整批回滚。）
**真库验证**跟随[课 7 实验说明](../../../../docs/overhaul-v2.5/07_DATABASE_INTEGRATION.md)运行 `StudentMapperMySqlIT`。将其接到 HTTP 服务属于后续练习。

## 9. 常见误区

- 以为 MyBatis 防 SQL 注入靠它自己：防注入的是 `#{}` **预编译参数绑定**；`${}` 是字符串拼接（排序字段白名单场景才用，且必须白名单）。
- 列名驼峰映射不配置就期望自动转换。
- 在 Mapper 里写跨表大 SQL 而不测：SQL 是代码，要有自己的测试（真库后用契约测试复跑）。
- 事务写在 Mapper 里：事务是 Service 层的职责（`@Transactional`），MyBatis 只提供 SqlSession。
