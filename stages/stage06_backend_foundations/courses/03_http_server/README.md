# 原生 Java HTTP 服务：拆开看框架到底替你做了什么

> 对应工程：`stages/stage06_backend_foundations/maven-lab/`
> 代码：`src/main/java/com/javaroadmap/stage06/lab/http/StudentHttpServer.java`（纯 JDK `com.sun.net.httpserver`，零第三方依赖）

## 1. 为什么要手写一遍再学框架

课 5 你会用 Spring MVC 十几行注解写出同样的 REST 接口。如果直接学注解，你记住的是"咒语"；先手写一遍，你才知道每个注解背后**原本是一段什么代码**——学习框架就变成"知道它封装了什么"，而不是"祈祷它有效"。

**一个 HTTP 交互的完整解剖**（本课的全部内容就是这张图）：

```text
请求：  方法(GET/POST/PUT/DELETE) + 路径(/api/students/1) + 请求头 + 请求体
响应：  状态码(200/201/404/500) + 响应头(Content-Type) + 响应体(JSON)
服务器要做的三件事：① 按"方法+路径"分发到处理代码 ② 解析输入/序列化输出 ③ 把异常变成合理的状态码
```

## 2. 读懂分发器：Spring @GetMapping 的"素颜形态"

打开 `StudentHttpServer.java`，从 `handleStudents` 跟进 `dispatch`。JDK 按前缀把请求交给 handler，因此 `/api/studentsXYZ` 也能进入这个 context。程序仍要检查完整路径。

| 请求 | 响应 | 判断依据 |
| --- | --- | --- |
| GET /api/students 或 GET /api/students/1 | 200 + JSON | 集合或已存在的学生 |
| GET /api/students/999 | 404 | 路由有效，仓库没有这个学生 |
| GET /api/students/{id}，id 为 `abc`、`0` 或 `2147483648` | 400 | 单段参数必须是十进制、可装入 int 的正整数 |
| GET /api/students/1/detail 或 GET /api/studentsXYZ | 404 | 路径没有对应的课程路由 |
| POST /api/students | 405，响应头 `Allow: GET` | 路径有效，本课当前只实现 GET |

先匹配集合或单个资源路径，再校验 id 和请求方法，最后查询仓库。查询串与末尾斜杠不影响这个示例的匹配。意外的业务异常会返回统一的 500 JSON；服务器日志保留异常及堆栈。`finally` 中关闭 exchange。

## 3. JSON 字符串为什么需要转义

把含换行或双引号的姓名直接拼进 JSON 会破坏字符串结构。`escape` 逐字符处理引号、反斜杠和全部 U+0000–U+001F 控制字符，普通中文按 UTF-8 输出。可以看 `StudentHttpServerTest` 中带特殊字符的姓名如何往返 HTTP。课 5 用 Jackson 处理序列化和请求体解析。

## 4. 预测运行：--selftest 的三条记录

先在终端进入仓库的 `stages/stage06_backend_foundations/maven-lab/` 目录：

```bash
./mvnw compile
java -cp target/classes com.javaroadmap.stage06.lab.http.StudentHttpServer --selftest
```

Windows PowerShell 将第一行换为 `.\mvnw.cmd compile`。自测在本机随机端口发送三个 GET 请求，结束后释放端口。

预测以下三条输出再对照：

```text
GET /api/students   → 200 [{"id":1,...},{"id":2,...}]
GET /api/students/1 → 200 {...}
GET /api/students/999 → 404 {"error":"学生不存在","id":999}
```

**修改一个条件**：把第三次请求的 id 从 `999` 改为 `abc`，预测输出会从 404 变成什么；再试 `2147483648`。两次都应得到 400。恢复 id 后，把方法从 GET 改成 POST，观察报告的方法名与 405 状态。

## 5. 独立练习：给服务加 DELETE /api/students/{id}

**任务**：单个资源支持 DELETE，存在则删除并返回 204（无响应体），不存在返回 404；集合仍只支持 GET。给单资源不支持的方法返回 `Allow: GET, DELETE`，集合保持 `Allow: GET`。

**验收**：保留三条 GET 自测，在报告末尾新增一次 `DELETE /api/students/1` 和一次 `GET /api/students/1`。两行应依次返回 204 和 404。另向集合和单资源各发一次 POST，对比 `Allow` 响应头。

**提示**：先复用路径分类与 id 校验结果，再在方法分发处区分集合和单个学生；`repository.deleteById` 返回是否删到了数据。`sendResponseHeaders(204, -1)` 表示无体。独立尝试后可对照[参考实现](../../practice/answers/REFERENCE_DELETE.md)。

## 6. 常见误区清单

- 状态码语义混用：找不到资源给 500、参数错误给 404——课 6 会给出完整的语义映射表。
- 忘记 `exchange.close()`：连接泄漏（本例在 finally 里）。
- JSON 拼接不做转义：用户名字里带 `"` 直接产生非法 JSON。
- 把业务逻辑写进分发器：分发器只路由，业务在 Service——课 5 的分层正是从这里自然长出来的。

## 7. 与后面课程的联系

课 4 起，你把同样的接口交给 Spring Boot：路由表变注解、JSON 拼接变 Jackson、异常兜底变 `@RestControllerAdvice`。到课 5 结束时，请回到本文件再读一遍 `handleStudents`——那时你会真正明白"框架封装了什么"这句话的分量。
