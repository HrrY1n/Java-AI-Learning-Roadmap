package com.javaroadmap.ostep.ostep_condition_semaphores;

/**
 * 教学示例：条件变量、生产者消费者与信号量
 * 来源：操作系统导论（本地中文版）第 30-31 章
 * 真实启动两个线程：队列容量为 2，生产者尝试放入第 3 个元素时会发现队列已满，
 * 消费者取走元素后才可能成功。ArrayBlockingQueue 的实现使用锁和条件变量。
 */
public final class App {
    private App() {
    }

    public static void main(String[] args) throws Exception {
        System.out.println("=== 条件变量、生产者消费者与信号量 ===");
        java.util.concurrent.BlockingQueue<Integer> queue = new java.util.concurrent.ArrayBlockingQueue<>(2);
        var fullObserved = new java.util.concurrent.CountDownLatch(1);
        Thread producer = new Thread(() -> {
            try {
                for (int item = 1; item <= 3; item++) {
                    System.out.println("生产者准备放入 " + item + "（队列容量 2）");
                    if (!queue.offer(item)) {
                        // offer 立即返回 false 说明队列已满；put 会在此阻塞，直到消费者腾出空间
                        System.out.println("队列已满，生产者准备调用 put 等待空间...");
                        fullObserved.countDown();
                        queue.put(item);
                    }
                    System.out.println("生产者已放入 " + item);
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                fullObserved.countDown(); // 较大容量时，全部放完也允许消费者启动
            }
        });
        Thread consumer = new Thread(() -> {
            try {
                fullObserved.await(); // 容量为 1 或 2 时，让消费者等到 offer 首次报告已满
                for (int i = 1; i <= 3; i++) {
                    Integer taken = queue.take(); // 队列空时阻塞
                    System.out.println("消费者取出 " + taken);
                    Thread.sleep(50);
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        producer.start();
        consumer.start();
        producer.join();
        consumer.join();
        System.out.println("提示：成功取出才会腾出槽位；取出和放入的日志顺序取决于随后哪个线程先打印。");
        System.out.println("示例结束。请在本地独立完成练习，不要把演示输出当作生产验证。");
    }
}
