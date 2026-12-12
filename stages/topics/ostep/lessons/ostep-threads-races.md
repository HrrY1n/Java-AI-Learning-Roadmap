# 线程、共享数据与竞态

> Stage 03/04 讲 Java 竞态与互斥；这里沿着 OS 调度跟踪线程各自的程序计数器、寄存器和栈，以及它们访问的共享堆。

## 1. Scenario：从一个具体问题出发
两个线程执行 `counter++` 一万次，最终可能小于两万。

## 2. Why：为什么这个问题值得系统理解
普通共享 int 的 ++ 是读、计算、写的复合操作。调度、JIT 和多核同时执行都可能影响观测结果；字节码边界不是硬件调度边界。

## 3. Concept：核心概念
线程共享堆，但各有栈和程序计数器。竞态来自共享可变状态与原子性缺口。Java `Thread` 是语言线程，具体映射到 OS 线程由 JVM 决定。

## 4. Mental Model：把机制装进一张图
`读取 x -> 加 1 -> 写回 x` 可被其他线程插入；共享状态必须同步。

同一进程的平台线程切换时，需要保存并恢复各自的寄存器与指令位置，但仍可访问同一地址空间。若两线程都在保存的上下文里保留旧值，恢复后各自写回一次就可能覆盖。Java 的虚拟线程还能在载体线程间调度，不能用 Java 线程数推定 OS 线程数。

## 5. Minimal Code：最小示例
```java
int[] counter = {0};
Runnable task = () -> {
    for (int i = 0; i < 10_000; i++) counter[0]++;
};
var a = new Thread(task);
var b = new Thread(task);
a.start(); b.start();
a.join(); b.join();
System.out.println(counter[0]);
```

## 6. Observe：先预测，再运行
在 JShell 中每轮从 counter 的声明开始重新执行，也可重复运行[配套 App](../examples/ostep_threads_races/com/javaroadmap/ostep/ostep_threads_races/App.java)。两个线程共享同一数组元素，各自递增 10000 次。两次 join 让主线程在工作线程完成后读取结果；它们无法把工作线程之间的自增变为原子操作。单次结果可能是 20000。

## 7. Modify：只改一个有意义的条件
在练习副本中把数组换成共享的 AtomicInteger 实例，修改递增和最后的读取操作，保留两个 start 和两个 join。重复运行并核对计数；这个例子只验证结果，单轮耗时无法比较吞吐。

## 8. Exercise：独立完成
用两个线程分别递增自己的局部计数再汇总，或用原子类修复；说明 volatile 具有可见性和有序性语义，但不能把复合自增变成一次原子操作。

## 9. Real Usage：联系 Java 与工程实践
请求计数、缓存状态和批处理任务都需要明确共享状态策略。

## 来源与出处
《操作系统导论》（本地中文版）第 25-27 章（PDF 第 210-233 页）。
