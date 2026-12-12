# 进程 API：创建、等待与退出

## 1. Scenario：从一个具体问题出发
你想启动一个外部命令，读取输出并等待退出。

## 2. Why：为什么这个问题值得系统理解
进程 API 提供创建新执行环境、加载程序和收集结果的能力；Java 用 `ProcessBuilder` 封装相似意图。

## 3. Concept：核心概念
在 POSIX 模型中，fork 创建子进程，exec 成功时替换程序映像，wait 收集退出状态。Java ProcessBuilder.start() 返回 Process。若保留默认输出管道，要安排读取；也可以让子进程继承终端输出。

## 4. Mental Model：把机制装进一张图
`准备参数 -> 启动进程 -> 读输出 -> 等待退出 -> 处理错误`。

fork 复制执行上下文，父子有不同 PID。成功的 exec 替换程序映像、保留 PID；wait 收集终止状态。ProcessBuilder 的底层实现因平台而异。示例源码读取合并输出；下方简化版继承父进程的输出目的地，所以没有待消费的输出管道。

## 5. Minimal Code：最小示例
```java
var javaName = System.getProperty("os.name").startsWith("Windows") ? "java.exe" : "java";
var launcher = java.nio.file.Path.of(System.getProperty("java.home"), "bin", javaName);
var builder = new ProcessBuilder(launcher.toString(), "--version");
builder.redirectErrorStream(true);
builder.redirectOutput(ProcessBuilder.Redirect.INHERIT);
var process = builder.start();
System.out.println("子进程 PID=" + process.pid() + "，退出码=" + process.waitFor());
```

## 6. Observe：先预测，再运行
示例启动当前 JDK 的版本命令。记录版本文本和退出码，再把练习副本的可执行路径改为不存在的文件，区分 start 抛出的 IOException 和已启动命令的非零退出。

## 7. Modify：只改一个有意义的条件
运行[读取合并输出的 App](../examples/ostep_process_api/com/javaroadmap/ostep/ostep_process_api/App.java)，与上段继承输出的写法对比。只在副本中将 --version 换成当前启动器不认识的选项，记录输出和非零退出码。少量输出本身不能复现管道已满，处理大量或长期输出可对照 CSAPP 的异常控制流实验。

## 8. Exercise：独立完成
实现 `runVersionCommand()`：限制超时、合并输出、关闭流并返回 `(exitCode, output)`。

## 9. Real Usage：联系 Java 与工程实践
部署脚本、批处理和本地工具集成都需要显式处理进程流和退出码。

## 来源与出处
《操作系统导论》（本地中文版）第 4-5 章（PDF 第 33-51 页）。
