package com.javaroadmap.stage06.mybatis;

import org.apache.ibatis.exceptions.PersistenceException;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.junit.jupiter.api.Test;

import java.sql.SQLException;
import java.util.List;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;

/** 仅在显式选择本类时连接 MySQL。临时表只在本次测试的连接内可见。 */
class StudentMapperMySqlIT {
    @Test
    void studentsCanBeStoredQueriedAndRolledBack() throws Exception {
        Properties jdbc = new Properties();
        jdbc.setProperty("jdbc.url", requiredEnvironment("JRL_MYSQL_URL"));
        jdbc.setProperty("jdbc.user", requiredEnvironment("JRL_MYSQL_USER"));
        jdbc.setProperty("jdbc.password", requiredEnvironment("JRL_MYSQL_PASSWORD"));
        try (var config = getClass().getResourceAsStream("/mybatis-config.xml")) {
            var factory = new SqlSessionFactoryBuilder().build(config, jdbc);
            try (var session = factory.openSession(false)) {
                // 临时表会遮蔽同名常驻表。建表失败立即终止，避免向已有课程数据写入。
                try (var stmt = session.getConnection().createStatement()) {
                    stmt.execute("""
                            CREATE TEMPORARY TABLE lab_students (
                                id INT PRIMARY KEY AUTO_INCREMENT,
                                student_no VARCHAR(32) NOT NULL UNIQUE,
                                name VARCHAR(64) NOT NULL,
                                score INT NOT NULL CHECK (score BETWEEN 0 AND 100),
                                email VARCHAR(128)
                            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                            """);
                }
                var mapper = session.getMapper(StudentMapper.class);
                var student = new Student(null, "S001", "小明", 86, null);
                assertEquals(1, mapper.insert(student));
                assertNotNull(student.getId());
                assertEquals("小明", mapper.findById(student.getId()).getName());
                assertEquals(1, mapper.updateScore(student.getId(), 90));
                assertEquals(90, mapper.findByStudentNo("S001").getScore());

                var peer = new Student(null, "S002", "小红", 92, null);
                var other = new Student(null, "S003", "小林", 94, null);
                assertEquals(2, mapper.insertBatch(List.of(peer, other)));
                assertNotNull(peer.getId());
                assertNotNull(other.getId());
                assertEquals(3, mapper.findAll().size());
                session.commit();

                // 第一条写入先成功；重复学号使下一条失败。回滚应撤销此次事务内的第一条。
                mapper.insert(new Student(null, "S004", "小李", 70, null));
                var failure = assertThrows(PersistenceException.class,
                        () -> mapper.insert(new Student(null, "S001", "重复", 70, null)));
                assertInstanceOf(SQLException.class, failure.getCause());
                assertEquals(1062, ((SQLException) failure.getCause()).getErrorCode());
                session.rollback();
                assertNull(mapper.findByStudentNo("S004"));
                assertEquals(3, mapper.findAll().size());

                assertEquals(1, mapper.deleteById(student.getId()));
                assertNull(mapper.findById(student.getId()));
                session.commit();
            }
        }
    }

    private static String requiredEnvironment(String key) {
        String value = System.getenv(key);
        if (value == null || (!key.equals("JRL_MYSQL_PASSWORD") && value.isBlank())) {
            throw new IllegalStateException("真库测试需要设置环境变量 " + key);
        }
        return value;
    }
}
