# 深化课 04：UTF-8 与文件 IO——"字符"如何变成磁盘上的"字节"

对应示例：`com/javaroadmap/stage03/deepdives/utf8io/Utf8IoDemo.java`
配套对照参考：`stages/stage03_java_core/existing_course/src/main/java/com/javaroadmap/stage03/student/FileStudentRepository.java`

**运行后你会看到什么**：6 行输出，其中第 4 行是故意用错编码表的"乱码现场"。看完本文你应该能解释乱码的产生机制、说清相对路径相对于谁，并理解 `try-with-resources` 解决什么问题。

## 场景

同一份字节，读取时选错字符集会得到不同的文字。Stage 03 的文件仓库读写时显式指定 UTF-8，使文件格式一目了然。`Files.readAllLines(path)` 和 `Files.newBufferedReader(path)` 的无字符集重载本身就采用 UTF-8；而 `new String(bytes)` 依赖 JVM 默认字符集，在 JDK 17 上可能随环境而变。

## 必须理解

**文件里只有字节，没有字符。** 字符集（charset）是"字节 ↔ 字符"的翻译表：

```text
写入：'小' --UTF-8 表--> 3 个字节    读取：3 个字节 --UTF-8 表--> '小'
```

用不同的表解码，可能得到乱码或解码异常。示例用 `new String(raw, GBK)` 得到的字符串显示有误，原始字节和磁盘文件仍然完好。若用错误字符（特别是替换字符）覆盖原文件，才可能丢失恢复信息。

**心智模型**：字符集不是"文件的属性"，是**读写两端共同的约定**。约定写进代码（`StandardCharsets.UTF_8`），而不是依赖机器默认值——这跟"接口约定"是同一种工程思想。

## 理解原理：相对路径相对谁、资源为什么必须关闭

**相对路径**：`Path.of(".")` 指向进程的工作目录。在示例的临时文件创建语句后加一行 `System.out.println(path.toAbsolutePath().normalize());`，分别在仓库根和课目录运行，比较输出目录。示例总是新建一个专用文件，在 `finally` 中只删除这次创建的那一个。

**try-with-resources**：`new BufferedReader(...)` 放进 `try (...)` 括号里，作用域结束（无论正常结束还是抛异常）自动调用 `close()`。传统写法的 `close()` 在异常路径上可能被跳过——文件句柄泄漏，程序开久了"打不开新文件"。对自己负责关闭的流、连接，优先用这个语法。

**Observe（先预测再运行）**：预测第 2 行——"小红,95" 是 5 个字符，写成 UTF-8 后是多少字节？（提示：UTF-8 里 ASCII 字符 1 字节、常用汉字 3 字节；答案应是 9。）预测第 4 行乱码的**形态**（问号？生僻汉字？还是直接抛异常）——乱码形态取决于两张表的差异，答案不唯一，重点是能解释。

## 动手：修改一个条件

1. 把写入改成 GBK、读取保持 UTF-8：运行后第 3 行输出什么？把这对"写入编码/读取编码"组合记录成你的乱码对照表。
2. 在副本中把 `Files.createTempFile` 的目录从 `Path.of(".")` 改为一个尚不存在的子目录，观察异常。再用 `Files.createDirectories` 创建目录后重新运行，与 `FileStudentRepository.writeAll` 的做法对照。

## 常见错误

- 用默认字符集 `new String(bytes)`（不带 charset 参数）：机器相关，两台电脑结果可能不同。
- 读文件忘记处理 `IOException`：文件不存在是**可预期的常规失败**，按 [异常设计深化课](../03_exception_design/README.md) 应该有明确表达。
- 只在 Windows 上验证过文件程序：常见 Windows 和 macOS 卷默认都不区分大小写，Linux 常区分；路径分隔符也可能不同，用相对路径 + 显式 UTF-8 是跨平台底线。

## 独立练习

在 `my_practices/` 写 `NotesStore`：`addNote(String)` 追加一行到 `notes.txt`（UTF-8），`readAll()` 返回全部笔记，`clear()` 删除文件。自检：添加含中文与 emoji 的笔记各一条，删库重建后内容一致；连续运行两次程序，旧笔记仍在（追加而非覆盖，对照 `day04simplenote` 的 `StandardOpenOption.APPEND`）。

## 与后面学习的联系

- Stage 05 的 MySQL 建表同样要选字符集（utf8mb4）：今天"全程一张表"的原则原样迁移。
- Stage 06 的 `application.yml` 配置文件、日志文件编码问题，排查思路与本课相同：先确认两端约定，再查数据本身。
