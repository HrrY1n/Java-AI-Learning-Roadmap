# 网络安全：机密性、完整性、TLS 与端点保护

## 1. Scenario：从一个具体问题出发
HTTPS 已经加密，为什么还要校验证书、控制权限和日志？

## 2. Why：为什么这个问题值得系统理解
客户端需要知道对端是谁，并保护传输中的数据。服务端还要判断这个用户有没有权限读取某一条记录，日志也可能在解密后泄露信息。

## 3. Concept：核心概念
以常见 TLS 1.3 证书认证的完整握手为例。双方通过临时密钥交换计算共享秘密，结合握手记录派生密钥。客户端验证证书链、有效期和目标服务名称，并检查对端对握手记录的签名。Finished 消息验证握手完整性。应用记录用带认证的对称加密保护机密性与完整性。会话恢复等模式的流程有差别。

## 4. Mental Model：把机制装进一张图
区分三个问题。客户端允许哪些协议，双方实际选中了哪个协议，对端身份能否通过验证。HTTPS 返回 403 时已经得到了 HTTP 响应，应该先查响应来自哪个服务或网关，以及它的权限规则。

## 5. Minimal Code：最小示例
JShell 只查看本机配置，不发网络请求。

```java
import javax.net.ssl.*;
var ctx = SSLContext.getDefault();
System.out.println(ctx.getProtocol());
System.out.println(java.util.Arrays.toString(ctx.getDefaultSSLParameters().getProtocols()));
```

## 6. Observe：先预测，再运行
第一行可能是 Default，表示上下文的协议名称。第二行是默认启用的候选列表。没有握手就没有本次连接的协商版本。实际 HTTPS 请求成功后，可从 HttpResponse.sslSession() 取得可选的 SSLSession，再查看其 getProtocol()。

## 7. Modify：只改一个有意义的条件
把 getDefaultSSLParameters 换成 getSupportedSSLParameters。实现支持的协议集合可能更大。两张列表都不表示某个远端正在使用的版本。

## 8. Exercise：独立完成
将 UnknownHostException、ConnectException、SSLHandshakeException 和 HTTP 403 分别放到名称解析、建立连接、握手和 HTTP 响应阶段。每项写出一个待验证的原因和一条可安全记录的信息。

## 9. Real Usage：联系 Java 与工程实践
保留证书链与主机名校验。排查时记录阶段、错误类型和请求标识，避免记录令牌或私人正文。业务权限检查仍须在服务端执行。

## 来源与出处
《计算机网络：自顶向下方法（原书第 8 版中文版）》第 8 章（印刷页 398-447，PDF 第 417-473 页）。

参考 [TLS 1.3 握手认证](https://www.rfc-editor.org/rfc/rfc8446.html#section-4.4)、[服务身份验证](https://www.rfc-editor.org/rfc/rfc9525.html) 和 [Java SSLContext](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/javax/net/ssl/SSLContext.html)。
