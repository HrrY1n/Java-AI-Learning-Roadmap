package com.javaroadmap.stage05.day04indexesexplain;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

/**
 * 知识点：B+ 树索引与 EXPLAIN 执行计划对比（全表扫描 ALL vs 索引定位 ref/range + 最左前缀与失效场景）。
 *
 * Observe：观察同一条 SQL 在建索引前后 EXPLAIN 的 type、key、rows、Extra 列的真实变化，
 * 以及跳过最左列、只选取索引覆盖的列、对 dept_code 使用 LOWER 时，优化器分别选择了什么计划。
 */
public class App {
    public static void main(String[] args) throws SQLException {
        try (Connection conn = DbEnv.openConnection();
             Statement stmt = conn.createStatement()) {

            stmt.executeUpdate("DROP TABLE IF EXISTS lab_index_bench");
            stmt.executeUpdate("""
                    CREATE TABLE lab_index_bench (
                        id BIGINT NOT NULL AUTO_INCREMENT,
                        dept_code VARCHAR(16) NOT NULL,
                        score INT NOT NULL,
                        username VARCHAR(32) NOT NULL,
                        PRIMARY KEY (id)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                    """);

            // 批量插入 500 行测试样本（使用事务和参数绑定）
            conn.setAutoCommit(false);
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO lab_index_bench (dept_code, score, username) VALUES (?, ?, ?)")) {
                for (int i = 1; i <= 500; i++) {
                    ps.setString(1, "D" + (i % 10));
                    ps.setInt(2, i % 101);
                    ps.setString(3, "user_" + i);
                    ps.addBatch();
                }
                ps.executeBatch();
                conn.commit();
            }
            conn.setAutoCommit(true);
            // 注意：MySQL 中 ANALYZE TABLE 会返回结果集（Table/Op/Msg_text），不能用 executeUpdate()
            stmt.execute("ANALYZE TABLE lab_index_bench");

            String targetSql = "SELECT id, username FROM lab_index_bench WHERE dept_code = 'D3' AND score >= 80";
            printExplain(stmt, "1) 无二级索引前（全表扫描 ALL）", targetSql);

            // 创建联合索引 (dept_code, score)
            stmt.executeUpdate("CREATE INDEX idx_dept_score ON lab_index_bench (dept_code, score)");
            stmt.execute("ANALYZE TABLE lab_index_bench");

            printExplain(stmt, "2) 建联合索引 (dept_code, score) 后，同一条查询", targetSql);
            printExplain(stmt, "3) 跳过最左列，只查 WHERE score >= 80",
                    "SELECT id, username FROM lab_index_bench WHERE score >= 80");
            printExplain(stmt, "4) 查询的列都由索引覆盖，观察 Extra 是否包含 Using index",
                    "SELECT id, dept_code, score FROM lab_index_bench WHERE dept_code = 'D3' AND score >= 80");
            printExplain(stmt, "5) 索引列套用函数 LOWER(dept_code) = 'd3'，观察实际访问方式",
                    "SELECT id, username FROM lab_index_bench WHERE LOWER(dept_code) = 'd3'");

            stmt.executeUpdate("DROP TABLE IF EXISTS lab_index_bench");
        }
    }

    private static void printExplain(Statement stmt, String label, String sql) throws SQLException {
        System.out.println("\n=== " + label + " ===");
        try (ResultSet rs = stmt.executeQuery("EXPLAIN FORMAT=TRADITIONAL " + sql)) {
            while (rs.next()) {
                System.out.println("  type=" + rs.getString("type")
                        + " | possible_keys=" + rs.getString("possible_keys")
                        + " | key=" + rs.getString("key")
                        + " | rows=" + rs.getLong("rows")
                        + " | Extra=" + rs.getString("Extra"));
            }
        }
    }
}
