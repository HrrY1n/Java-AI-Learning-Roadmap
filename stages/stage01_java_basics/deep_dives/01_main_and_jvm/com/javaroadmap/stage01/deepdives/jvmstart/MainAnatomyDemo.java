package com.javaroadmap.stage01.deepdives.jvmstart;

/**
 * 深化课 01：main 方法与"从源码到输出"的全过程。
 *
 * 场景：你每天都在点 Run，但 IDE 替你藏掉了三件事——编译、类加载、找 main。
 * 心智模型：javac 把 .java 翻译成平台无关的 .class；java 命令启动 JVM，
 * 在 classpath 里按完整类名找到 .class，加载后调用它的 main，程序结束后 JVM 退出。
 *
 * Observe：先预测下面两个运行方式各打印什么，再运行验证——
 *   1) java -cp out com.javaroadmap.stage01.deepdives.jvmstart.MainAnatomyDemo
 *   2) 同上，但在末尾追加参数： hello 42
 *
 * Modify：在副本中一起改名形参和方法体中的引用。试着把整个方法换成无参 void main()，
 *         比较传统启动方式与 JDK 25 的行为（见本课 README）。
 */
public class MainAnatomyDemo {

    // public 是传统入口的访问级别。
    // static 使启动器可以直接通过类调用这个方法。
    // void：main 自身不返回结果；程序的状态通过输出、文件等副作用体现。
    // String[] args：启动命令里跟在类名后面的参数，由 JVM 装进这个字符串数组。
    public static void main(String[] args) {
        System.out.println("main 被调用了，args 长度 = " + args.length);

        for (int i = 0; i < args.length; i++) {
            System.out.println("args[" + i + "] = " + args[i]);
        }

        // 循环条件 i < args.length 保证最后一个有效下标是 args.length - 1。
        // 如果写成 i <= args.length，最后一次循环就会越界（见 03_array_memory 深化课）。
    }
}
