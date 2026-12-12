package com.javaroadmap.csapp.csapp_exceptional_control_flow;

import java.io.InputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * 教学示例：CSAPP Chapter 8——异常控制流（ECF）、进程生命周期回收与退出码语义。
 * 来源：《CSAPP, 3rd Global Edition》Chapter 8
 *
 * 与 Java 异常的本质分界：
 * - try/catch 只捕获 JVM 内部的语言级异常；
 * - 子进程非 0 退出码、进程挂起超时与 OS 信号属于操作系统进程控制流，Java 不会替你自动抛异常！
 */
public final class App {
    private App() {}

    static final class ProcessOutcome {
        final int exitCode;
        final boolean timedOut;
        final List<String> outputLines;

        ProcessOutcome(int exitCode, boolean timedOut, List<String> outputLines) {
            this.exitCode = exitCode;
            this.timedOut = timedOut;
            this.outputLines = outputLines;
        }
    }

    /**
     * 受控执行子进程：并发引流合并后的标准输出/错误流（防止管道缓冲区写满死锁），
     * 达到等待时限后请求终止直接子进程，再等待其实际退出并获取状态。
     */
    static ProcessOutcome runControlled(List<String> command, long timeoutSeconds)
            throws IOException, InterruptedException {
        Process process = new ProcessBuilder(command).redirectErrorStream(true).start();
        // 持续排空管道，只保留最多 64 KiB 供教学观察。子命令均为本机直接子进程。
        FutureTask<List<String>> output = new FutureTask<>(() -> {
            try (InputStream input = process.getInputStream()) {
                byte[] prefix = input.readNBytes(64 * 1024);
                input.transferTo(OutputStream.nullOutputStream());
                return new String(prefix, StandardCharsets.UTF_8).lines().toList();
            }
        });
        Thread reader = new Thread(output, "child-output-reader");
        reader.setDaemon(true);
        reader.start();
        try {
            process.getOutputStream().close(); // 本例不给子进程提供交互输入
            boolean timedOut = !process.waitFor(timeoutSeconds, TimeUnit.SECONDS);
            if (timedOut) {
                process.destroyForcibly();
                process.waitFor();
            }
            try {
                return new ProcessOutcome(process.exitValue(), timedOut, output.get(2, TimeUnit.SECONDS));
            } catch (ExecutionException e) {
                if (timedOut && e.getCause() instanceof IOException) {
                    return new ProcessOutcome(process.exitValue(), true, List.of());
                }
                throw new IOException("读取子进程输出失败", e.getCause());
            } catch (TimeoutException e) {
                throw new IOException("输出管道在子进程退出后仍未关闭", e);
            }
        } finally {
            if (process.isAlive()) {
                process.destroyForcibly();
            }
        }
    }

    public static void main(String[] args) throws Exception {
        System.out.println("=== CSAPP Ch.8：进程控制流、退出码与语言异常分界 ===");

        String launcher = Path.of(System.getProperty("java.home"), "bin",
                System.getProperty("os.name").startsWith("Windows") ? "java.exe" : "java").toString();
        // 1. 成功命令：exitCode = 0
        ProcessOutcome ok = runControlled(List.of(launcher, "-version"), 10);
        System.out.println("正常命令 exitCode=" + ok.exitCode + "（0 表示成功），首行输出="
                + (ok.outputLines.isEmpty() ? "(空)" : ok.outputLines.get(0)));

        // 2. 子进程自身失败（传非法参数给 java）：ProcessBuilder 不会抛异常，而是正常返回非 0 exitCode！
        ProcessOutcome badArg = runControlled(List.of(launcher, "--nonexistent-flag-for-ecf-test"), 10);
        System.out.println("子进程非零退出未抛 Java 异常，必须主动检查：exitCode=" + badArg.exitCode
                + "，是否失败=" + (badArg.exitCode != 0));

        // 3. 启动不存在的可执行程序：启动阶段失败，例如路径不存在或没有执行权限，可能抛出 IOException
        try {
            runControlled(List.of("definitely_missing_executable_v22"), 5);
        } catch (IOException e) {
            System.out.println("启动失败触发 Java IOException：" + e.getClass().getSimpleName());
        }
    }
}
