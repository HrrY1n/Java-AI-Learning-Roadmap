package com.javaroadmap.stage03.deepdives.utf8io;

import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * 深化课 04：UTF-8 与文件 IO——"字符"如何变成磁盘上的"字节"。
 *
 * 场景：day02/day03 读写文件都带了 StandardCharsets.UTF_8。本课解释：
 * 为什么必须显式指定？字符集不匹配时数据如何损坏？路径相对谁解析？
 *
 * 心智模型：文件里只有字节。字符集是"字节<->字符"的翻译表。
 *   写入：字符 --编码表--> 字节；读取：字节 --同一张编码表--> 字符。
 *   两张表不一致 => 乱码或异常。数据不坏的前提：全程同一张表。
 *
 * Observe：预测每段输出；注意 file.encoding 在两台电脑上的可能差异。
 */
public class Utf8IoDemo {
    public static void main(String[] args) throws IOException {
        System.out.println("1) 默认字符集：" + Charset.defaultCharset());

        // 在进程工作目录创建独占临时文件，多次运行以及已有同名笔记都不会互相覆盖。
        Path path = Files.createTempFile(Path.of("."), "utf8_demo_", ".txt");
        try {
            showEncodings(path);
        } finally {
            Files.deleteIfExists(path);
        }
        System.out.println("6) 演示文件已删除");
    }

    private static void showEncodings(Path path) throws IOException {
        // 小、红各占 3 个 UTF-8 字节，逗号和两个数字各占 1 字节。
        Files.write(path, "小红,95".getBytes(StandardCharsets.UTF_8));

        byte[] raw = Files.readAllBytes(path);
        System.out.println("2) 文件字节数：" + raw.length + "（\"小红,95\" 是 5 个字符）");

        // 用同一张表读回：字符完好。
        String text = new String(raw, StandardCharsets.UTF_8);
        System.out.println("3) UTF-8 读回：" + text);

        // new String 遇到无效序列时会替换字符；错误解码不会改变 raw 或磁盘文件。
        String wrong = new String(raw, Charset.forName("GBK"));
        System.out.println("4) 用 GBK 读同一份字节：" + wrong);

        // 逐行读的规范写法：显式字符集 + try-with-resources 自动关闭。
        try (java.io.BufferedReader reader = Files.newBufferedReader(path, StandardCharsets.UTF_8)) {
            System.out.println("5) 按行读第一行：" + reader.readLine());
        }   // reader 在这里自动 close，即使中途抛异常也关闭——手工 close 可能被异常跳过
    }
}
