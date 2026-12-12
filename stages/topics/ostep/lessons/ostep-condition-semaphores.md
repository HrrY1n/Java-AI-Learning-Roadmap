# 条件变量、生产者消费者与信号量

## 1. Scenario：从一个具体问题出发
普通数组实现的环形缓冲如果在满时继续写，会覆盖未消费的数据。Java 的有界阻塞队列在满时提供等待（put）或立即报告失败（offer）的语义。

## 2. Why：为什么这个问题值得系统理解
需要“等待条件成立”的机制，而不只是互斥。

## 3. Concept：核心概念
条件变量让线程等待或通知；必须使用 while 重查条件。信号量计数资源，也可实现互斥。Java 提供 `Condition`、`BlockingQueue` 和 `Semaphore`。

## 4. Mental Model：把机制装进一张图
`锁保证状态一致；条件变量挂起线程；通知后重新检查条件`。

条件变量需要把共享谓词放在同一把锁下检查；await 原子地释放锁并进入等待，返回前重新获锁。signal 不为未来等待者累计次数。Semaphore 的 release 则增加许可，即便当时没有等待者，后来的 acquire 也能消费许可。

## 5. Minimal Code：最小示例
```java
var queue = new java.util.concurrent.ArrayBlockingQueue<Integer>(2);
queue.put(1);
queue.put(2);
System.out.println(queue.offer(3));
System.out.println(queue.take());
System.out.println(queue.offer(3));
```

## 6. Observe：先预测，再运行
先在 JShell 核对上述非阻塞探测输出。再运行[双线程示例](../examples/ostep_condition_semaphores/com/javaroadmap/ostep/ostep_condition_semaphores/App.java)。消费者等到生产者首次发现队列已满才开始取；腾出空间后 put 才能成功。此时消费者可能已先行取走一项，不保证生产者真的进入过休眠。三项按 FIFO 取出，两线程的打印顺序另由调度决定。

## 7. Modify：只改一个有意义的条件
在示例副本中把 ArrayBlockingQueue 的构造参数和打印的容量文字从 2 改成 1。观察首次 offer 失败发生在哪一项，再对比逐项取出的顺序。

## 8. Exercise：独立完成
实现有界缓冲区：手写 `ReentrantLock + Condition`，并用 `BlockingQueue` 版本对照。

## 9. Real Usage：联系 Java 与工程实践
任务队列、日志缓冲和限流器常用生产者消费者模型。

## 来源与出处
《操作系统导论》（本地中文版）第 30-31 章（PDF 第 263-293 页）。

[Java Condition 的等待和通知约定](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/locks/Condition.html)
