# 分页、页表与 TLB

## 1. Scenario：从一个具体问题出发
顺序遍历大数组通常比随机遍历更快，除了局部性还有地址转换原因。

## 2. Why：为什么这个问题值得系统理解
分页把虚拟内存切成固定页；TLB 缓存最近页表项，减少地址转换成本。

## 3. Concept：核心概念
虚拟地址拆分为虚拟页号和页内偏移；页表把虚拟页映射到物理帧。TLB 缓存映射，多级页表节省空间但增加间接层次。

## 4. Mental Model：把机制装进一张图
`物理地址 = (物理帧号 << 页内偏移位数) | 页内偏移`。页表和 TLB 给出的是帧号；先换算成页框基址，才能加上偏移。

TLB 未命中只说明翻译缓存里没有所需条目。若页已驻留，可从页表取得帧号并填充 TLB 后继续，无需磁盘。若映射不存在、权限不符或该页尚未驻留，则交给 OS 分别处理。

## 5. Minimal Code：最小示例
```java
int pageBits = 12;
long virtual = 0x1234_5678L;
long vpn = virtual >>> pageBits;
long offset = virtual & ((1L << pageBits) - 1);
System.out.printf("VPN=%x，offset=%x，重组=%x%n", vpn, offset, (vpn << pageBits) | offset);
```

## 6. Observe：先预测，再运行
先用十六进制输出 VPN 和 offset，再验证二者拼回原地址。

## 7. Modify：只改一个有意义的条件
在 JShell 中将 pageBits 改为 20，并重新执行 vpn、offset 和 printf 三行。赋给变量的旧计算结果不会自动随 pageBits 改变。

## 8. Exercise：独立完成
实现 splitVirtualAddress(virtual, pageBits)。假设使用 64 位无符号位模式，将本题参数限定在 1 到 63，并检验非法参数。Java long 移位会将位数按 64 取模，例如 1L << 64 与 1L 的位型相同。

## 9. Real Usage：联系 Java 与工程实践
分析内存映射、大页和顺序 I/O 性能时，用分页模型解释趋势。

## 来源与出处
《操作系统导论》（本地中文版）第 18-20 章（PDF 第 146-179 页）。
