package com.javaroadmap.algo.hashtable;

import java.util.ArrayList;
import java.util.List;

/**
 * 哈希表：哈希函数定位 + 拉链法解决冲突
 * 对应《Hello 算法》第 6 章
 */
public class App {

    static class Pair {
        final String key;
        int value;
        Pair(String key, int value) {
            this.key = key;
            this.value = value;
        }
    }

    // 简化哈希表：固定桶数组 + 拉链法
    static class SimpleHashMap {
        private final List<List<Pair>> buckets;

        SimpleHashMap(int capacity) {
            if (capacity <= 0) throw new IllegalArgumentException("桶数必须为正");
            buckets = new ArrayList<>(capacity);
            for (int i = 0; i < capacity; i++) {
                buckets.add(new ArrayList<>());
            }
        }

        int indexFor(String key) {
            return Math.floorMod(key.hashCode(), buckets.size());
        }

        void put(String key, int value) {
            List<Pair> chain = buckets.get(indexFor(key));
            for (Pair p : chain) {
                if (p.key.equals(key)) {
                    p.value = value; // 已存在则覆盖更新
                    return;
                }
            }
            chain.add(new Pair(key, value)); // 冲突时追加到同一条链
        }

        Integer get(String key) {
            for (Pair p : buckets.get(indexFor(key))) {
                if (p.key.equals(key)) return p.value;
            }
            return null;
        }

        int maxChainLength() {
            int max = 0;
            for (List<Pair> chain : buckets) {
                max = Math.max(max, chain.size());
            }
            return max;
        }
    }

    public static void main(String[] args) {
        SimpleHashMap map = new SimpleHashMap(8);
        map.put("apple", 5);
        map.put("banana", 3);
        map.put("cherry", 9);
        System.out.println("get(apple)：" + map.get("apple"));
        System.out.println("get(banana)：" + map.get("banana"));
        map.put("apple", 6); // 覆盖更新
        System.out.println("覆盖后 get(apple)：" + map.get("apple"));
        System.out.println("get(missing)：" + map.get("missing"));

        // 真实冲突演示："Aa" 与 "BB" 的 hashCode 都是 2112，必然落进同一个桶
        map.put("Aa", 1);
        map.put("BB", 2);
        System.out.println("Aa 与 BB 的 hashCode 相同："
                + ("Aa".hashCode() == "BB".hashCode()));
        System.out.println("冲突后 get(Aa)：" + map.get("Aa"));
        System.out.println("冲突后 get(BB)：" + map.get("BB"));
        System.out.println("最大冲突链长度：" + map.maxChainLength());
        System.out.println("核心机制：哈希函数把键映射到桶下标，冲突用拉链法挂在同一桶内。");
    }
}
