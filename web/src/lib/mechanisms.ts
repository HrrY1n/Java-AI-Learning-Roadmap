export type BinaryRule = "any" | "first" | "last";
export const searchValues = [1, 2, 4, 4, 4, 5, 6, 6];

export function binaryTrace(values: readonly number[], target: number, rule: BinaryRule) {
  let lo = 0, hi = values.length - 1, found = -1;
  const frames = [{ lo, hi, found, mid: -1, done: hi < lo, note: hi < lo ? "输入为空。" : `待查闭区间 [0, ${hi}]，下标从 0 开始。` }];
  while (lo <= hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    const value = values[mid];
    let note = `比较下标 ${mid} 的 ${value} 与目标 ${target}。`;
    if (value < target) {
      lo = mid + 1;
      note += ` 值偏小，左端移至 ${lo}。`;
    } else if (value > target) {
      hi = mid - 1;
      note += ` 值偏大，右端移至 ${hi}。`;
    } else {
      found = mid;
      if (rule === "first") { hi = mid - 1; note += " 记下这次命中，继续向左找。"; }
      else if (rule === "last") { lo = mid + 1; note += " 记下这次命中，继续向右找。"; }
      else note += " 命中即结束。";
    }
    const done = lo > hi || (rule === "any" && found >= 0);
    frames.push({ lo, hi, found, mid, done, note });
    if (done) break;
  }
  return frames;
}

export type AccessOrder = "row" | "column";

// 4×4 个连续 int，每块两个元素；每个块只有一个可放入的缓存行。
export function cacheTrace(order: AccessOrder, lines: 2 | 8) {
  const cache: (number | null)[] = Array(lines).fill(null);
  let hits = 0;
  const frames = [{ cells: [...cache], index: -1, slot: -1, hits, misses: 0, note: "冷启动，所有缓存行为空。" }];
  for (let step = 0; step < 16; step++) {
    const index = order === "row" ? step : (step % 4) * 4 + Math.floor(step / 4);
    const block = Math.floor(index / 2);
    const slot = block % lines;
    const old = cache[slot];
    let note = `访问元素 ${index}（字节地址 ${4 * index}），块 ${block} 映射到行 ${slot}。`;
    if (old === block) { hits++; note += " 命中。"; }
    else {
      cache[slot] = block;
      note += old === null ? " 未命中，装入空行。" : ` 未命中，替换块 ${old}。`;
    }
    frames.push({ cells: [...cache], index, slot, hits, misses: step + 1 - hits, note });
  }
  return frames;
}

export type Policy = "fifo" | "sjf" | "rr";
export const jobNames = ["A", "B", "C"];
export const bursts = [8, 4, 1];

export function schedulingTrace(policy: Policy, quantum: 1 | 4) {
  const queue = [0, 1, 2];
  if (policy === "sjf") queue.sort((a, b) => bursts[a] - bursts[b]);
  const remaining = [...bursts];
  const first: (number | null)[] = [null, null, null];
  const finished: (number | null)[] = [null, null, null];
  let time = 0;
  const timeline: number[] = [];
  const snapshot = (note: string) => ({ time, timeline: [...timeline], remaining: [...remaining], first: [...first], finished: [...finished], queue: [...queue], note });
  const frames = [snapshot("三个作业同时在时刻 0 就绪。")];
  while (queue.length > 0) {
    const job = queue.shift()!;
    const start = time;
    if (first[job] === null) first[job] = start;
    const run = policy === "rr" ? Math.min(quantum, remaining[job]) : remaining[job];
    for (let tick = 0; tick < run; tick++) timeline.push(job);
    remaining[job] -= run;
    time += run;
    if (remaining[job] === 0) finished[job] = time;
    else queue.push(job);
    const result = remaining[job] === 0 ? "作业完成。" : `还需 ${remaining[job]} 个时间单位，回到队尾。`;
    frames.push(snapshot(`从时刻 ${start} 到 ${time}，CPU 运行 ${jobNames[job]}。${result}`));
  }
  return frames;
}

export type TcpCase = "normal" | "loss" | "reorder" | "full";
type TcpStep = number | "ack" | "lost" | "timeout";
const tcpSteps: Record<TcpCase, TcpStep[]> = {
  normal: [1, "ack", 33, "ack"],
  loss: [1, "lost", "timeout", 1, "ack", 33, "ack"],
  reorder: [1, "ack", 65, "ack", 33, "ack", 65, "ack"],
  full: [1, "ack", 33, "ack", 65, "ack", 97, "ack", 129, "ack"],
};

export function tcpTrace(scenario: TcpCase) {
  let expected = 1, windowBytes = 128;
  let senderAck: number | null = null;
  let pendingAck: number | null = null;
  let segment: number | null = null;
  const accepted: number[] = [];
  const snapshot = (note: string) => ({ expected, windowBytes, senderAck, pendingAck, segment, accepted: [...accepted], note });
  const frames = [snapshot("首个数据字节的相对序号为 1，初始接收窗口为 128 字节。")];
  for (const event of tcpSteps[scenario]) {
    let note: string;
    if (typeof event === "number") {
      segment = event;
      const prefix = `段 ${event}–${event + 31} 到达。`;
      if (event < expected) note = prefix + "重复段丢弃，应用不会再次收到这些字节。";
      else if (event > expected) note = prefix + `前面有缺口，接收端丢弃乱序段，仍等待 ${expected}。`;
      else if (windowBytes < 32) note = prefix + "窗口不足以容纳这段，接收端未接收新字节。";
      else {
        accepted.push(event);
        expected += 32;
        windowBytes -= 32;
        note = prefix + "接收端按序交付 32 字节。";
      }
      pendingAck = expected;
      note += ` 发出累计 ACK ${pendingAck}。`;
    } else if (event === "ack") {
      senderAck = pendingAck;
      pendingAck = null;
      note = `发送端收到 ACK ${senderAck}，得知接收端期待的下一个字节。`;
    } else if (event === "lost") {
      note = `回程 ACK ${pendingAck} 丢失。接收端已交付数据，发送端尚未获知。`;
      pendingAck = null;
    } else {
      note = "发送端等待确认超时，决定重传同一段。";
    }
    frames.push(snapshot(note));
  }
  return frames;
}
