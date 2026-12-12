# 控制流、过程调用与数组/结构布局

## 1. Scenario：从一个具体问题出发
递归过深抛出 `StackOverflowError`；数组越界在 Java 有异常，在 C 里可能写坏内存。

## 2. Why：为什么这个问题值得系统理解
控制转移和栈帧是所有语言共享的机制；安全边界不同会决定错误的表现方式。

## 3. Concept：核心概念
在 x86-64 System V ABI 下，前六个普通整数或指针参数通常经 rdi/rsi/rdx/rcx/r8/r9 传递，普通整数返回值放在 rax。调用前通常要求栈指针对齐到 16 字节，call 又压入返回地址。调用者和被调用者按 ABI 分工保存寄存器；编译器可以省略 rbp 帧指针。C 结构体按 ABI 对齐填充；Java 对象的字段布局由 JVM 决定。

## 4. Mental Model：把机制装进一张图
把 Java 方法的局部变量与操作数栈画成逻辑帧，再画一次本地调用所需的寄存器与返回地址。JIT 内联可能消除实际调用和物理栈帧，同时保留 Java 的可观察语义。

## 5. Minimal Code：最小示例
```java
static int sum(int[] values) {
    int total = 0;
    for (int value : values) total += value;
    return total;
}
```

## 6. Observe：先预测，再运行
对示例分别传入空数组、{2, 4} 和 null，预测返回或抛出的异常。另写递归版本时，栈可用空间和每帧大小影响最大深度，不能对 10,000 层作跨 JVM 保证。

## 7. Modify：只改一个有意义的条件
把增强 for 改为按下标遍历，并在小数组上试验 i < values.length 与 i <= values.length 两种边界，记录最后一次访问和异常类型。

## 8. Exercise：独立完成
比较 Java 数组的两个访问路径：先从 length 判定，再读取；直接读取并观察越界异常。用语言标准区分 Java 有定义的异常行为与 C 数组越界的未定义行为。

## 9. Real Usage：联系 Java 与工程实践
调试递归、性能分析和理解 JNI 崩溃时需要栈帧概念；写 Java 业务代码时依赖边界检查而非裸指针。

## 来源与出处
《CSAPP, 3rd Global Edition》Chapter 3, 3.6–3.10 节（PDF 第 237-330 页）。
