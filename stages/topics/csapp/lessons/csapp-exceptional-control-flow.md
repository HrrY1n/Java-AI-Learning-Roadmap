# 异常、进程与系统调用：Java 异常之外的控制流

## 1. Scenario：从一个具体问题出发
在后端 Java 服务里用 `ProcessBuilder` 调起外部命令（例如执行 FFmpeg 转码、调用 Python 脚本或运行 `git`）时，你常遇到两个令人抓狂的现象：
1. 外部命令报错失败了（退出码为 `1` 或 `2`），但你包在外层的 `try { ... } catch (Exception e)` **根本没进 `catch`**，程序以为成功继续往下跑；
2. 子进程输出内容一多，父进程在 `process.waitFor()` 那一行突然**等待子进程退出**，既不报错也不退出！

## 2. Why：为什么这个问题值得系统理解
Java 的 `try / catch` 只处理**JVM 单进程内部调用栈上的语言级异常**。一旦程序通过系统调用创建外部子进程、或者收到来自操作系统的信号与硬件中断，控制权就进入了《CS:APP》第 8 章定义的**异常控制流（Exceptional Control Flow, ECF）**领域：
- 控制流不再只跟随你写的 `if / for / method()` 顺序跳转，而是随时响应内核、硬件计时器与其他进程的异步事件；
- 分清“JVM 内异常”、“子进程退出码（`waitpid` 回收结果）”与“OS 异步信号/管道缓冲区阻塞”，才能写出在生产环境不会挂死或漏报错误的守护与调用代码。

## 3. Concept：核心概念

### CSAPP 第 8 章的四类硬件/内核级异常控制流
| 类别 | 触发方式 | 来源与行为 | 常见例子 |
| --- | --- | --- | --- |
| **中断 (Interrupt)** | **异步** | 来自处理器外部硬件（I/O 设备、时钟），当前指令跑完后跳去内核中断处理程序，再返回下一条指令 | 磁盘读写完成、网卡收包、时钟滴答 |
| **陷阱 (Trap)** | **同步** | 用户程序有意执行的特殊指令，用于受控切入内核态执行系统调用 | `read`、`write`、`fork`、`execve` |
| **故障 (Fault)** | **同步** | 执行指令时触发的潜在可恢复错误；若内核修复成功则返回原指令重试，否则终止进程 | 缺页异常（Page Fault）、除零 / 段错误 `SIGSEGV` |
| **终止 (Abort)** | **同步** | 不可恢复的致命硬件错误，直接把控制权交给终止程序 | 内存奇偶校验硬件错误 |

### 进程生命周期、僵尸进程与阻塞陷阱
- **fork、exec、wait 的职责**：POSIX 的 fork 创建进程，exec 替换程序映像，wait 收集退出状态。Java 的 ProcessBuilder 提供跨平台接口，JDK 可选择 posix_spawn 等实现。
- **僵尸进程**：POSIX 子进程退出后，终止状态可保留到父进程或收养进程回收。Java 的 waitFor 等待并取得退出状态；JDK 实现也可在后台回收子进程，不能从缺少一次 waitFor 就断定留下了 OS 僵尸。
- **信号（Signal）**：内核或另一进程向目标进程发送的软件异步通知（如 `SIGTERM` 优雅停机、`SIGKILL` 强制杀死——注意 `SIGKILL` 不可被任何 `try/catch` 甚至信号处理器捕获！）。
- **管道写满死锁**：父子进程靠有限大小的 OS 管道（容量由平台和配置决定）传递 stdout/stderr。如果父进程先卡在 `process.waitFor()` 等子进程退出而不先读走流，子进程一旦写满管道就会阻塞在 `write` 系统调用上——父等子退出、子等父读流，双方永久死锁！

## 4. Mental Model：把机制装进一张图
```text
Java JVM 进程（try/catch 只管这一块栈内异常）
  │
  ├── ProcessBuilder.start() ──▶ 系统调用（Trap）创建 OS 子进程
  │       ├── 找不到可执行程序 ──▶ 操作系统启动失败 ──▶ JVM 转换抛出 IOException
  │       ├── 输出经管道返回 ──▶ 让读取任务持续排空管道，父线程以 waitFor(timeout) 等待退出
  │       └── 子进程出错退出 exit=1 ──▶ 不会抛 Java 异常！必须主动判断 exit != 0
  └── 等待超时 ──▶ destroyForcibly() 请求强制终止直接子进程，waitFor() 等它实际退出
```

## 5. Minimal Code：最小示例
下面摘取完整示例的等待与终止部分。本例已经合并标准输出与标准错误，并启动后台任务持续读取管道。若使用 `inheritIO()`，或把两个输出都重定向到文件，父进程就没有这些输出管道需要读取。[完整进程示例](../examples/csapp_exceptional_control_flow/com/javaroadmap/csapp/csapp_exceptional_control_flow/App.java)

```java
boolean finished = process.waitFor(timeoutSeconds, TimeUnit.SECONDS);
if (!finished) {
    process.destroyForcibly(); // 请求终止直接子进程
    process.waitFor();         // 等待实际退出，之后可读 exitValue()
}
```
同时对照演示了“非法参数触发非 0 退出码不抛异常”与“找不到可执行文件等启动错误可触发 `IOException`”。

## 6. Observe：先预测，再运行
从仓库根目录运行完整示例，先预测三种结果。当前 JDK 的 `java -version` 应返回 0；向它传入不识别的参数时，父进程取得非零退出码；试图启动不存在的可执行文件时，`start()` 抛出 `IOException`。

```text
java stages/topics/csapp/examples/csapp_exceptional_control_flow/com/javaroadmap/csapp/csapp_exceptional_control_flow/App.java
```

## 7. Modify：只改一个有意义的条件
1. 写一个只休眠两秒的本地 Java 子程序，用 runControlled 启动并将 timeoutSeconds 设为 1。检查返回的 timedOut，再把超时放宽并确认正常结束。
2. 用本地输出较多内容的小程序，对比持续读取合并输出和将输出重定向到临时文件。保留超时，确认两种方式都能让子进程写完；记录哪一端负责接收标准错误。

## 8. Exercise：独立完成
1. 在自己的副本中把 `runControlled` 封装成受控命令执行器：若 `timedOut` 为 true 抛出自定义的 `TimeoutException`，若 `exitCode != 0` 在持续读流时维护有界末尾队列，把实际保留的最后 10 行收集进 `IllegalStateException` 报错消息中，确保绝不会放过任何静默失败的子进程。
2. 回答并区分：OS 缺页异常（Page Fault）、JVM 空指针异常（`NullPointerException`）与子进程收到 `SIGTERM` 信号各自属于哪一层的控制流变化？

## 9. Real Usage：联系 Java 与工程实践
本课样例只管理直接子进程，持续读取合并输出并最多保留前 64 KiB。仓库的 web/scripts/verify-practice.mjs 还为练习程序设置进程树终止和输出超额处理。区分子进程退出、输出管道 EOF 与保留多少诊断数据，三者是不同的条件。

## 来源与出处
《CSAPP, 3rd Global Edition》Chapter 8（PDF 第 758-838 页）。

[Java Process API 的管道与等待语义](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Process.html)
