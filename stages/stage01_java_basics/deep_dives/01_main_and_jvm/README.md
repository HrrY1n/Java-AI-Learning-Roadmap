# 深化课 01：`main` 方法与"从源码到输出"到底发生了什么

对应示例：`com/javaroadmap/stage01/deepdives/jvmstart/MainAnatomyDemo.java`（本目录即源码根）

不传参数时只打印一行 `main 被调用了，args 长度 = 0`。在命令尾部加上 `hello 42` 后，第一行的长度变为 2，接下来两行分别打印 `args[0]` 和 `args[1]`。

## 场景：为什么值得搞清楚这个

你已经会点 IDE 的绿色三角，也照抄过 `javac ... / java ...` 两条命令。但当出现"编译成功却运行失败""找不到主类"时，能不能自己定位，取决于你脑中有没有这条链路：

```text
App.java --javac--> App.class（字节码） --java--> JVM 加载 --> 调用 main --> 打印输出
   你写的             平台无关            你输入的命令负责：告诉 JVM 去哪找、找哪个类
```

大多数初学者报错都发生在链条的第二、三段——**编译和运行是两个独立阶段，各自都可能失败，失败原因完全不同**。

## 必须理解

课程示例采用 `public static void main(String[] args)`。以下比较 JDK 17、21 的常规启动方式（未启用预览）与 JDK 25 的正式规则。

| 成分 | 在本课中的作用 | JDK 25 还能怎样写 |
| --- | --- | --- |
| `String[] args` | 接收类名后面的命令行参数；也可写作 `String... args` | 可以直接写无参 `main()`。单个 `String` 或 `int[]` 都不能作为入口参数。 |
| `void` | 入口没有返回值 | 仍须写 `void`。 |
| `public` | 传统入口需要公开访问 | 也接受 `protected` 和包访问级别。 |
| `static` | 启动器无需创建对象即可调用方法 | 也接受实例方法。启动类此时需要一个可用的非 `private` 无参构造器。 |

课堂采用传统入口，便于同一份代码在 JDK 17、21 和 25 上运行。如果 JDK 25 的启动类同时有无参和带 `String[]` 的合格入口，启动器优先选择带参数的方法，即使命令行没有传入参数。[Java SE 25 语言规范 §12.1.4](https://docs.oracle.com/javase/specs/jls/se25/html/jls-12.html#jls-12.1.4)

运行下方命令时，`hello` 和 `42` 都以字符串传入。省略这两个词时，启动器传入长度为 0 的数组。

## 理解原理：三个阶段各自由谁负责

1. **编译阶段（javac）**：检查语法和类型，把源码翻译成字节码。编译这个示例不会执行 `main`。语法和类型检查通过后，运行时仍可能因输入或下标出错。
2. **类加载（java 启动时）**：JVM 按 `-cp` 给出的位置，用**完整类名**逐级找目录（`com.javaroadmap...` → `com/javaroadmap/...`），把 `.class` 读进内存。找不到就是 `ClassNotFoundException`（见 [排查手册第 4 条](../../../../docs/跨平台问题排查.md)）。
3. **执行阶段**：JVM 调用 main，程序逐行执行，`System.out.println` 把字符交给"标准输出流"，显示在终端上。

**Observe（先预测再运行）**：

```text
javac -encoding UTF-8 -d out com/javaroadmap/stage01/deepdives/jvmstart/MainAnatomyDemo.java
java -cp out com.javaroadmap.stage01.deepdives.jvmstart.MainAnatomyDemo
java -cp out com.javaroadmap.stage01.deepdives.jvmstart.MainAnatomyDemo hello 42
```

预测：第 2、3 条命令分别打印几行？`42` 会以什么类型出现？再运行验证。

## 动手：修改一个条件

1. 在副本中把形参 `args` 和方法体内对它的引用一起改名为 `anything`，重新编译运行。预测两条命令的输出会不会变化。
2. 再取一份副本，把整个入口换成 `void main() { System.out.println("无参入口"); }`，保留类名和包名。它是合法的普通方法，JDK 17、21、25 都能编译。用同一版本的 `java` 启动刚编译的类：JDK 17/21（不启用预览）找不到传统入口，JDK 25 会打印 `无参入口`。只有 JDK 25 时，只验证该版本，再对照上表解释差异。
3. （拓展）运行 `javap -c -cp out com.javaroadmap.stage01.deepdives.jvmstart.MainAnatomyDemo`，查看编译后形成的字节码指令。

## 常见错误

- 在 IntelliJ 里能跑、命令行跑不了：IDE 帮你拼了 `-cp` 和 FQCN，命令行必须自己写对。两者差异见 [环境搭建第四节](../../../../docs/环境搭建.md#四编译并运行一个课程程序)。
- 有 `main` 却提示找不到入口：先用 `java -version` 核对运行时，再检查方法名、返回类型和参数是否符合该版本的规则。
- 修改代码后直接运行：跳过了重新编译，跑的还是旧 `.class`（[排查手册第 6 条](../../../../docs/跨平台问题排查.md)）。

## 独立练习

写一个 `EchoUpper` 类（放在本目录包结构下、新建你自己的子包或放进 `my_practices/`）：main 打印所有命令行参数的大写形式；无参数时打印提示 `用法：java EchoUpper 单词1 单词2` 并正常结束（退出码 0）。要求：不使用超出 Stage 01 的语法（循环 + 字符串方法即可）。

完成后自检：`java -cp out 你的FQCN hello world` 输出 `HELLO WORLD`；无参数运行输出用法提示。

## 与后面学习的联系

- 数组遍历写法的边界问题在 [深化课 03](../03_array_memory/README.md) 展开。
- `String` 的方法（大写转换等）在 Stage 02 系统学习。
- Stage 04 会回到这里：JVM 内存区域、GC 都建立在"JVM 加载并执行字节码"这个模型上。
