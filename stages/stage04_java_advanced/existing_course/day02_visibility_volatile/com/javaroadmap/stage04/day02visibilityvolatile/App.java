package com.javaroadmap.stage04.day02visibilityvolatile;

/**
 * 知识点：可见性与 volatile——一个线程的写入，另一个线程能看到吗。
 *
 * 场景：工作线程循环读取 running，main 将它改为 false 以请求停止。
 * 对同一 volatile 字段的写入与后续读取建立 happens-before 关系。
 * 单次读、写各自是原子的；count++ 却需要分别读、加、写，所以可能丢更新。
 *
 * Observe：预测 watcher 会不会退出，以及每次运行的 count 是否相同。
 * Modify：在副本中去掉 running 的 volatile 再比较；若一直等待，用 Ctrl+C 结束。
 *         加日志也可能改变时序，不能保证普通字段的跨线程可见性。
 */
public class App {
    // 工作线程通过读同一 volatile 字段接收停止信号。
    private static volatile boolean running = true;
    private static volatile int count = 0;

    public static void main(String[] args) throws InterruptedException {
        Thread watcher = new Thread(() -> {
            int spins = 0;
            while (running) {
                spins++;
            }
            // 能执行到这里，说明 watcher "看见"了 running=false 的写入。
            System.out.println("watcher 观察到停止信号（自旋 " + spins + " 次后退出）");
        });
        watcher.start();

        // 两个线程并发累加同一个 volatile 变量：读-改-写三步会互相覆盖。
        Runnable adder = () -> {
            for (int i = 0; i < 100_000; i++) {
                count++;
            }
        };
        Thread c1 = new Thread(adder);
        Thread c2 = new Thread(adder);
        c1.start();
        c2.start();
        c1.join();
        c2.join();

        running = false; // volatile 写：watcher 保证能看见
        watcher.join();
        System.out.println("count 期望 200000，实际：" + count);
        System.out.println("count 小于 200000 即为丢更新：volatile 可见性 != 原子性。");
        System.out.println("碰巧等于 200000 也别高兴——多跑几次，竞争是概率问题。");
    }
}
