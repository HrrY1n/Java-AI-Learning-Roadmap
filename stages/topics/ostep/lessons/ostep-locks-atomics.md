# 锁、自旋与原子操作

> 先修路标：建议先读主线 s04-visibility-volatile（JMM 的 happens-before 与 volatile 语义）与 s04-synchronized-mutex（Java 监视器锁语义），再来理解操作系统与硬件层是如何从零构造出一把锁的。

## 1. Scenario：从一个具体问题出发
在 `s04-synchronized-mutex` 中，你已经学会用 `synchronized (lock)` 保护临界区，但“锁”并不是空气变出来的魔法——如果在只有普通 `boolean flag = false` 变量的前提下尝试“先检查 `while (flag) {}`，再设为 `flag = true`”来自己造锁，两个线程照样会在“检查与设置之间”同时冲进临界区！另外，等待锁时是一直死循环耗着 CPU“自旋”，还是让操作系统把自己挂起让出 CPU？

## 2. Why：为什么这个问题值得系统理解
Java 的 `synchronized`、`ReentrantLock` 和数据库行锁，底层都绕不开《操作系统导论》第 28 章讨论的两个核心矛盾：
1. **锁的互斥如何保证？** 普通布尔变量上的“先检查、再赋值”不足以构造这把锁。示例使用硬件可以支持的原子读改写，并借助 Java 原子类规定的内存可见性。
2. **抢不到锁的线程怎么等？** 在持锁者很快能运行并解锁时，短暂自旋可以节约阻塞与唤醒的开销；若持锁者被抢占或在等 I/O，其他线程继续自旋会浪费 CPU。这也是短暂自旋后转为阻塞的动机。

## 3. Concept：核心概念

### 从“先检查再设置”的竞态到原子读改写
OSTEP 第 28 章从最朴素的尝试讲起：软件自己用普通 `int flag = 0;` 写 `while (flag == 1); flag = 1;` 会因为两次内存访问之间发生时钟中断切换线程而双双通过检查。硬件解法是把“读取旧值 + 判断 + 写入新值”做成**对其他线程表现为一个原子操作**，具体指令取决于处理器：
- **Test-And-Set（测试并设置）**：原子地把新值写入内存，同时返回内存里的旧值。
- **Compare-And-Swap（CAS）**：比较内存当前值是否等于预期值 `expected`，相等才原子更新为 `newVal` 并返回 `true`（Java `AtomicBoolean.compareAndSet(false, true)` 正是这个原语的接口封装）。

### 评价一把锁的三个维度（OSTEP 28.4 节）
1. **互斥性（Mutual Exclusion）**：任意时刻至多一个线程持有锁；
2. **公平性（Fairness）**：等待的线程会不会饿死？纯自旋锁靠线程调度碰运气，不保证公平；票据锁按成功取号顺序进入；普通的排队实现是否允许插队取决于其策略；
3. **性能（Performance）**：无竞争时的开销、多核竞争时的 CPU 空转浪费。

### 自旋、挂起和两阶段等待
- **自旋锁（Spin Lock）**：抢不到锁时在用户态原地死循环重试。重试本身不主动阻塞，线程仍可被 OS 抢占（适合极短、几纳秒~微秒级的纯内存临界区，配合 `Thread.onSpinWait()`）；缺点是在**单核 CPU**上，持锁线程如果不被调度就放不出锁，自旋线程却白白烧完整个时间片！且一旦持锁线程内部做数据库查询/文件 I/O，所有等待线程一起空转烧满 CPU。
- **挂起等待**：LockSupport.park 可以让线程停止占用处理器，返回后仍须复查条件。Thread.yield 只是调度提示，线程仍可运行，也没有排队或显式唤醒保证。
- **先自旋、后休眠**：短暂重试可能避免一次阻塞；竞争持续时再进入等待队列。OSTEP 在这里讨论的是两阶段等待策略；数据库并发控制中的 two-phase locking 则讲获取锁和释放锁的两个阶段。

## 4. Mental Model：把机制装进一张图
```text
硬件原语 CAS(false -> true) ──成功──▶ 进入临界区（尽量短、绝不做 I/O）──▶ finally 解锁 (false)
         │
      失败（锁被别人拿着）
         ▼
   [自旋锁] 原地空转重试（消耗可获得的 CPU 时间，只适合极短临界区）
   [两阶段等待] 先自旋几轮 ──仍未拿到──▶ 挂起休眠让出 CPU ──等待解锁唤醒
```

## 5. Minimal Code：最小示例
下面两段是配套 App 中 SpinLock 的实例方法。locked 是 AtomicBoolean 字段，spinWaitLoops 是计数用的 AtomicLong 字段。示例用 `AtomicBoolean.compareAndSet(false, true)` 亲手实现教学版 `SpinLock`，并与无保护普通自增对照：
```java
void lock() {
    while (!locked.compareAndSet(false, true)) {
        spinWaitLoops.incrementAndGet();
        Thread.onSpinWait();
    }
}
void unlock() {
    locked.set(false);
}
```
调用方成功加锁后，应在 finally 中释放。若持锁线程因异常跳过 unlock，即使它已经退出，锁标志也不会自动清零，其他线程会无限自旋。本例没有记录所有者，不支持可重入或检查他人误解锁。

## 6. Observe：先预测，再运行
先预测无锁和有锁两轮中，哪一轮的最终计数有保证。运行完整 App 后检查 spinWaitLoops 是否为零。观察输出：`SpinLock` 保护下精确达到 `200000`，同时 `spinWaitLoops` 打印出真实的锁争用自旋次数（非零说明实际发生过失败的 CAS，零也可能出现）。切记不要把单机一两次运行的数字当成固定硬件吞吐基准。

## 7. Modify：只改一个有意义的条件
1. 在[示例副本](../examples/ostep_locks_atomics/com/javaroadmap/ostep/ostep_locks_atomics/App.java)中只把有锁组 s1、s2 的各自循环次数减到 200，此时有锁组预期总数是 400。主线程在启动 s1 前和两次 join 后取 System.nanoTime()，两次相减得到整组耗时。先记基线，再在两个临界区内加入 Thread.sleep(1)，处理 InterruptedException 并保留 finally 解锁。对比耗时与失败 CAS 次数；休眠在抢锁失败分支会测到不同的等待策略。
2. 无锁组 u1、u2 保留原来的各 100000 次。多次记录最终值；一次恰好得到 200000 仍不能证明 ++ 是原子操作。

## 8. Exercise：独立完成
1. 参考 OSTEP 第 28 章的 **Ticket Lock（取号排队锁）** 思想，在自己的练习副本中用两个 `AtomicInteger`（`ticket` 取号、`turn` 当前叫号）实现一个**严格公平**的自旋锁：线程先 `ticket.getAndIncrement()` 拿号，然后 `while (turn.get() != myTurn) Thread.onSpinWait();`，`unlock` 时执行 `turn.incrementAndGet()`，用记录核对进入顺序与取号顺序；取得号码的线程还必须得到调度并最终释放，有限轮测试无法证明所有线程永不饥饿。
2. 解释清楚：为什么在单核处理器下，纯自旋锁会导致严重的性能退化；以及 JVM 可能采用的自旋优化和 `finally { lock.unlock(); }` 各自在解决什么问题。

## 9. Real Usage：联系 Java 与工程实践
Java 并发包 `AbstractQueuedSynchronizer (AQS)` 正是“硬件 CAS 抢 state + 抢不到进入队列 `LockSupport.park()` 休眠”的经典工业级实现（支撑了 `ReentrantLock`、`Semaphore`、`CountDownLatch`）；数据库乐观锁（`UPDATE ... WHERE id=? AND version=?`）同样是应用到磁盘行记录上的 CAS 思想；限流器与线程池任务队列都会严格控制持锁临界区的长度，绝不在持锁状态发起远程 HTTP 调用。

## 来源与出处
《操作系统导论》（本地中文版）第 28-29 章（PDF 第 233-263 页）。
