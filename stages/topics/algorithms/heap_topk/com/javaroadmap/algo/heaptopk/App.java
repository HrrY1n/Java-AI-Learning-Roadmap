package com.javaroadmap.algo.heaptopk;

import java.util.Arrays;

/**
 * 自底向上建堆与 Top-K 问题。
 * 对应《Hello 算法》8.2、8.3 节。
 *
 * 场景：从一批成绩里挑前 3 名——数据可以一次性给出，也可以一条条到来；
 * 用大小为 K 的小顶堆维护"当前最大的 K 个"，内存只需 O(K)。
 */
public class App {

    // 小顶堆下沉：与较小的孩子交换，返回交换次数（演示用）
    static int siftDown(int[] heap, int n, int i) {
        int swaps = 0;
        while (i < n / 2) { // 叶节点没有孩子，无需再计算 2*i+1
            int l = 2 * i + 1, r = 2 * i + 2, smallest = i;
            if (l < n && heap[l] < heap[smallest]) smallest = l;
            if (r < n && heap[r] < heap[smallest]) smallest = r;
            if (smallest == i) break;
            int tmp = heap[i];
            heap[i] = heap[smallest];
            heap[smallest] = tmp;
            swaps++;
            i = smallest;
        }
        return swaps;
    }

    // 自底向上建堆：从最后一个非叶节点倒序逐个下沉，总计 O(n)
    static int buildHeap(int[] heap) {
        int swaps = 0;
        for (int i = heap.length / 2 - 1; i >= 0; i--) {
            swaps += siftDown(heap, heap.length, i);
        }
        return swaps;
    }

    // 返回升序排列的前 k 大；保留重复值，结果最多包含输入的全部元素。
    static int[] topK(int[] stream, int k) {
        if (k < 0) throw new IllegalArgumentException("k 不能为负");
        int length = Math.min(k, stream.length);
        if (length == 0) return new int[0];
        int[] top = Arrays.copyOf(stream, length);
        buildHeap(top);
        for (int i = length; i < stream.length; i++) {
            if (stream[i] > top[0]) {
                top[0] = stream[i];
                siftDown(top, length, 0);
            }
        }
        Arrays.sort(top);
        return top;
    }

    public static void main(String[] args) {
        int[] data = {9, 4, 7, 1, 8, 3, 5};
        int swaps = buildHeap(data);
        System.out.println("建堆后（小顶堆）：" + Arrays.toString(data));
        System.out.println("建堆总交换次数：" + swaps + "（自底向上约 O(n)，逐个 push 则要 O(n log n)）");

        // Top-K：流式到来，堆里只保留"当前最大的 K 个"
        int[] stream = {5, 12, 3, 20, 8, 15, 1, 9};
        int k = 3;
        int[] top = topK(stream, k);
        System.out.println("流中最大的 " + k + " 个：" + Arrays.toString(top));
    }
}
