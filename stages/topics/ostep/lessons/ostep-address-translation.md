# 地址转换：基址/界限、分段与保护

## 1. Scenario：从一个具体问题出发
两个进程可以使用同一个虚拟地址，分别访问自己地址空间中的数据。

## 2. Why：为什么这个问题值得系统理解
地址转换提供隔离、保护和灵活分配；Java 引用位于 JVM 层之上。

## 3. Concept：核心概念
基址/界限是最简单的动态重定位；分段为不同区域提供独立基址和界限；OS 处理越界。现代系统用分页和页表实现更细粒度映射。

## 4. Mental Model：把机制装进一张图
`虚拟地址 + 段/页机制 -> 物理地址`，越界触发保护异常。

## 5. Minimal Code：最小示例
```java
// 教学模拟：limit 表示段长；physical = base + offset，base 和 offset 使用非负数
static long translate(long base, long limit, long offset) {
    if (base < 0 || offset < 0 || offset >= limit) throw new IndexOutOfBoundsException();
    return Math.addExact(base, offset);
}
```

## 6. Observe：先预测，再运行
在 JShell 定义上面的 translate。令 base=4096、limit=128，分别调用 translate(4096, 128, 0)、translate(4096, 128, 127) 和 translate(4096, 128, 128)，先预测数值或异常，再逐条核对。

## 7. Modify：只改一个有意义的条件
保持 limit 和偏移不变，仅改变 base，观察相同虚拟偏移怎样映射到不同的物理位置。另试 translate(Long.MAX_VALUE, 2, 1)，区分不合法的段内偏移与教学模型的整数加法溢出。

## 8. Exercise：独立完成
实现一个只用于教学的一维地址翻译模拟器，并用注释说明它不代表真实页表。

## 9. Real Usage：联系 Java 与工程实践
理解 OOM、地址随机化、内存保护和容器隔离时，需要知道虚拟地址不是物理地址。

## 来源与出处
《操作系统导论》（本地中文版）第 15-17 章（PDF 第 114-146 页）。
