"""Discover the reference Java topic examples, compile at Java 17, and check their output."""

import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
TOPICS = ROOT / "stages" / "topics"
PACKAGE = re.compile(r"^\s*package\s+([\w.]+)\s*;", re.MULTILINE)
EXCLUDED = {"out", "target", "build", "data", "my_practices", "practice", "answers",
            "node_modules", "__pycache__"}

# These are stdout checks for the book examples. Timing, ports, vendor versions,
# unprotected counter results, and ordering across threads are not fixed.
BOOK_PATTERNS = {
    "csapp_bits_integers": [r"^int 溢出：-2147483648$", r"^byte 截断（按无符号解释）：44$"],
    "csapp_concurrency": [r"^普通 int 两线程各递增 100000 次后：\d+",
                          r"^AtomicInteger 同样条件后：200000（"],
    "csapp_exceptional_control_flow": [r"^正常命令 exitCode=0", r"exitCode=[1-9]\d*，是否失败=true$",
                                        r"^启动失败触发 Java IOException：IOException$"],
    "csapp_memory_hierarchy": [r"^行遍历求和：(\d+)，[^\n]*\n列遍历求和：\1，"],
    "csapp_network_programming": [r"^客户端发送：ping$", r"^服务端收到并原样写回：ping$", r"^客户端读到回显：ping$"],
    "csapp_system_io": [r"^复制后字节数：[1-9]\d*$"],
    "net_http_status": [r"^GET /health -> HTTP 200 \| 正文=ok$", r"^GET /missing -> HTTP 404 \| 正文=not found$",
                        r"^GET /health2 -> HTTP 404 \| 正文=not found$", r"^HEAD /health -> HTTP 200 \| 正文=$",
                        r"^GET /health 带标签 -> HTTP 304 \| 正文=$", r"^服务停止后 -> ConnectException"],
    "net_udp_tcp_sockets": [r"^接收方收到数据报：udp-ping \| 字节数=8$",
                            r"^服务端按字节流读到：tcp-ping\n服务端按字节流读到：second$"],
    "net_reliable_tcp": [r"^\[发送端\] 重传收到累计 ACK=33$", r"已交付段的起始序号=\[1, 33\]$",
                         r"^\[窗口已满\] 累计 ACK=129，剩余 rwnd=0$", r"幂等拦截重复请求"],
    "ostep_condition_semaphores": [r"^队列已满", r"^生产者已放入 3$", r"^消费者取出 1$(?s:.*?)^消费者取出 2$(?s:.*?)^消费者取出 3$"],
    "ostep_cpu_scheduling": [r"^平均周转 11\.0，平均响应 6\.66", r"^平均周转 6\.33\d*，平均响应 2\.0$", r"^平均周转 10\.0，平均响应 4\.0$"],
    "ostep_crash_consistency": [r"写 M） 状态\[D=旧, M=指新块\] -> 文件=垃圾",
                                r"写 D） 状态\[D=新, M=指旧块\] -> 文件=旧值", r"无 COMMIT，整体丢弃", r"已有 COMMIT，重放到完成"],
    "ostep_locks_atomics": [r"^CAS 自旋锁保护后精确计数：200000$", r"^竞争期间发生空转自旋次数[^\n]*：\d+$"],
    "ostep_process_api": [r"^退出码：0\n[^\n]*\d[^\n]*$"],
    "ostep_threads_races": [r"^竞态观察结果（可能小于 20000）：\d+$"],
}


def discover():
    sources = {}
    entries = {}
    for directory, folders, filenames in os.walk(TOPICS):
        folder = Path(directory)
        folders[:] = sorted(name for name in folders if name not in EXCLUDED
                            and not name.startswith(".") and not (folder / name).is_symlink())
        for name in sorted(filenames):
            source = folder / name
            if source.suffix != ".java" or source.is_symlink():
                continue
            match = PACKAGE.search(source.read_text(encoding="utf-8-sig"))
            if not match:
                raise ValueError(f"缺少 package：{source.relative_to(ROOT)}")
            package = match.group(1)
            parts = tuple(package.split("."))
            if folder.relative_to(TOPICS).parts[-len(parts):] != parts:
                raise ValueError(f"package 与目录不符：{source.relative_to(ROOT)} ({package})")
            qualified_name = f"{package}.{source.stem}"
            if qualified_name in sources:
                raise ValueError(f"重复的类：{qualified_name}，位于 {source} 和 {sources[qualified_name]}")
            sources[qualified_name] = source
            if name == "App.java":
                entries[qualified_name] = source
    if not entries:
        raise ValueError(f"未发现专题 App.java：{TOPICS}")
    return sources, entries


def output_checks(entries):
    patterns = {}
    for name, source in entries.items():
        topic = source.relative_to(TOPICS).parts[0]
        if topic in {"csapp", "ostep", "network"}:
            key = name.split(".")[-2]
            if key in BOOK_PATTERNS:
                patterns[name] = BOOK_PATTERNS[key]
    for line in (ROOT / "scripts" / "verify_manifest.tsv").read_text(encoding="utf-8-sig").splitlines():
        fields = line.split("\t")
        if not fields[0].startswith("stages/topics/"):
            continue
        if len(fields) < 5 or not all(fields[4:]):
            raise ValueError(f"专题清单缺少输出断言：{fields[0]}")
        name = fields[1]
        if name not in entries:
            raise ValueError(f"专题清单中已找不到入口：{name}")
        if name not in patterns:
            patterns[name] = [re.escape(fragment) for fragment in fields[4:]]
    missing = set(entries) - set(patterns)
    if missing:
        raise ValueError("新示例缺少关键输出断言：" + ", ".join(sorted(missing)))
    found_keys = {name.split(".")[-2] for name in entries}
    orphaned = set(BOOK_PATTERNS) - found_keys
    if orphaned:
        raise ValueError("专题断言找不到示例：" + ", ".join(sorted(orphaned)))
    return patterns


def checked_command(args, cwd, timeout):
    # Output files avoid hanging on inherited pipes when a JVM spawns another JVM.
    with tempfile.TemporaryFile() as stdout, tempfile.TemporaryFile() as stderr:
        with subprocess.Popen(args, cwd=cwd, stdin=subprocess.DEVNULL, stdout=stdout, stderr=stderr,
                              start_new_session=os.name != "nt") as process:
            try:
                process.wait(timeout)
            except (subprocess.TimeoutExpired, KeyboardInterrupt) as error:
                try:
                    if os.name == "nt":
                        subprocess.run(["taskkill", "/T", "/F", "/PID", str(process.pid)],
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=5)
                    else:
                        os.killpg(process.pid, signal.SIGKILL)
                except (OSError, subprocess.TimeoutExpired):
                    pass
                finally:
                    process.kill()
                if isinstance(error, KeyboardInterrupt):
                    raise
                raise ValueError(f"超过 {timeout} 秒，已终止：{args[-1]}") from error
            stdout.seek(0)
            stderr.seek(0)
            output = stdout.read().decode("utf-8", errors="replace").replace("\r\n", "\n")
            if process.returncode:
                diagnostic = stderr.read().decode("utf-8", errors="replace")
                raise ValueError(f"退出码 {process.returncode}\n{(output + diagnostic)[-3500:]}")
            return output


def main():
    sources, entries = discover()
    patterns = output_checks(entries)
    javac, java = shutil.which("javac"), shutil.which("java")
    if not javac or not java:
        raise ValueError("需要在 PATH 中提供 JDK 17+ 的 javac 和 java。")
    with tempfile.TemporaryDirectory(prefix="jrl-topic-java-") as directory:
        work = Path(directory)
        classes = work / "classes"
        classes.mkdir()
        # Keep arguments short and locale-independent even under a long Windows checkout.
        java_files = []
        for qualified_name, source in sorted(sources.items()):
            relative = Path("src", *qualified_name.split(".")).with_suffix(".java")
            (work / relative).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, work / relative)
            java_files.append(str(relative))
        checked_command([javac, "--release", "17", "-encoding", "UTF-8", "-proc:none", "-classpath",
                         str(classes), "-d", str(classes), *java_files], work, 90)
        print(f"已用 Java 17 编译目标联合编译 {len(sources)} 个源码文件，发现 {len(entries)} 个独立入口。")
        failures = 0
        for name in sorted(entries):
            case = work / name
            case.mkdir()
            try:
                output = checked_command([java, "-Dfile.encoding=UTF-8", "-Dstdout.encoding=UTF-8",
                                          "-Dstderr.encoding=UTF-8", "-Dsun.stdout.encoding=UTF-8",
                                          "-Dsun.stderr.encoding=UTF-8", f"-Djava.io.tmpdir={case}",
                                          "-cp", str(classes), name], case, 30)
                for pattern in patterns[name]:
                    if not re.search(pattern, output, re.MULTILINE):
                        raise ValueError(f"输出缺少 {pattern!r}\n{output[-2000:]}")
                print(f"PASS {name}", flush=True)
            except ValueError as error:
                failures += 1
                print(f"FAIL {name} —— {error}", flush=True)
        print(f"专题 Java：{len(entries) - failures} 通过 / {failures} 失败 / 共 {len(entries)} 项")
        return int(bool(failures))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError) as error:
        print(f"验证失败：{error}", file=sys.stderr)
        sys.exit(1)
