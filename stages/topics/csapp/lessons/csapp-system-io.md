# 系统级 I/O 与 Java 文件流

## 1. Scenario：从一个具体问题出发
文件复制小文件没问题，大文件或异常路径却出现句柄泄漏和半成品。

## 2. Why：为什么这个问题值得系统理解
I/O 不只是读写字符串；缓冲、阻塞、错误传播和资源关闭都影响正确性。

## 3. Concept：核心概念
操作系统用文件描述符表示打开文件。Java `InputStream/OutputStream` 包装底层通道；缓冲流减少系统调用；try-with-resources 负责关闭。

## 4. Mental Model：把机制装进一张图
`Java 流 -> 缓冲区 -> 通道/文件描述符 -> 操作系统文件`。

正数 n = input.read(buf) 表示这一轮有效的字节数；短读仍可能有后续数据，非空缓冲区返回 -1 才表示 EOF。Files.newOutputStream(target) 默认会截断已有文件。若复制失败也要保住旧目标，应在同目录写独立临时文件、校验内容后再发布。文件大小相等无法排除内容差错。

## 5. Minimal Code：最小示例
在 JShell 中执行以下片段。为实验新建一个临时目录，使用 `CREATE_NEW` 确保写入只会发生在新文件中。

```java
import java.nio.file.*;

var dir = Files.createTempDirectory("csapp-io-");
var source = Files.writeString(dir.resolve("source.txt"), "abc");
var target = dir.resolve("copy.txt");
try (var input = Files.newInputStream(source);
     var output = Files.newOutputStream(target, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)) {
    input.transferTo(output);
}
System.out.println(Files.mismatch(source, target));
```

## 6. Observe：先预测，再运行
两个文件的大小都是 3 字节。关闭流后比较，`Files.mismatch` 返回 `-1` 表示内容相同。保留 copy.txt 并单独重跑上面的 try 块，应得到 `FileAlreadyExistsException`，原目标仍为 `abc`。再将读取路径换成目录内不存在的文件，观察哪一个流先打开失败。

## 7. Modify：只改一个有意义的条件
在实验目录中用 `Files.writeString(target, "axc")` 把复制品改成相同长度的另一串字符。重新比较大小，再运行 `Files.mismatch(source, target)`，它返回第一个不同字节的偏移量 `1`。完成后用 `Files.delete(target)`、`Files.delete(source)`、`Files.delete(dir)` 收回本次实验文件。

## 8. Exercise：独立完成
在自己独占的临时目录实现 `safeCopy(Path source, Path target)`，假设复制期间源文件内容固定、目标父目录已经存在。

1. 若目标已存在且 `Files.isSameFile(source, target)` 为真，在写入前拒绝复制。两个路径、包括硬链接，可能指向同一文件。
2. 在目标父目录创建独立临时文件。复制到临时文件，关闭流，然后确认 `Files.mismatch(source, temporary) == -1`。
3. 校验通过再尝试以原子移动发布。若文件系统不支持所需的原子移动，或不允许原子替换已有目标，报告失败并保留旧目标。失败只清理本次创建的临时文件。
4. 验证复制到新路径、源和目标相同、源不存在且目标已有内容三种情况。在支持原子替换的文件系统上，再验证正确覆盖旧目标。

## 9. Real Usage：联系 Java 与工程实践
日志、导入导出和上传下载都应处理编码、异常、原子替换与句柄释放。

## 来源与出处
《CSAPP, 3rd Global Edition》Chapter 10（PDF 第 926-954 页）。
