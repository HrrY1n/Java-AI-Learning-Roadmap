package com.javaroadmap.stage06.api.student;

import java.util.List;

/**
 * 保留 Stage 05 的六个存储操作；HTTP 版本另提供原子创建与局部更新。
 *
 * Repository 层只谈 Student（业务对象），不认识 DTO 与 HTTP：
 * 这是"Controller → Service → Repository"分层能各自替换的前提（课 5 正文）。
 */
public interface StudentRepository {
    Student create(String studentNo, String name, int score, String email);

    /** null 字段表示保留原值，找不到学生时返回 null。 */
    Student updateDetails(int id, Integer score, String email);

    void save(Student student);

    Student findById(int id);

    List<Student> findAll();

    boolean updateScore(int id, int newScore);

    boolean deleteById(int id);

    void saveBatchAtomically(List<Student> batch);
}
