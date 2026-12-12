-- 第 4 课：索引、B+树与 EXPLAIN 真实对比
-- 本脚本只重建独立的空表 lab_index_bench。第 4 课 Java 示例会自行建表、插入 500 行、比较 5 个执行计划，最后删表。

DROP TABLE IF EXISTS lab_index_bench;
CREATE TABLE lab_index_bench (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    dept_code  VARCHAR(16) NOT NULL,
    score      INT         NOT NULL,
    username   VARCHAR(32) NOT NULL,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
