import { useRef, useState } from "react";
import { ArrowDownToLine, Check, CircleAlert, FileCheck2, FileUp, Laptop, ShieldCheck } from "lucide-react";
import type { LearningState } from "../lib/learning-store";
import { mergeStudioReport, parseStudioReport, type StudioReport } from "../lib/studio-report";
import { Dialog } from "./Dialog";
import { CopyText } from "./StudioCases";
import type { StudioTask } from "./StudioDeck";

export type StudioTransferMode = "run" | "import";
type Props = {
  task: StudioTask;
  state: LearningState;
  mode: StudioTransferMode;
  downloadDraft: () => void;
  onClose: () => void;
  onImport: (merged: LearningState, unchanged: boolean) => void;
};

function Command({ text }: { text: string }) {
  return <div className="st-command"><code>{text}</code><CopyText value={text} label="复制命令" iconOnly /></div>;
}

function RunSteps({ task, downloadDraft, hasDraft }: {
  task: StudioTask; downloadDraft: () => void; hasDraft: boolean;
}) {
  const path = `learning-local/src/${task.packageName.replaceAll(".", "/")}/${task.className}.java`;
  return (
    <div className="st-steps">
      <p>用 VS Code 打开项目根目录。在「终端 → 运行任务」选择下面的任务和题号 <code>{task.id}</code>，也可以直接运行相应命令。</p>
      <section>
        <strong>01　{hasDraft ? "带上网页草稿" : "初始化本地练习"}</strong>
        {hasDraft && <>
          <p>先下载并在 VS Code 打开文件，运行「Code-Learn · 导入当前 Java 草稿」。已有文件时请手动比较，工具会保留原文件。</p>
          <button className="st-link" onClick={downloadDraft}><ArrowDownToLine size={16} /> 下载 {task.className}.java</button>
        </>}
        <p>{hasDraft ? "从空模板开始或继续本地旧稿，" : ""}运行「Code-Learn · 初始化本地练习」。已有草稿会原样保留。</p>
        <Command text={`node web/scripts/studio.mjs init ${task.id}`} />
      </section>
      <section>
        <strong>02　写好 TODO 并保存</strong>
        <p>在 VS Code 快速打开文件，粘贴下面的相对路径。保留原包名和类名。</p>
        <Command text={path} />
      </section>
      <section>
        <strong>03　验证本地练习</strong>
        <p>运行「Code-Learn · 验证本地练习」。JDK 会编译并运行 {task.cases.length} 组输入。只运行你信任的代码。</p>
        <Command text={`node web/scripts/studio.mjs check ${task.id}`} />
        <p>编译失败时先按终端行号修改。只要编译成功，即使用例未通过也能导入报告。</p>
      </section>
    </div>
  );
}

export function StudioTransfer({ task, state, mode, onClose, onImport, downloadDraft }: Props) {
  const [tab, setTab] = useState(mode);
  const [report, setReport] = useState<StudioReport>();
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const readId = useRef(0);
  const key = `studio.${task.id}`;
  const draft = state.drafts[key];
  const evidence = report?.evidence;
  const conflict = report && draft && draft.code !== report.source;
  const older = evidence && state.evidence.some((prev) => prev.exerciseId === key && prev.sourceHash !== evidence.sourceHash
    && Date.parse(prev.createdAt) > Date.parse(evidence.createdAt));
  const confirm = conflict || (older && !draft);
  const read = async (file?: File) => {
    if (!file) return;
    const id = ++readId.current;
    setReport(undefined);
    setError("");
    setBusy(true);
    setReplace(false);
    try {
      const next = await parseStudioReport(file, task.id);
      if (readId.current === id) setReport(next);
    } catch (err) {
      if (readId.current === id) setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (readId.current === id) setBusy(false);
    }
  };
  function apply() {
    if (!report || (confirm && !replace)) return;
    try {
      const merged = mergeStudioReport(state, report, replace);
      onImport(merged, merged === state);
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  }
  return (
    <Dialog title={tab === "run" ? "VS Code 实测" : "导入报告"} onClose={onClose}>
      <div className="st-transfer">
        <div className="st-switch">
          <button aria-pressed={tab === "run"} onClick={() => setTab("run")}><Laptop size={17} /> 本机运行</button>
          <button aria-pressed={tab === "import"} onClick={() => setTab("import")}><FileCheck2 size={17} /> 报告与源码</button>
        </div>
        {tab === "run" ? <>
          <RunSteps task={task} hasDraft={!!draft} downloadDraft={downloadDraft} />
          <button className="button primary full-width" onClick={() => setTab("import")}><FileUp size={16} /> 选择验证报告</button>
        </> : <>
          <input type="file" hidden accept=".json,application/json" ref={picker} aria-label="选择工坊报告"
            onChange={(event) => { void read(event.target.files?.[0]); event.target.value = ""; }} />
          <button className={`st-drop ${over ? "is-over" : ""}`}
            onDragOver={(event) => { event.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(event) => { event.preventDefault(); setOver(false); void read(event.dataTransfer.files[0]); }}
            onClick={() => picker.current?.click()}>
            <FileUp size={27} />
            <strong>{busy ? "正在核对报告…" : report ? "重新选择报告" : "点击或拖入报告"}</strong>
            <code>learning-local/{task.id}.practice.json</code>
          </button>
          <p><ShieldCheck size={16} /> 报告含 Java 源码和运行输出。文件在浏览器内核对，不会上传或执行。</p>
          {report && evidence && <div className="st-summary">
            <strong><Check size={17} /> 已核对源码指纹与 {evidence.cases.length} 组用例</strong>
            <p>{new Date(evidence.createdAt).toLocaleString("zh-CN")} · {evidence.cases.filter(c => c.passed).length} / {evidence.cases.length} 通过</p>
            <p>{evidence.javaVersion.split("\n")[0]} · SHA-256 {evidence.sourceHash.slice(0, 12)}</p>
            <details>
              <summary>逐项查看实测输出</summary>
              {evidence.cases.map((test) => (
                <details key={test.label} className="st-preview-case">
                  <summary>{test.passed ? "通过" : "未通过"} · {test.label}</summary>
                  <pre>{`标准输入\n${test.input}\n预期输出\n${test.expected}\n\n实际输出\n${test.stdout || "（空）"}\n\n退出码 ${test.exitCode}`}</pre>
                  {test.stderr && <pre>{test.stderr}</pre>}
                </details>
              ))}
            </details>
            <details><summary>预览报告源码</summary><pre>{report.source}</pre></details>
            {confirm && <div className="st-conflict">
              <strong><CircleAlert size={17} /> 源码不同</strong>
              <p>{older || draft && Date.parse(draft.updatedAt) > Date.parse(evidence.createdAt)
                ? "这份报告早于已有记录。请核对版本后再决定是否恢复。"
                : "确认导入会替换本题网页草稿。建议先下载保留副本。"}</p>
              {draft && <>
                <details><summary>对照网页草稿</summary><pre>{draft.code}</pre></details>
                <button className="st-link" onClick={downloadDraft}><ArrowDownToLine size={16} /> 下载现有草稿</button>
              </>}
              <label className="checkbox-label"><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                我确认用报告源码替换网页草稿</label>
            </div>}
          </div>}
          {error && <div role="alert" className="st-error">{error}</div>}
          <div className="st-actions">
            <button className="button subtle" onClick={onClose}>取消</button>
            <button className="button primary" disabled={!report || !!confirm && !replace} onClick={apply}>确认导入</button>
          </div>
        </>}
      </div>
    </Dialog>
  );
}
