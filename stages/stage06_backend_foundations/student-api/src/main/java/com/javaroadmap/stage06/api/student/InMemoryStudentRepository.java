package com.javaroadmap.stage06.api.student;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 内存实现——Spring 用 @Component 把它注册为 Bean（单一实现，课 4 正文讲构造器注入如何选中它）。
 * 零数据库依赖：应用默认以本实现启动，MySQL/MyBatis 版后续以同一接口接入。
 */
@org.springframework.stereotype.Component
public class InMemoryStudentRepository implements StudentRepository {
    private final Map<Integer, Student> store = new LinkedHashMap<>();

    private int lastId;

    // 分配 id、校验唯一学号和写入都在同一把锁内完成。删除学生不会退回序列。
    @Override
    public synchronized Student create(String studentNo, String name, int score, String email) {
        Student student = new Student(Math.incrementExact(lastId), studentNo, name, score, email);
        save(student);
        return student;
    }

    @Override
    public synchronized Student updateDetails(int id, Integer score, String email) {
        Student current = store.get(id);
        if (current == null) return null;
        if (score != null) current.setScore(score);
        if (email != null) current.setEmail(email);
        return new Student(current);
    }

    @Override
    public synchronized void save(Student student) {
        for (Student existing : store.values()) {
            if (existing.getId() != student.getId()
                    && existing.getStudentNo().equals(student.getStudentNo())) {
                throw new DuplicateStudentNoException(student.getStudentNo());
            }
        }
        store.put(student.getId(), new Student(student));
        lastId = Math.max(lastId, student.getId());
    }

    @Override
    public synchronized Student findById(int id) {
        Student student = store.get(id);
        return student == null ? null : new Student(student);
    }

    @Override
    public synchronized List<Student> findAll() {
        List<Student> students = new ArrayList<>();
        for (Student student : store.values()) {
            students.add(new Student(student));
        }
        return students;
    }

    @Override
    public synchronized boolean updateScore(int id, int newScore) {
        Student target = store.get(id);
        if (target == null) return false;
        target.setScore(newScore);
        return true;
    }

    @Override
    public synchronized boolean deleteById(int id) {
        return store.remove(id) != null;
    }

    /** 清空仓库。仅供 @SpringBootTest 测试在每条用例前重置共享单例状态；生产代码不得调用。 */
    public synchronized void clear() {
        store.clear();
        lastId = 0;
    }

    @Override
    public synchronized void saveBatchAtomically(List<Student> batch) {
        int previousId = lastId;
        Map<Integer, Student> snapshot = new LinkedHashMap<>(store);
        try {
            for (Student s : batch) {
                save(s);
            }
        } catch (RuntimeException e) {
            store.clear();
            store.putAll(snapshot);
            lastId = previousId;
            throw e;
        }
    }
}
