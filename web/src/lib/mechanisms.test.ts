import { describe, expect, it } from "vitest";
import { binaryTrace, cacheTrace, schedulingTrace, searchValues, tcpTrace } from "./mechanisms";

describe("二分查找", () => {
  it("区分任意命中、首个与末个重复项", () => {
    for (const [rule, index] of [["any", 3], ["first", 2], ["last", 4]] as const) {
      const trace = binaryTrace(searchValues, 4, rule);
      expect(trace.at(-1)).toMatchObject({ found: index, done: true });
      for (const [i, frame] of trace.slice(1).entries()) {
        expect(frame.mid).toBeGreaterThanOrEqual(trace[i].lo);
        expect(frame.mid).toBeLessThanOrEqual(trace[i].hi);
      }
    }
  });
  it("缺失与空输入均终止并返回 -1", () => {
    for (const values of [searchValues, []]) {
      expect(binaryTrace(values, 3, "first").at(-1)).toMatchObject({ found: -1, done: true });
    }
  });
});

describe("直接映射缓存", () => {
  it("两行缓存的逐行命中 8 次，逐列全失；八行足以保留全部块", () => {
    expect(cacheTrace("row", 2).at(-1)).toMatchObject({ hits: 8, misses: 8 });
    expect(cacheTrace("column", 2).at(-1)).toMatchObject({ hits: 0, misses: 16 });
    expect(cacheTrace("column", 8).at(-1)).toMatchObject({ hits: 8, misses: 8 });
  });
  it("冲突仅替换同一行，展示地址与块的映射", () => {
    const trace = cacheTrace("column", 2);
    expect(trace[1].cells).toEqual([0, null]);
    expect(trace[2]).toMatchObject({ index: 4, slot: 0, cells: [2, null] });
    expect(trace[2].note).toContain("字节地址 16");
  });
});

describe("同时到达的三作业", () => {
  it("各自的首派发与完成时刻匹配 Java 课程模型", () => {
    expect(schedulingTrace("fifo", 4).at(-1)).toMatchObject({ first: [0,8,12], finished: [8,12,13] });
    expect(schedulingTrace("sjf", 4).at(-1)).toMatchObject({ first: [5,1,0], finished: [13,5,1] });
    expect(schedulingTrace("rr", 4).at(-1)).toMatchObject({ first: [0,4,8], finished: [13,8,9] });
  });
  it("缩短时间片改变响应时间，单 CPU 的总运行量不变", () => {
    const trace = schedulingTrace("rr", 1);
    expect(trace[1]).toMatchObject({ queue: [1,2,0], time: 1, first: [0,null,null] });
    expect(trace.at(-1)).toMatchObject({ time: 13, first: [0,1,2], remaining: [0,0,0] });
  });
});

describe("TCP 累计确认", () => {
  it("ACK 丢失后的重传不会重复交付或二次消耗窗口", () => {
    const trace = tcpTrace("loss");
    expect(trace[1]).toMatchObject({ pendingAck: 33, senderAck: null, expected: 33 });
    expect(trace[2]).toMatchObject({ pendingAck: null, senderAck: null });
    expect(trace[4]).toMatchObject({ accepted: [1], windowBytes: 96, pendingAck: 33 });
    expect(trace[5].senderAck).toBe(33);
    expect(trace.at(-1)).toMatchObject({ senderAck: 65, accepted: [1,33] });
  });
  it("不缓存乱序，填补缺口后必须再次送达第 65 字节开头的段", () => {
    const trace = tcpTrace("reorder");
    expect(trace[3]).toMatchObject({ pendingAck: 33, accepted: [1] });
    expect(trace[6]).toMatchObject({ senderAck: 65, accepted: [1,33] });
    expect(trace.at(-1)).toMatchObject({ senderAck: 97, accepted: [1,33,65] });
  });
  it("窗口耗尽时不得确认未接收的字节", () => {
    expect(tcpTrace("normal").at(-1)).toMatchObject({ expected: 65, senderAck: 65 });
    expect(tcpTrace("full").at(-1)).toMatchObject({ expected: 129, windowBytes: 0, accepted: [1,33,65,97], senderAck: 129 });
  });
});
