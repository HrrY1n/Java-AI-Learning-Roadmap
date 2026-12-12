# 文件、目录、硬链接与 fsync

## 1. Scenario：从一个具体问题出发
写文件后立刻断电，数据可能丢失；硬链接删除一个名字后文件仍在。

## 2. Why：为什么这个问题值得系统理解
文件系统通过目录项、inode 和延迟写提高性能，但也带来持久化语义。

## 3. Concept：核心概念
文件是字节序列，目录是名字到 inode 的映射；硬链接共享 inode，符号链接保存路径。本地文件的 fsync 请求持久化文件数据及恢复所需的元数据；新建、重命名后的目录项可能需要单独同步父目录。Java `Files` 提供跨平台抽象，但默认不保证 fsync。

## 4. Mental Model：把机制装进一张图
`路径 -> 目录项 -> inode -> 数据块`。

## 5. Minimal Code：最小示例
```java
import java.nio.file.*;
var dir = Files.createTempDirectory("ostep-links-");
var original = dir.resolve("original.txt");
var alias = dir.resolve("second.txt");
try {
    Files.writeString(original, "第一版");
    Files.createLink(alias, original);
    Files.delete(original);
    System.out.println(Files.readString(alias));
} finally {
    Files.deleteIfExists(alias);
    Files.deleteIfExists(original);
    Files.deleteIfExists(dir);
}
```

## 6. Observe：先预测，再运行
在 JShell 运行上段，预测原名删除后输出的内容。两个名字建在同一临时目录，底层文件系统须支持硬链接。若改成符号链接，链接保存的是目标路径，删除原名后的行为会改变；某些 Windows 环境创建符号链接另需相应权限。

## 7. Modify：只改一个有意义的条件
在单独的练习副本中，用可写的 FileChannel 写入临时文件，再在同一个仍打开的通道上调用 channel.force(true)。force 用来刷新已经写入的内容，不能代替 write。比较有无 force 的多轮耗时；一次写入耗时无法验证断电后的结果。

## 8. Exercise：独立完成
在临时目录设计 atomicReplace：写同目录临时文件、同步其内容、请求 ATOMIC_MOVE，若不支持原子移动则报告失败并保留旧文件。目标已存在时，原子替换是否受支持也取决于文件系统提供程序。区分一次成功替换时读者看到旧或新版本，与断电后新名字能否保存；纯标准 Java 没有跨平台的目录持久化保证。

## 9. Real Usage：联系 Java 与工程实践
配置写入、导出和日志必须明确是否需要崩溃一致性。

## 来源与出处
《操作系统导论》（本地中文版）第 39 章（PDF 第 356-371 页）。

[Java FileChannel.force 的保证与适用范围](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/channels/FileChannel.html)
