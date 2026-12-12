import { useId, useState, type ReactNode } from "react";
import { binaryTrace, bursts, cacheTrace, jobNames, schedulingTrace, searchValues, tcpTrace } from "../lib/mechanisms";
import type { AccessOrder, BinaryRule, Policy, TcpCase } from "../lib/mechanisms";
import "./mechanism-lab.css";

export function MechanismLab({ lessonId }: { lessonId: string }) {
  switch (lessonId) {
    case "algo-binary-search": return <BinaryLab key={lessonId} initial="any" />;
    case "algo-binary-boundary": return <BinaryLab key={lessonId} initial="first" />;
    case "csapp-memory-hierarchy": return <CacheLab />;
    case "ostep-cpu-scheduling": return <SchedulerLab />;
    case "net-reliable-tcp": return <TcpLab />;
    default: return null;
  }
}

function Panel({ title, description, controls, children }: { title: string; description: string; controls: ReactNode; children: ReactNode }) {
  const id = useId();
  return <section className="mechanism-lab" aria-labelledby={id}>
    <h2 id={id}>{title}</h2>
    <p className="mech-description">{description}</p>
    <div className="mech-controls">{controls}</div>
    {children}
  </section>;
}

function Steps({ last, children }: { last: number; children: (step: number) => ReactNode }) {
  const [step, setStep] = useState(0);
  return <>
    {children(step)}
    <div className="mech-actions">
      <span className="mech-count">步骤 {step} / {last}</span>
      <button type="button" disabled={step === 0} onClick={() => setStep(0)}>重置</button>
      <button type="button" disabled={step === 0} onClick={() => setStep(n => Math.max(0, n - 1))}>上一步</button>
      <button type="button" className="mech-next" disabled={step === last} onClick={() => setStep(n => Math.min(last, n + 1))}>下一步</button>
    </div>
  </>;
}

function BinaryLab({ initial }: { initial: BinaryRule }) {
  const [rule, setRule] = useState<BinaryRule>(initial);
  const [target, setTarget] = useState(4);
  const frames = binaryTrace(searchValues, target, rule);
  return <Panel title="二分查找怎样缩小区间？" description="在同一个有序数组里切换目标和命中规则，追踪闭区间的两端。" controls={<>
    <label>命中规则<select value={rule} onChange={e => setRule(e.target.value as BinaryRule)}>
      <option value="any">任意一个</option><option value="first">第一个</option><option value="last">最后一个</option>
    </select></label>
    <label>目标值<select value={target} onChange={e => setTarget(Number(e.target.value))}>
      {[1, 3, 4, 6, 9].map(n => <option key={n}>{n}</option>)}
    </select></label>
  </>}>
    <Steps key={`${rule}-${target}`} last={frames.length - 1}>{step => {
      const f = frames[step];
      return <>
        <div className="mech-array" role="group" aria-label="各数组元素的下标和值">
          {searchValues.map((n, i) => <div key={i} className={`mech-cell ${i === f.mid ? "mech-current" : ""} ${!f.done && i >= f.lo && i <= f.hi ? "mech-range" : ""}`}>
            <small>下标 {i}</small><strong>{n}</strong><span>{i === f.mid ? "中点" : i === f.found ? "已命中" : ""}</span>
          </div>)}
        </div>
        <div className="mech-readout"><span>{f.done ? "搜索结束" : `待查 [${f.lo}, ${f.hi}]`}</span><span>{f.done ? "返回下标" : "已记下标"} <b>{f.found}</b></span></div>
        <p role="status" className="mech-note">{f.note}{f.done && f.found < 0 ? " 未找到目标，返回 -1。" : ""}</p>
      </>;
    }}</Steps>
  </Panel>;
}

function CacheLab() {
  const [order, setOrder] = useState<AccessOrder>("row");
  const [lines, setLines] = useState<2 | 8>(2);
  const frames = cacheTrace(order, lines);
  return <Panel title="同一批元素，哪种访问更容易命中？" description="把 4×4 个 int 按行连续存放，每个缓存块装 2 个元素。直接映射的行号等于块号对缓存行数取余。" controls={<>
    <label>访问顺序<select value={order} onChange={e => setOrder(e.target.value as AccessOrder)}><option value="row">逐行</option><option value="column">逐列</option></select></label>
    <label>缓存行数<select value={lines} onChange={e => setLines(Number(e.target.value) as 2 | 8)}><option value={2}>2 行</option><option value={8}>8 行</option></select></label>
  </>}>
    <Steps key={`${order}-${lines}`} last={frames.length - 1}>{step => {
      const f = frames[step];
      return <>
        <div className="mech-cache-panels">
          <div><h3>内存中的元素下标</h3><div className="mech-matrix">{Array.from({ length: 16 }, (_, i) =>
            <span key={i} className={i === f.index ? "mech-current" : ""}>{i}</span>)}</div></div>
          <div><h3>缓存中的块</h3><div className="mech-slots">{f.cells.map((block, i) => <div key={i} className={i === f.slot ? "mech-current" : ""}><small>行 {i}</small><strong>{block === null ? "空" : `块 ${block}`}</strong></div>)}</div></div>
        </div>
        <div className="mech-readout"><span>命中 <b>{f.hits}</b></span><span>未命中 <b>{f.misses}</b></span></div>
        <p role="status" className="mech-note">{f.note}</p>
      </>;
    }}</Steps>
  </Panel>;
}

function SchedulerLab() {
  const [policy, setPolicy] = useState<Policy>("rr");
  const [quantum, setQuantum] = useState<1 | 4>(4);
  const frames = schedulingTrace(policy, quantum);
  return <Panel title="三个作业如何轮到 CPU？" description="A、B、C 同时到达，分别需要 8、4、1 个时间单位。每一步派发一次，忽略切换开销。" controls={<>
    <label>调度策略<select value={policy} onChange={e => setPolicy(e.target.value as Policy)}><option value="fifo">先到先服务 FIFO</option><option value="sjf">最短作业优先 SJF</option><option value="rr">轮转 RR</option></select></label>
    {policy === "rr" && <label>时间片<select value={quantum} onChange={e => setQuantum(Number(e.target.value) as 1 | 4)}><option value={1}>1</option><option value={4}>4</option></select></label>}
  </>}>
    <Steps key={`${policy}-${quantum}`} last={frames.length - 1}>{step => {
      const f = frames[step];
      return <>
        <h3>运行时间线 <small>每格 1 个时间单位</small></h3>
        <div className="mech-timeline">{Array.from({ length: 13 }, (_, t) => {
          const job = f.timeline[t];
          return <span key={t} className={job !== undefined ? "mech-filled" : ""} title={`时刻 ${t} 到 ${t + 1}`}>{job === undefined ? "·" : jobNames[job]}</span>;
        })}</div>
        <table className="mech-jobs"><caption>作业状态（到达时刻均为 0）</caption><thead><tr><th scope="col">作业</th><th scope="col">剩余</th><th scope="col">响应时间</th><th scope="col">周转时间</th></tr></thead>
          <tbody>{bursts.map((_, i) => <tr key={i}><th scope="row">{jobNames[i]}</th><td>{f.remaining[i]}</td><td>{f.first[i] ?? "—"}</td><td>{f.finished[i] ?? "—"}</td></tr>)}</tbody>
        </table>
        <div className="mech-readout"><span>时刻 <b>{f.time}</b></span><span>下一轮顺序 <b>{f.queue.map(i => jobNames[i]).join(" → ") || "已完成"}</b></span></div>
        <p role="status" className="mech-note">{f.note}</p>
      </>;
    }}</Steps>
  </Panel>;
}

function TcpLab() {
  const [scenario, setScenario] = useState<TcpCase>("loss");
  const frames = tcpTrace(scenario);
  return <Panel title="接收端交付后，发送端何时知道？" description={scenario === "full" ? "接收窗口为 128 字节，每段 32 字节。窗口用完后手动送入第五段，观察接收端怎样处理；应用在此期间未读取数据。" : "每段 32 字节，ACK 表示下一个期望字节。本模型丢弃乱序段，应用在实验期间不会读走缓冲区数据。"} controls={
    <label>传输情形<select value={scenario} onChange={e => setScenario(e.target.value as TcpCase)}><option value="normal">正常按序到达</option><option value="loss">回程 ACK 丢失</option><option value="reorder">乱序段先到</option><option value="full">接收窗口用完</option></select></label>
  }>
    <Steps key={scenario} last={frames.length - 1}>{step => {
      const f = frames[step];
      return <>
        <h3>接收端按序交付的字节</h3>
        <div className="mech-segments">{[1, 33, 65, 97, 129].map(seq => <div key={seq} className={f.segment === seq ? "mech-current" : ""}>
          <strong>{seq}–{seq + 31}</strong><small>{f.accepted.includes(seq) ? "已交付" : "未交付"}</small></div>)}</div>
        <dl className="mech-metrics"><div><dt>接收端期望</dt><dd>{f.expected}</dd></div><div><dt>在途 ACK</dt><dd>{f.pendingAck ?? "—"}</dd></div><div><dt>发送端已收 ACK</dt><dd>{f.senderAck ?? "—"}</dd></div><div><dt>剩余窗口</dt><dd>{f.windowBytes} B</dd></div></dl>
        <p role="status" className="mech-note">{f.note}</p>
      </>;
    }}</Steps>
  </Panel>;
}
