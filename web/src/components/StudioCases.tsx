import { useState } from "react";
import {
  ArrowLeft, ArrowRight, Check, CircleCheck, CircleX, Copy, Eye, EyeOff, Terminal,
} from "lucide-react";
import type { Evidence, EvidenceCase } from "../lib/learning-store";
import { normalizeOutput } from "../lib/services";
import { brief, type StudioTask } from "./StudioDeck";

type Preset = StudioTask["cases"][number];

// 只做读输入的短预测。选项不写入学习记录，也不能代替本地 Java 的运行结果。
function predict(task: StudioTask, preset: Preset) {
  const { expected, input } = preset;
  if (task.id === "calculator") {
    const options = ["计算结果", "输入提示", "运算错误"];
    const correct = expected.startsWith("结果") ? 0 : expected === "请输入数字" ? 1 : 2;
    return { question: "这次会输出哪一类信息？", options, correct };
  }
  const tokens = input.trim().split(/\s+/);
  if (task.id === "menu") {
    const count = expected.split("\n").filter((line) => line.startsWith("1 打招呼")).length;
    const choices = count < 3 ? [1, 2, 3] : [1, count-1, count, count+1];
    const options = choices.map((n) => `${n} 次`);
    return { question: "一共会打印几次菜单？", options, correct: choices.indexOf(count) };
  }
  const offset = task.id === "refactor" ? 1 : 0;
  const size = Number(tokens[offset]);
  if (size === 0) {
    return { question: "没有成绩时，应该怎么回应？", options: ["输出零分", "提示暂无数据", "不输出"], correct: 1 };
  }
  const answer = Number(expected.match(/及格人数：(\d+)/)?.[1]);
  const options = [...new Set([Math.max(0, answer-1), answer, Math.min(size, answer+1), size])].sort((a,b) => a-b);
  return { question: "有多少人及格？", options: options.map((n) => `${n} 人`), correct: options.indexOf(answer) };
}

// 用当前输入做一遍手算。只在学习者主动展开或已选对时展示推导。
function explain(task: StudioTask, preset: Preset): string {
  const tokens = preset.input.trim().split(/\s+/);
  if (task.id === "calculator") {
    if (preset.expected === "请输入数字") {
      const position = Number.isNaN(Number(tokens[0])) ? "第一个" : "第二个";
      return `${position}操作数不能读成数字。先检查这一步，失败后就不再进入计算分支。`;
    }
    if (preset.expected.startsWith("除数")) return "除数是 0。Java 的浮点除法可能得到无穷大或 NaN，业务规则要求先给出提示。";
    if (preset.expected.startsWith("暂不支持")) return `两个数都有效，但 ${tokens[1]} 不在四则运算中。要单独处理未知运算符。`;
    if (tokens[0] === "0.1") return "0.1 和 0.2 都不能用有限位的二进制小数精确表示。double 先近似存储再相加，直接打印结果会看到末尾的 4。";
    return `按输入顺序计算 ${tokens.join(" ")}。两个操作数按 double 处理，所以结果为整数时也有小数部分。`;
  }
  if (task.id === "menu") {
    const invalid = tokens.filter(token => !["0", "1", "2"].includes(token));
    return `每次读取前都先显示菜单，包括最后读到 0 的那一次。${invalid.length ? "遇到 " + invalid.join("、") + " 也要读走错误输入，否则下一轮会重复处理它。" : "读到 0 就退出，不再打印新菜单。"}`;
  }
  const line = task.id === "refactor" ? Number(tokens.shift()) : 60;
  const size = Number(tokens.shift());
  if (!size) return "第一个元素并不存在。先判断数组是否为空，就能避开下标越界和没有意义的平均分。";
  const passed = tokens.filter(value => Number(value) >= line);
  const sum = tokens.reduce((acc, value) => acc + Number(value), 0);
  return `及格线为 ${line} 分，等于也算。达标的分数有 ${passed.join("、")}。总分 ${sum} 除以 ${size} 得 ${sum/size}，除法前要让一个操作数成为浮点数。`;
}

function InputStrip({ task, preset }: {task: StudioTask; preset: Preset}) {
  const cells = preset.input.trim().split(/\s+/);
  const offset = task.id === "refactor" ? 2 : 1;
  const labels = task.id === "refactor" ? ["及格线", "数量"] : ["数量"];
  return (
    <div className="st-cells" aria-label="输入顺序">
      {cells.map((value, i) => {
        const label = task.id === "calculator" ? ["左值", "运算符", "右值"][i]
          : task.id === "menu" ? `第 ${i+1} 次` : labels[i] ?? `[${i-offset}]`;
        return (
          <div key={i} className={i < offset && task.id !== "menu" && task.id !== "calculator" ? "is-meta" : ""}>
            <strong>{value}</strong>
            <small>{label}</small>
          </div>
        );
      })}
    </div>
  );
}

function CaseOutput({ preset, actual }: {preset: Preset; actual?: EvidenceCase}) {
  const lines = normalizeOutput(preset.expected).split("\n");
  const stdout = actual && normalizeOutput(actual.stdout).split("\n");
  const diff = stdout ? Array.from({length: Math.max(stdout.length, lines.length)}).findIndex((_, i) => lines[i] !== stdout[i]) : -1;
  return (
    <div className="st-output">
      {actual && (
        <strong className={actual.passed ? "is-ok" : "is-wrong"}>
          {actual.passed ? <><CircleCheck size={16} /> 本次输出与预期一致</> :
            <><CircleX size={16} /> {actual.exitCode !== 0 ? `程序异常结束，退出码 ${actual.exitCode}` :
              !actual.stdout ? "没有收到输出" : `从第 ${diff + 1} 行开始不同`}</>}
        </strong>
      )}
      <div className={actual ? "st-compare" : ""}>
        <div><b>预期输出</b><pre>{preset.expected}</pre></div>
        {actual && <div><b>实际输出</b><pre>{actual.stdout || "（空）"}</pre></div>}
      </div>
      {actual?.stderr && <details><summary>查看错误输出</summary><pre>{actual.stderr}</pre></details>}
    </div>
  );
}

export function CopyText({ value, label = "复制", iconOnly = false }: { value: string; label?: string; iconOnly?: boolean }) {
  const [result, setResult] = useState("");
  return (
    <button className="st-copy" aria-label={result || label} title={result || label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setResult("已复制");
        } catch { setResult("请手动复制"); }
        setTimeout(() => setResult(""), 2000);
      }}>
      {result === "已复制" ? <Check size={15} /> : <Copy size={15} />}
      {result || (!iconOnly && label)}
    </button>
  );
}

function CaseDetail({ task, preset, actual }: { task: StudioTask; preset: Preset; actual?: EvidenceCase }) {
  const [choice, setChoice] = useState<number>();
  const [show, setShow] = useState(Boolean(actual));
  const { question, options, correct } = predict(task, preset);
  return (
    <div className="st-case-body">
      <div className="st-console">
        <div className="st-row"><span><Terminal size={16} /> 标准输入</span><CopyText value={preset.input} label="复制输入" /></div>
        <InputStrip task={task} preset={preset} />
        <p>{brief[task.id].input}</p>
      </div>
      {!actual && <>
        <h3>{question}</h3>
        <div className="st-choices">
          {options.map((label, i) => (
            <button key={label} aria-pressed={choice === i}
              className={choice !== i ? "" : i === correct ? "is-ok" : "is-wrong"}
              onClick={() => { setChoice(i); setShow(i === correct); }}>
              {label}{choice === i && (i === correct ? <CircleCheck size={16} /> : <CircleX size={16} />)}
            </button>
          ))}
        </div>
        <p role="status" className="st-feedback">
          {choice !== undefined && (choice === correct ? "预测正确。再换一组输入试试。" : "再按顺序读一遍输入，试着排除一个选项。")}
        </p>
      </>}
      {show && <>
        <CaseOutput preset={preset} actual={actual} />
        <p className="st-reason">{explain(task, preset)}</p>
      </>}
      {!actual && <button className="st-link" aria-expanded={show} onClick={() => setShow(!show)}>
        {show ? <EyeOff size={16} /> : <Eye size={16} />}{show ? "收起预期输出" : "查看预期输出"}
      </button>}
    </div>
  );
}

export function StudioCases({ task, evidence, index, select }: {
  task: StudioTask; evidence?: Evidence | null; index: number; select: (i: number) => void;
}) {
  const preset = task.cases[index];
  const count = task.cases.length;
  return (
    <section className="st-panel st-cases" aria-label="用例实验">
      <header className="st-row">
        <h2>{evidence ? "实测对照" : "预测输出"}</h2>
        <span className="st-count">{evidence ? `${evidence.cases.filter(c=>c.passed).length} / ${count} 通过` : `用例 ${index+1} / ${count}`}</span>
      </header>
      <div className="st-case-nav">
        <button aria-label="上一个用例" onClick={() => select((index + count - 1) % count)}><ArrowLeft size={16} /></button>
        <select aria-label="切换用例" value={index} onChange={(event) => select(Number(event.currentTarget.value))}>
          {task.cases.map(({ label }, i) => (
            <option key={label} value={i}>
              {String(i+1).padStart(2, "0")}　{label}{evidence ? (evidence.cases[i].passed ? " · 通过" : " · 未通过") : ""}
            </option>))}
        </select>
        <button aria-label="下一个用例" onClick={() => select((index + 1) % count)}><ArrowRight size={16} /></button>
      </div>
      <CaseDetail key={`${index}-${evidence?.id ?? "predict"}`} task={task} preset={preset} actual={evidence?.cases[index]} />
    </section>
  );
}
