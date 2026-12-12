# 数据完整性：校验和与保护

## 1. Scenario：从一个具体问题出发
读取多年前的备份发现某字节错了，但文件系统没有报错。

## 2. Why：为什么这个问题值得系统理解
介质可能静默损坏；完整性保护需要检测甚至纠正。

## 3. Concept：核心概念
普通奇偶校验能发现奇数个位翻转，但单个校验位不能定位并纠正坏位。若一个块的丢失位置已知，带条带奇偶的冗余可以重建它。CRC32 适合检测意外损坏；校验失败后需要可信副本或纠错码才能修复。

## 4. Mental Model：把机制装进一张图
`写入数据 + checksum -> 存储 -> 读取 -> 校验 -> 异常时从可信副本或纠错码恢复`。

## 5. Minimal Code：最小示例
```java
long checksum(byte[] data) {
    var crc = new java.util.zip.CRC32();
    crc.update(data);
    return crc.getValue();
}
byte[] data = {1, 2, 3};
long before = checksum(data);
data[1] ^= 1;
System.out.println(before == checksum(data));
```

## 6. Observe：先预测，再运行
在 JShell 运行。先解释 data[1] ^= 1 只改动哪一位，再查看布尔结果。每次用新 CRC32 对象从同一初态计算；若复用旧对象，必须先 reset，否则第二次 update 会继续计算拼接数据的 CRC。

## 7. Modify：只改一个有意义的条件
将 CRC32 和 SHA-256 都用于同一份数据。记录改动后摘要的变化，再解释为什么数据与摘要一同被改写时，无密钥摘要本身并不能证明发送者身份。

## 8. Exercise：独立完成
实现 `withChecksum(byte[] data)`，返回数据和校验值；读取时先校验再返回。

## 9. Real Usage：联系 Java 与工程实践
备份、下载校验、日志归档需要完整性策略；安全签名需要另外的密码学机制。

## 来源与出处
《操作系统导论》（本地中文版）第 44 章（PDF 第 421-431 页）。

[OSTEP 作者公开讲义：数据完整性](https://pages.cs.wisc.edu/~remzi/OSTEP/file-integrity.pdf)
