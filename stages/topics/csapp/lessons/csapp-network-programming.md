# 套接字编程：本机回环的 TCP echo

## 1. Scenario：从一个具体问题出发
服务端收不到请求，或客户端读不完连接就关闭。

## 2. Why：为什么这个问题值得系统理解
套接字是进程间网络通信接口；字节流没有消息边界，必须显式设计协议和关闭语义。

## 3. Concept：核心概念
服务端绑定端口并接受连接；客户端连接后读写。回环地址适合实验。TCP 是字节流，UDP 是数据报，二者不能简单互换。

## 4. Mental Model：把机制装进一张图
`bind/listen/accept` 建立服务；`connect` 建立客户端；读写直到协议约定结束。

## 5. Minimal Code：最小示例
新开 JShell，粘贴以下代码。程序在本机建立一对 TCP 套接字，两端读取都设有 2 秒超时。

```java
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;

try (var server = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"));
     var client = new Socket("127.0.0.1", server.getLocalPort());
     var accepted = server.accept()) {
    client.setSoTimeout(2000);
    accepted.setSoTimeout(2000);
    var serverIn = new BufferedReader(new InputStreamReader(accepted.getInputStream(), StandardCharsets.UTF_8));
    var clientIn = new BufferedReader(new InputStreamReader(client.getInputStream(), StandardCharsets.UTF_8));

    client.getOutputStream().write("ping\n".getBytes(StandardCharsets.UTF_8));
    String request = serverIn.readLine();
    if (request == null) throw new EOFException("缺少请求行");
    accepted.getOutputStream().write((request + "\n").getBytes(StandardCharsets.UTF_8));
    String echoed = clientIn.readLine();
    System.out.println(echoed == null ? "回读：EOF" : "回读：[" + echoed + "]");
}
```

## 6. Observe：先预测，再运行
上面的短例只打印一行。每次从原版开始，只改服务端写响应的那一行，保持连接打开，预测后再核对。

| 服务端写入 | 客户端观察 |
| --- | --- |
| 原样写 `ping` 和换行 | `回读：[ping]` |
| 只写 `"\n"` 的 UTF-8 字节 | `回读：[]`，空行的长度为 0 |
| 暂时注释掉服务端的 write | 约 2 秒后抛出 `SocketTimeoutException`，读操作没有得到一行 |

完整的 Java 示例在回读之后还有一致性检查。正常运行时能看到发送、服务端读取、客户端回显三条业务记录。若在该版本只保留响应换行，`readLine()` 先返回空字符串，随后检查抛出 `IOException`，不会打印这三条记录。要观察失败的实际读值，将输出放在一致性检查之前。[完整回显示例](../examples/csapp_network_programming/com/javaroadmap/csapp/csapp_network_programming/App.java)

## 7. Modify：只改一个有意义的条件
恢复原版。在客户端写完请求后调用 `client.shutdownOutput()`，在服务端读取第一行后再用同一个 `serverIn` 调用 `readLine()`。第二次应返回 `null`，表示客户端已结束发送。服务端仍能沿相反方向回送 `ping`。

## 8. Exercise：独立完成
实现本机 TCP echo：客户端发送一行，服务端返回一行，双方用临时端口并在 finally 中关闭。

## 9. Real Usage：联系 Java 与工程实践
调试 REST、RPC 和数据库连接时，先确认协议边界、编码、超时与关闭，而不是只看 URL。

## 来源与出处
《CSAPP, 3rd Global Edition》Chapter 11（PDF 第 954-1008 页）。
