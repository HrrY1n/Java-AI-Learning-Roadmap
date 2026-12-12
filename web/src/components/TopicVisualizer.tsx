import { useState } from "react";
import {
  Binary,
  GitBranch,
  ArrowRight,
  RotateCcw,
  Plus,
  Minus,
  Layers,
} from "lucide-react";

interface VisualizerProps {
  type: string;
}

// 按专题课程传入的 type 分派交互演示；未知 type 返回空内容而非渲染错误组件。
export function TopicVisualizer({ type }: VisualizerProps) {
  if (type === "complexity-ladder") {
    return <ComplexityLadderDemo />;
  }
  if (type === "array-addressing") {
    return <ArrayAddressingDemo />;
  }
  if (type === "linkedlist-pointer") {
    return <LinkedListPointerDemo />;
  }
  if (type === "circular-queue") {
    return <CircularQueueDemo />;
  }
  if (type === "git-three-trees") {
    return <GitThreeTreesDemo />;
  }
  if (type === "git-merge-tree") {
    return <GitMergeTreeDemo />;
  }
  return null;
}

// 1. 算法：大 O 复杂度阶梯与算力对比
// 固定对数轴：左端为 0.1，右端为所有示例中的最大值 2^64。
function ComplexityLadderDemo() {
  const [n, setN] = useState<number>(16);

  const tiers: Array<{ name: string; calc: number; color: string }> = [
    { name: "常数阶 O(1)", calc: 1, color: "#0d9488" },
    { name: "对数阶 O(log n)", calc: Math.log2(n), color: "#059669" },
    { name: "线性阶 O(n)", calc: n, color: "#2563eb" },
    { name: "线性对数阶 O(n log n)", calc: n * Math.log2(n), color: "#d97706" },
    { name: "平方阶 O(n²)", calc: n * n, color: "#ea580c" },
    { name: "指数阶 O(2ⁿ)", calc: 2 ** n, color: "#e11d48" },
  ];

  const formatCount = (value: number) => {
    if (value < 1_000_000) return value.toLocaleString("en-US");
    const [coefficient, exponent] = value.toExponential(2).split("e+");
    return "≈" + coefficient + " × 10^" + exponent;
  };
  const logAxisSpan = Math.log10(2 ** 64) + 1;

  return (
    <div className="visualizer-card">
      <div className="visualizer-header">
        <div className="visualizer-title">
          <Binary size={16} />
          <span>交互观察：大 O 渐近复杂度增长断崖（数据规模 n = {n}）</span>
          <span className="ladder-scale-badge">对数刻度 log₁₀</span>
        </div>
        <div className="visualizer-controls">
          {[4, 8, 16, 32, 64].map((val) => (
            <button
              key={val}
              type="button"
              className={`vis-btn ${n === val ? "active" : ""}`}
              aria-pressed={n === val}
              onClick={() => setN(val)}
            >
              n={val}
            </button>
          ))}
        </div>
      </div>

      <div className="ladder-bars">
        {tiers.map((tier) => {
          const barWidth = ((Math.log10(tier.calc) + 1) / logAxisSpan) * 100;
          return (
            <div key={tier.name} className="ladder-row">
              <span className="ladder-label">{tier.name}</span>
              <div className="ladder-track">
                <div
                  className="ladder-fill"
                  style={{ width: `${barWidth}%`, backgroundColor: tier.color }}
                />
              </div>
              <span className="ladder-val">{formatCount(tier.calc)} 次</span>
            </div>
          );
        })}
      </div>
      <div className="visualizer-foot">
        右侧用 1、log₂ n、n、n log₂ n、n²、2ⁿ 分别举例。大 O 描述增长的上界，实际操作次数还取决于实现和输入。
        所有 n 共用一条对数轴（左端 0.1，右端 2⁶⁴），相同的长度差对应相同的倍数。将 n 从 16 加倍到 32，比较平方项与指数项各增长多少。
      </div>
    </div>
  );
}

// 2. 算法：数组连续内存寻址演算
function ArrayAddressingDemo() {
  const [index, setIndex] = useState<number>(2);
  const baseAddress = 1000;
  const elementSize = 4; // int 占 4 字节
  const targetAddress = baseAddress + index * elementSize;

  const cells = [
    { i: 0, val: 20 },
    { i: 1, val: 40 },
    { i: 2, val: 60 },
    { i: 3, val: 80 },
    { i: 4, val: 100 },
  ];

  return (
    <div className="visualizer-card">
      <div className="visualizer-header">
        <div className="visualizer-title">
          <Layers size={16} />
          <span>连续内存寻址推导（简化教学模型）：Target = Base + Index × Size</span>
        </div>
      </div>

      <div className="memory-slots" role="group" aria-label="数组内存槽位，点击或用 Tab+Enter 选择下标">
        {cells.map((cell) => {
          const addr = baseAddress + cell.i * elementSize;
          const isTarget = cell.i === index;
          return (
            <button
              key={cell.i}
              type="button"
              className={`memory-slot ${isTarget ? "active-slot" : ""}`}
              aria-pressed={isTarget}
              aria-label={`下标 ${cell.i}，模拟地址 0x${addr.toString(16).toUpperCase()}`}
              onClick={() => setIndex(cell.i)}
            >
              <div className="slot-addr">模拟地址 0x{addr.toString(16).toUpperCase()}</div>
              <div className="slot-val">{cell.val}</div>
              <div className="slot-idx">下标 [{cell.i}]</div>
            </button>
          );
        })}
      </div>

      <div className="addressing-formula">
        <span>寻址演算：</span>
        <code>0x{baseAddress.toString(16).toUpperCase()} + ({index} × {elementSize} 字节)</code>
        <ArrowRight size={14} />
        <strong className="target-addr-badge">
          模拟地址 0x{targetAddress.toString(16).toUpperCase()} （按下标访问 O(1)）
        </strong>
      </div>
      <div className="visualizer-foot">
        Base 是第 0 个元素的模拟地址。这里每个 int 占 4 字节，相邻元素地址相差 4。在固定字长的随机访问模型中，合法下标可用常数次运算换算为偏移量。JVM 实际对象布局和一次访问的耗时由运行时与硬件决定。
      </div>
    </div>
  );
}

// 3. 算法：单向链表节点重排
// 图示三状态与代码语义严格一致：
//   步骤 0：链表主体 1 → 3，Node(2) 待接入（next ➔ null）；
//   步骤 1：node2.next = node1.next 后，主体仍为 1 → 3，Node(2) 已指向 Node(3) 但未接入；
//   步骤 2：node1.next = node2 后，主体变为 1 → 2 → 3。
// 用「链表主体 + 待接入区」两区域表达：未接入前 Node(2) 绝不出现在主体箭头路径上。
function LinkedListPointerDemo() {
  const [step, setStep] = useState<number>(0);

  const stepsInfo = [
    {
      title: "初始状态",
      desc: "链表主体是 Node(1) → Node(3)。Node(2) 是待接入的新节点（next ➔ null），尚未接入链表。",
    },
    {
      title: "第一步：安全挂载新节点",
      desc: "执行 node2.next = node1.next：Node(2) 现在也指向 Node(3)。注意 Node(1) 的 next 仍未改变，链表主体依旧是 1 → 3，Node(2) 还没被接入。若先改 node1.next，又没单独保存原后继，就无法从 node1 沿 next 找到 Node(3)。再把 node2.next 设为此时的 node1.next 还会让 Node(2) 指向自己。",
    },
    {
      title: "第二步：前驱节点指向新节点",
      desc: "执行 node1.next = node2：Node(1) 的 next 改指 Node(2)，链表主体平滑接入为 1 → 2 → 3。本例已持有前驱，修改两个引用是 O(1)；若先从头按位置查找前驱，查找最坏是 O(n)。",
    },
  ];

  return (
    <div className="visualizer-card">
      <div className="visualizer-header">
        <div className="visualizer-title">
          <Binary size={16} />
          <span>动态交互：单向链表 O(1) 插入指针流转（当前步骤 {step + 1}/3）</span>
        </div>
        <div className="visualizer-controls">
          <button
            type="button"
            className="vis-btn"
            disabled={step === 0}
            onClick={() => setStep((s) => s - 1)}
          >
            上一步
          </button>
          <button
            type="button"
            className="vis-btn active"
            disabled={step === 2}
            onClick={() => setStep((s) => s + 1)}
          >
            下一步
          </button>
          <button type="button" className="vis-btn" aria-label="重置链表插入演示" onClick={() => setStep(0)}>
            <RotateCcw size={12} />
          </button>
        </div>
      </div>

      <div className="linkedlist-diagram">
        <div
          className="ll-chain"
          role="img"
          aria-label={
            step < 2
              ? "链表主体：Node(1) 指向 Node(3)"
              : "链表主体：Node(1) 指向 Node(2)，Node(2) 指向 Node(3)"
          }
        >
          <div className="ll-node">
            <div className="ll-val">Node(1)</div>
            <div className="ll-pointer">next ➔ {step < 2 ? "Node(3)" : "Node(2)"}</div>
          </div>
          <div className="ll-arrow">
            <ArrowRight size={20} />
          </div>
          {step < 2 ? (
            <div className="ll-node">
              <div className="ll-val">Node(3)</div>
              <div className="ll-pointer">next ➔ null</div>
            </div>
          ) : (
            <>
              <div className="ll-node insert-node">
                <div className="ll-val">Node(2) [新插]</div>
                <div className="ll-pointer">next ➔ Node(3)</div>
              </div>
              <div className="ll-arrow">
                <ArrowRight size={20} />
              </div>
              <div className="ll-node">
                <div className="ll-val">Node(3)</div>
                <div className="ll-pointer">next ➔ null</div>
              </div>
            </>
          )}
        </div>
        {step < 2 && (
          <div className="ll-staging" aria-label="待接入区：Node(2) 尚未接入链表主体">
            <span className="ll-staging-label">
              {step === 0 ? "待接入" : "已挂载 · 未接入链表"}
            </span>
            <div className={`ll-node ${step === 1 ? "insert-node" : "ll-node-pending"}`}>
              <div className="ll-val">Node(2)</div>
              <div className="ll-pointer">next ➔ {step === 0 ? "null" : "Node(3)"}</div>
            </div>
          </div>
        )}
      </div>

      <div className="step-explain-box">
        <strong>{stepsInfo[step].title}：</strong>
        <span>{stepsInfo[step].desc}</span>
      </div>
    </div>
  );
}

// 4. 算法：环形队列模运算（预留空位法演示）
function CircularQueueDemo() {
  const [items, setItems] = useState<Array<number | null>>([10, 20, 30, null, null, null]);
  const [front, setFront] = useState(0);
  const [rear, setRear] = useState(3);
  const [nextVal, setNextVal] = useState(40);
  const capacity = items.length;

  const enqueue = () => {
    if ((rear + 1) % capacity === front) return; // 满：预留空位法判满
    const newItems = [...items];
    newItems[rear] = nextVal;
    setItems(newItems);
    setRear((r) => (r + 1) % capacity);
    setNextVal((v) => v + 10);
  };

  const dequeue = () => {
    if (front === rear) return; // 空
    const newItems = [...items];
    newItems[front] = null;
    setItems(newItems);
    setFront((f) => (f + 1) % capacity);
  };

  const isFull = (rear + 1) % capacity === front;
  const isEmpty = front === rear;
  const size = (rear - front + capacity) % capacity;
  const fifo = Array.from({ length: size }, (_, offset) => items[(front + offset) % capacity]);

  return (
    <div className="visualizer-card">
      <div className="visualizer-header">
        <div className="visualizer-title">
          <Layers size={16} />
          <span>环形队列（预留空位法演示）：指针模运算 (p + 1) % {capacity}</span>
        </div>
        <div className="visualizer-controls">
          <button
            type="button"
            className="vis-btn"
            disabled={isFull}
            onClick={enqueue}
          >
            <Plus size={12} /> 入队 Enqueue
          </button>
          <button
            type="button"
            className="vis-btn"
            disabled={isEmpty}
            onClick={dequeue}
          >
            <Minus size={12} /> 出队 Dequeue
          </button>
        </div>
      </div>

      <div className="queue-slots-row">
        {items.map((val, idx) => {
          const isFront = idx === front;
          const isRear = idx === rear;
          return (
            <div key={idx} className={`q-slot ${val !== null ? "occupied" : "empty"}`}>
              <div className="q-idx">[{idx}]</div>
              <div className="q-val">{val ?? "-"}</div>
              <div className="q-pointers">
                {isFront && <span className="p-badge p-front">front</span>}
                {isRear && <span className="p-badge p-rear">rear</span>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="visualizer-foot">
        front = {front}，rear = {rear}，当前 {size} 个元素。
        {isEmpty ? "【队列为空】" : isFull ? "【队列已满】" : ""}
        <div>队首 → 队尾：{fifo.length ? fifo.join(" → ") : "空"}</div>
        front 指向下一次出队的位置，rear 指向下一次入队的位置。两者相等表示空；rear 再前进一格就碰到 front 时表示满。
        本演示使用预留空位法，{capacity} 个槽位最多存 {capacity - 1} 个元素。Java 源码另存 size 来区分空和满，能使用全部槽位。
      </div>
    </div>
  );
}

// 5. Git：三大工作区流转模型
function GitThreeTreesDemo() {
  const [state, setState] = useState<"working" | "staged" | "committed">("working");

  return (
    <div className="visualizer-card">
      <div className="visualizer-header">
        <div className="visualizer-title">
          <GitBranch size={16} />
          <span>Git 快照核心心智模型：三大空间数据流转</span>
        </div>
        <div className="visualizer-controls">
          <button
            type="button"
            className={`vis-btn ${state === "working" ? "active" : ""}`}
            aria-pressed={state === "working"}
            onClick={() => setState("working")}
          >
            1. 编辑文件
          </button>
          <button
            type="button"
            className={`vis-btn ${state === "staged" ? "active" : ""}`}
            aria-pressed={state === "staged"}
            onClick={() => setState("staged")}
          >
            2. git add
          </button>
          <button
            type="button"
            className={`vis-btn ${state === "committed" ? "active" : ""}`}
            aria-pressed={state === "committed"}
            onClick={() => setState("committed")}
          >
            3. git commit
          </button>
        </div>
      </div>

      <p>在有首提交的 main 分支，README.md 原为 v1。选择步骤，观察把它改为 v2 后，同一路径在工作目录、索引和当前提交里各保存哪个版本。</p>
      <div className="three-trees-grid">
        <div className={`tree-column ${state === "working" ? "highlight-col" : ""}`}>
          <div className="tree-col-title">工作目录 (Working Dir)</div>
          <div className="tree-col-desc">编辑器读写的文件内容</div>
          <div className="tree-file">README.md · v2{state === "working" ? "（尚未暂存）" : "（与索引一致）"}</div>
        </div>
        <div className="tree-flow-arrow">
          <ArrowRight size={18} />
          <code>git add</code>
        </div>
        <div className={`tree-column ${state === "staged" ? "highlight-col" : ""}`}>
          <div className="tree-col-title">暂存区 (Index / Stage)</div>
          <div className="tree-col-desc">下次普通提交将采用的版本</div>
          <div className="tree-file">
            README.md · {state === "working" ? "v1（与 HEAD 一致）" : state === "staged" ? "v2（待提交）" : "v2（与 HEAD 一致）"}
          </div>
        </div>
        <div className="tree-flow-arrow">
          <ArrowRight size={18} />
          <code>git commit</code>
        </div>
        <div className={`tree-column ${state === "committed" ? "highlight-col" : ""}`}>
          <div className="tree-col-title">版本库 (HEAD History)</div>
          <div className="tree-col-desc">HEAD 经过 main 指向当前提交</div>
          <div className="tree-file">
            {state === "committed" ? "C1 · README.md · v2" : "C0 · README.md · v1"}
          </div>
        </div>
      </div>
      <div className="visualizer-foot" aria-live="polite">
        git status --short：
        {state === "committed"
          ? "无输出。C1 记录索引中的 v2，工作目录和索引均与新提交一致。"
          : <><code style={{ whiteSpace: "pre" }}>{state === "working" ? " M README.md" : "M  README.md"}</code>。第一列比较 HEAD 与索引，第二列比较索引与工作目录。</>}
      </div>
    </div>
  );
}

// 6. Git：分支与合并 DAG 拓扑图
function GitMergeTreeDemo() {
  const [mergeType, setMergeType] = useState<"fast-forward" | "three-way">("fast-forward");

  return (
    <div className="visualizer-card">
      <div className="visualizer-header">
        <div className="visualizer-title">
          <GitBranch size={16} />
          <span>分支合并拓扑对比：快进合并 (FF) vs 三方合并 (3-Way)</span>
        </div>
        <div className="visualizer-controls">
          <button
            type="button"
            className={`vis-btn ${mergeType === "fast-forward" ? "active" : ""}`}
            aria-pressed={mergeType === "fast-forward"}
            onClick={() => setMergeType("fast-forward")}
          >
            Fast-Forward (快进合并)
          </button>
          <button
            type="button"
            className={`vis-btn ${mergeType === "three-way" ? "active" : ""}`}
            aria-pressed={mergeType === "three-way"}
            onClick={() => setMergeType("three-way")}
          >
            Three-Way Merge (三方合并)
          </button>
        </div>
      </div>

      <div className="merge-dag-diagram">
        {mergeType === "fast-forward" ? (
          <div className="dag-flow">
            <span className="dag-node">C0</span>
            <span className="dag-line">───</span>
            <span className="dag-node">C1</span>
            <span className="dag-line">───</span>
            <span className="dag-node highlight-node">C2 (HEAD → main，feature)</span>
          </div>
        ) : (
          <pre role="img" aria-label="C1 是共同祖先，C4 合并 C2 和 C3，main 指向 C4，feature 指向 C3" style={{ overflowX: "auto", textAlign: "left" }}>
            {["C1 ── C2 ── C4 (HEAD → main)", " └─── C3 ───┘", "      ↑", "    feature"].join("\n")}
          </pre>
        )}
      </div>
      <div className="visualizer-foot">
        💡 原理差异：{mergeType === "fast-forward" ? "合并前 main 在 C1，feature 在 C2。C1 是 C2 的祖先，快进只把 main 移到 C2，feature 也仍在 C2。" : "合并前 main 在 C2，feature 在 C3，共同祖先为 C1。在 main 合并后，C4 的第一父节点是 C2、第二父节点是 C3；main 移到 C4，feature 留在 C3。"}
      </div>
    </div>
  );
}
