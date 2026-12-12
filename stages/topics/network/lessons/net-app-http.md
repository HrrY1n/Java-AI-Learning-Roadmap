# HTTP 应用层：请求、状态与连接语义

## 1. Scenario：从一个具体问题出发
同一个接口用连接池后更快，但你不确定 HTTP 连接何时复用。

## 2. Why：为什么这个问题值得系统理解
HTTP 语义决定请求/响应模型、状态码、缓存和连接生命周期。

## 3. Concept：核心概念
HTTP 方法说明意图，状态码说明本次请求的处理结果，首部描述表示形式、缓存规则等。HTTP/1.1 通常可在一个 TCP 连接上依次处理多个请求，HTTP/2 可以在一条连接上交错传输多个流。HTTP/3 使用 QUIC。连接复用与响应缓存解决两个不同问题，前者节省建连，后者可能直接省下一次下载。

以 JDK 25 的 `HttpClient` 为例，同一客户端通常管理自己的连接池。复用客户端给复用连接创造了条件，服务端关闭连接、协议协商和请求目标仍会影响结果。SMTP 是另一种应用协议。P2P 描述节点如何分工，单凭这种架构不能断定底层传输协议。

## 4. Mental Model：把机制装进一张图
第一次 GET 返回 `200`、正文和 `ETag`。保存正文和标签后，下次 GET 可带 `If-None-Match`。若表示仍匹配，服务端可以回 `304`，客户端使用已有的正文。HEAD 是另一种请求，成功时也可回 `200`，但不传正文。

## 5. Minimal Code：最小示例
打开[HTTP 状态码实验](net-http-status-lab.md)，在 `main` 中找到下面两次 GET。这里省略了其间用于对照的 `/missing`、`/health2` 与 HEAD 请求。`base` 是程序在服务启动后按实际端口构造的 URI，`send` 是本例用来发送请求并打印结果的方法。

```java
var first = send(client, base, "/health", "GET", null);
String tag = first.headers().firstValue("ETag").orElseThrow();
send(client, base, "/health", "GET", tag);
```

这个实验手动传回单个标签，只演示条件请求，没有实现完整的缓存。

## 6. Observe：先预测，再运行
先预测 GET、HEAD、带匹配标签的 GET 各返回什么。运行 `net_http_status`，找出正文分别为 `ok`、空、空的三行。后两行的正文都为空：HEAD 的 200 表示资源可取，此方法省略正文；条件 GET 的 304 表示保存的版本仍可复用。仅凭空正文无法区分这两种原因。

## 7. Modify：只改一个有意义的条件
仅把最后一次 GET 的标签改为另一个带双引号的版本值。若资源存在但版本不匹配，程序会重新返回 200 和正文。

## 8. Exercise：独立完成
给本机客户端写一个小缓存。只在有对应旧正文和匹配标签时复用它。再模拟本地正文丢失，说明为什么仅凭 304 不能重建原文。

## 9. Real Usage：联系 Java 与工程实践
REST 客户端、网关和缓存策略都要明确幂等性、重试与超时。

## 来源与出处
《计算机网络：自顶向下方法（原书第 8 版中文版）》第 2 章 2.1-2.3 节（印刷页 53-81，PDF 第 72-100 页）。

协议对照见 [HTTP 方法语义](https://www.rfc-editor.org/rfc/rfc9110.html#section-9)、[缓存再验证](https://www.rfc-editor.org/rfc/rfc9111.html#section-4.3) 和 [HTTP/3](https://www.rfc-editor.org/rfc/rfc9114.html#section-1.2)。
