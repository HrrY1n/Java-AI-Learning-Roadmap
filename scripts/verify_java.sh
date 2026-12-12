#!/usr/bin/env bash
# 跨平台 Java 课程验证脚本（bash 版；PowerShell 版见 verify_java.ps1，两者语义一致）。
# 用法：在仓库根目录执行  bash scripts/verify_java.sh
# 在逐项隔离的临时源码副本中编译、运行并校验输出，退出时统一删除临时目录。
# macOS 自带 bash 3.2 也可运行（未使用 bash 4 特性）。
set -u

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MANIFEST="$REPO_ROOT/scripts/verify_manifest.tsv"
TIMEOUT_SECONDS=30

if ! command -v javac >/dev/null 2>&1 || ! command -v java >/dev/null 2>&1; then
    echo "错误：找不到 javac 或 java，请先阅读 docs/环境搭建.md"
    exit 2
fi

echo "== 环境信息 =="
echo "OS: $(uname -s) $(uname -m)"
echo "javac: $(javac -version 2>&1)"
echo "java: $(java -version 2>&1 | head -n 1)"
echo ""

WORK_DIR="$(mktemp -d)" || exit 2
trap 'rm -rf "$WORK_DIR"' EXIT

# 清单先剥离 CR 再读取：即使检出配置把该文件转成 CRLF，也不会把 \r 带进断言列。
# （.gitattributes 已强制 *.tsv eol=lf，这里是第二道保险。）
MANIFEST="$WORK_DIR/manifest.tsv"
tr -d '\r' < "$REPO_ROOT/scripts/verify_manifest.tsv" > "$MANIFEST" || exit 2

TOTAL=0
PASSED=0
FAILED=0

prepare_lesson() {
    local original="$1" sandbox="$2" file relative destination
    # 只复制课程 Java 源码，并保留 package 路径。原目录中的笔记、数据库和输出不会进入实验。
    (cd "$original" && find . \
        \( -path './out' -o -path './data' -o -path './target' \) -prune -o \
        -type f -name '*.java' -print0) > "$WORK_DIR/source-list" || return 1
    [ -s "$WORK_DIR/source-list" ] || return 1
    sources=()
    while IFS= read -r -d '' file; do
        relative="${file#./}"
        destination="$sandbox/$relative"
        mkdir -p "${destination%/*}" && cp "$original/$relative" "$destination" || return 1
        sources+=("$destination")
    done < "$WORK_DIR/source-list"
}

while IFS=$'\t' read -r root fqcn stdin_fix _artifacts expects_rest || [ -n "${root:-}" ]; do
    case "$root" in
        ''|'#'*) continue ;;
    esac

    TOTAL=$((TOTAL + 1))
    label="[$TOTAL] $fqcn"
    src_root="$REPO_ROOT/$root"

    if [ ! -d "$src_root" ]; then
        echo "FAIL $label —— 源码根不存在：$root"
        FAILED=$((FAILED + 1))
        continue
    fi

    lesson_dir="$WORK_DIR/lesson-$TOTAL"
    if ! prepare_lesson "$src_root" "$lesson_dir"; then
        echo "FAIL $label —— 无法准备临时 Java 源文件：$root"
        FAILED=$((FAILED + 1))
        continue
    fi

    if ! javac -encoding UTF-8 -d "$lesson_dir/out" "${sources[@]}" 2> "$WORK_DIR/javac_err.txt"; then
        echo "FAIL $label —— 编译失败："
        tail -n 15 "$WORK_DIR/javac_err.txt"
        FAILED=$((FAILED + 1))
        continue
    fi

    # 运行：工作目录 = 本项临时源码根；交互程序从 fixture 提供输入。
    # 后台启动 + 轮询等待，超时时整树终止：java 可能经 Oracle javapath 垫片
    # 再启动真实 JVM，timeout/kill 只能杀掉垫片，真实 JVM 会变成孤儿继续运行。
    stdout_file="$WORK_DIR/stdout.txt"
    stderr_file="$WORK_DIR/stderr.txt"
    redirect_in="/dev/null"
    if [ "$stdin_fix" != "-" ]; then
        redirect_in="$REPO_ROOT/scripts/$stdin_fix"
    fi

    ( cd "$lesson_dir" && exec java -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8 -Dfile.encoding=UTF-8 -cp out "$fqcn" \
        < "$redirect_in" ) > "$stdout_file" 2> "$stderr_file" &
    java_pid=$!
    # 按实际经过的秒数计时，避免 Git Bash 启动 sleep 的开销放大超时时间。
    deadline=$((SECONDS + TIMEOUT_SECONDS))
    while kill -0 "$java_pid" 2>/dev/null && [ "$SECONDS" -lt "$deadline" ]; do
        if ! sleep 0.1 2>/dev/null; then
            # 极少数平台不支持小数 sleep：退化为 1 秒粒度
            sleep 1
        fi
    done

    timed_out=0
    if kill -0 "$java_pid" 2>/dev/null; then
        timed_out=1
        case "$(uname -s)" in
            *MINGW*|*MSYS*|*CYGWIN*)
                # Git Bash：把 MSYS pid 换算成 Windows pid 后整树终止（含 javapath 垫片的真实 JVM）
                win_pid="$(ps -W | awk -v p="$java_pid" '$1 == p { print $4; exit }')"
                [ -n "$win_pid" ] && taskkill //PID "$win_pid" //T //F >/dev/null 2>&1
                ;;
        esac
        kill "$java_pid" 2>/dev/null
        sleep 1
    fi
    wait "$java_pid" 2>/dev/null
    run_rc=$?

    if [ "$timed_out" -eq 1 ]; then
        echo "FAIL $label —— 运行超时（${TIMEOUT_SECONDS}s），可能存在死循环或菜单等待"
        FAILED=$((FAILED + 1))
        continue
    fi

    if [ $run_rc -ne 0 ]; then
        echo "FAIL $label —— 运行失败（exit=$run_rc）："
        tail -n 15 "$stderr_file"
        FAILED=$((FAILED + 1))
        continue
    fi

    # 校验预期输出子串
    IFS=$'\t' read -r -a expects <<< "$expects_rest"
    missing=""
    all_ok=1
    for exp in "${expects[@]}"; do
        [ -z "$exp" ] && continue
        if ! grep -qF -- "$exp" "$stdout_file"; then
            all_ok=0
            missing="$missing 「$exp」"
        fi
    done

    if [ $all_ok -eq 1 ]; then
        echo "PASS $label"
        PASSED=$((PASSED + 1))
    else
        echo "FAIL $label —— 输出缺少：$missing"
        echo "---- 实际输出前 15 行 ----"
        head -n 15 "$stdout_file"
        FAILED=$((FAILED + 1))
    fi
done < "$MANIFEST"


echo ""
if [ "$TOTAL" -eq 0 ]; then
    echo "错误：清单中没有可运行的课程。"
    exit 2
fi
echo "== 结果：$PASSED 通过 / $FAILED 失败 / 共 $TOTAL 项 =="
[ $FAILED -eq 0 ]
