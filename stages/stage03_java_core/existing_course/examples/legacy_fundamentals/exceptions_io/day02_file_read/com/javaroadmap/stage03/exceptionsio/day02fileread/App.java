package com.javaroadmap.stage03.exceptionsio.day02fileread;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

/** 知识点：文件读取。 */
public class App {
    public static void main(String[] args) {
        Path lessonSource = Path.of("com", "javaroadmap", "stage03", "exceptionsio", "day02fileread", "App.java");
        // 支持在本课目录运行，也支持从 VS Code 打开仓库根目录后点 Run。
        Path path = lessonSource;
        if (args.length > 0) {
            path = Path.of(args[0]);
        } else if (!Files.isRegularFile(lessonSource)) {
            path = Path.of("stages/stage03_java_core/existing_course/examples/legacy_fundamentals/exceptions_io/day02_file_read").resolve(lessonSource);
        }

        try {
            List<String> lines = Files.readAllLines(path, StandardCharsets.UTF_8);
            System.out.println("读取文件：" + path.toAbsolutePath());
            System.out.println("总行数：" + lines.size());

            int count = Math.min(5, lines.size());
            for (int i = 0; i < count; i++) {
                System.out.println((i + 1) + ": " + lines.get(i));
            }
        } catch (IOException e) {
            System.err.println("读取文件失败：" + path.toAbsolutePath().normalize() + "（" + e.getMessage() + "）");
        }
    }
}

