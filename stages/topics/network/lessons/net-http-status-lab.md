# HTTP 状态码实验：200、404 与连接失败

## 1. Scenario：从一个具体问题出发
监控里同时出现“接口 404”和“接口连不上”两种告警；如果用同一套重试和告警策略处理，要么掩盖故障，要么误报刷屏。

## 2. Why：为什么这个问题值得系统理解
本实验从回环地址直连 HTTP 服务。404 表明已收到 HTTP 应答，可能是路径错误，也可能是服务不公开该资源。服务停止后新连接通常会被拒绝，客户端拿不到任何 HTTP 状态码。把这两种信号分开，才能决定要检查路径还是监听进程。

## 3. Concept：核心概念
服务端首先匹配上下文。JDK 的 HttpServer 选择匹配请求路径的最长前缀，只注册 /health 会使 /health2 也进入该处理器。本例注册根路径，再用完整路径做判断。查询参数不属于 getPath() 的结果。本例的 `/missing` 和 `/health2` 均命中了根上下文，由 `route` 主动返回 404。

## 4. Mental Model：把机制装进一张图
先核对请求是否得到响应。若收到 HTTP 状态码，就检查方法、目标资源和结果。没有应答时再区分解析失败、建立连接失败和读取超时。发送成功后对方也可能在给出响应前断开。

## 5. Minimal Code：最小示例
下列代码来自本课的 `route` 处理器。`respond` 负责写入 UTF-8 正文，HEAD 只发首部。请求结束时由 try 块关闭 exchange。

```java
if (!"/health".equals(exchange.getRequestURI().getPath())) {
    respond(exchange, 404, "not found");
    return;
}
```

## 6. Observe：先预测，再运行
先预测，再运行源码，把状态与正文分开记。

| 实验 | 观察结果 | 原因 |
| --- | --- | --- |
| GET /health | 200，正文 ok | 命中健康检查路径 |
| GET /missing 与 /health2 | 均为 404 | 完整路径不匹配 |
| HEAD /health | 200，正文为空 | 只取元数据 |
| 携带原标签的 GET | 304，正文为空 | 本次验证无需重传内容 |
| 停服后再次 GET | 本机通常得到 ConnectException | 原监听端口已关闭，没有 HTTP 状态码 |

## 7. Modify：只改一个有意义的条件
在副本中将精确比较改为 startsWith("/health")，只重复 /health2 实验。它为什么变成了 200？恢复后再试 /health?source=demo，比较 getPath() 与整个 URI。

## 8. Exercise：独立完成
在本机实验中增加“服务在线但暂时不可用”的 503 分支。为成功、HTTP 错误、连接失败、请求超时分别设计结果。保留原始原因，不能把所有异常写成 404。

## 9. Real Usage：联系 Java 与工程实践
是否重试还要看接口语义、错误是否可能恢复、整体时间预算和重试次数。精确定位问题时保留请求方法、路由、耗时、状态或异常类型，避免记录口令。

## 来源与出处
《计算机网络：自顶向下方法（原书第 8 版中文版）》第 2 章 2.2 节（印刷页 63-76，PDF 第 82-95 页）。

前缀匹配规则见 [JDK 25 HttpServer](https://docs.oracle.com/en/java/javase/25/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpServer.html)。
