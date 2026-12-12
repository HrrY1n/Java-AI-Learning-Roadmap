# 地址空间与内存 API：从 malloc/free 到 Java 堆

## 1. Scenario：从一个具体问题出发
C 需要 `malloc/free`，Java 交给 GC，但服务仍可能内存增长。

## 2. Why：为什么这个问题值得系统理解
内存 API 决定分配、释放和错误责任；GC 不等于没有资源泄漏。

## 3. Concept：核心概念
地址空间包含代码、数据、堆和栈。C 手动管理堆；JVM 管理 Java 对象并自动回收不可达对象。本地资源、大缓存和静态集合仍可能导致泄漏。

## 4. Mental Model：把机制装进一张图
`栈：方法生命周期；堆：对象生命周期；元空间：类元数据；OS：整个进程空间`。

跟踪两层生命周期：缓存条目仍被静态根引用时，对象即便再也不用也不能回收；去掉最后一条强可达路径后，何时回收及是否向 OS 归还内存由 JVM 决定。文件和网络连接仍应显式关闭。

## 5. Minimal Code：最小示例
```java
var cache = new java.util.ArrayList<byte[]>();
var runtime = Runtime.getRuntime();
for (int i = 0; i < 8; i++) {
    cache.add(new byte[1024 * 1024]);
    System.out.printf("条目=%d，已分配堆=%d，可用堆=%d%n",
        cache.size(), runtime.totalMemory(), runtime.freeMemory());
}
cache.clear();
System.out.println("清空后条目=" + cache.size());
```

## 6. Observe：先预测，再运行
在 JShell 中运行上段。预测第 8 次打印的条目数，再说明为什么堆的两个字节数不一定按每次 1 MiB 整齐变化。clear 后列表大小归零；已提交给 JVM 的堆容量和进程 RSS 可能仍保持原值。

## 7. Modify：只改一个有意义的条件
从空列表重跑一遍，每次添加前在条目数达到 3 时执行 cache.remove(0)。对比条目数的上限和两次内存曲线，留意数组短暂分配与缓存长期持有之间的区别。

## 8. Exercise：独立完成
画图区分 Java 堆、栈、元空间、直接内存和进程虚拟内存；说明哪些被 GC 管理。

## 9. Real Usage：联系 Java 与工程实践
排查 OOM、容器限额和缓存设计时，不要只看一个 JVM 指标。

## 来源与出处
《操作系统导论》（本地中文版）第 13-14 章（PDF 第 99-114 页）。
