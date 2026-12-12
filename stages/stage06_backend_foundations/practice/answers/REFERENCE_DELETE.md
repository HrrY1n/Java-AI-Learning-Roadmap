# 课 3 独立练习参考实现：DELETE /api/students/{id}

> 用途：完成自己的实现并验证后对照。先自己写——直接抄会失去本练习的全部价值。

## 在单资源路径上分发 DELETE

进入 `dispatch` 的方法判断时，`collection` 已区分集合和单个学生，单资源的 id 也已通过校验。在 `String method = exchange.getRequestMethod();` 之后、现有 GET 方法检查之前加入以下分支：

```java
if (!collection && "DELETE".equals(method)) {
    if (repository.deleteById(id)) {
        exchange.sendResponseHeaders(204, -1);
    } else {
        respond(exchange, 404, "{\"error\":\"学生不存在\",\"id\":" + id + "}");
    }
    return;
}
```

在原来的 405 分支，把设置 `Allow` 的一行换为：

```java
exchange.getResponseHeaders().set("Allow", collection ? "GET" : "GET, DELETE");
```

## 扩充 selftest

保留三条 GET，并在 GET 999 后追加两次请求。`report` 是 StringBuilder，`request` 会按传入的方法发送请求并打印同一方法名。

```java
report.append(request(client, port, "/api/students/1", "DELETE"));
report.append(request(client, port, "/api/students/1", "GET"));
```

## 预期 selftest 输出（新增两行）

```text
DELETE /api/students/1 → 204
GET /api/students/1 → 404 {"error":"学生不存在","id":1}
```

## 与 Spring 版的对照（课 4 复习点）

| 手写版本 | Spring 版 |
| --- | --- |
| `"DELETE".equals(method) && !collection` | `@DeleteMapping("/api/students/{id}")` |
| `sendResponseHeaders(204, -1)` | `ResponseEntity.noContent().build()` |
| 404 手工分支 | `StudentNotFoundException` → `@ExceptionHandler` → 404 |
