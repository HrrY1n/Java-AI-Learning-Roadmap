package com.javaroadmap.csapp.csapp_system_io;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;

/** CS:APP 第 10 章。复制一个临时文件，在关闭流后核对字节内容。 */
public final class App {
    private App() {
    }

    public static void main(String[] args) throws IOException {
        System.out.println("=== 系统级 I/O 与 Java 文件流 ===");
        Path directory = Files.createTempDirectory("jrl-io-");
        Path source = directory.resolve("source.txt");
        Path target = directory.resolve("copy.txt");
        try {
            Files.writeString(source, "system level I/O demo" + System.lineSeparator());
            try (InputStream input = Files.newInputStream(source);
                 OutputStream output = Files.newOutputStream(target)) {
                input.transferTo(output);
            }
            if (Files.mismatch(source, target) != -1) {
                throw new IOException("复制后内容不同");
            }
            System.out.println("复制后字节数：" + Files.size(target));
        } finally {
            Files.deleteIfExists(target);
            Files.deleteIfExists(source);
            Files.deleteIfExists(directory);
        }
        System.out.println("示例结束。请在本地独立完成练习，不要把演示输出当作生产验证。");
    }
}
