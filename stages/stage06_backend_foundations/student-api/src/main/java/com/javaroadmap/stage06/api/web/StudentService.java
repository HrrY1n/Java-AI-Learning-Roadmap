package com.javaroadmap.stage06.api.web;

import com.javaroadmap.stage06.api.student.Student;
import com.javaroadmap.stage06.api.student.StudentNotFoundException;
import com.javaroadmap.stage06.api.student.StudentRepository;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Service 层：业务规则与用例编排。
 *
 * 分层的真实含义（课 5 正文的核心论证）：
 * - Controller 只做"HTTP ↔ Java"翻译，不含业务判断；
 * - Service 是唯一允许说"这条请求在业务上成不成立"的地方（缺省值、找不到学生时的行为）；
 * - Repository 只谈存取。三者各自可替换、可单独测试。
 */
@Service
public class StudentService {

    private final StudentRepository repository;

    public StudentService(StudentRepository repository) {
        this.repository = repository;
    }

    public StudentResponse create(StudentCreateDto dto) {
        Student student = repository.create(dto.studentNo(), dto.name(),
                dto.score() == null ? 0 : dto.score(), dto.email());
        return StudentResponse.from(student);
    }

    public StudentResponse get(int id) {
        return StudentResponse.from(requireStudent(id));
    }

    public List<StudentResponse> list() {
        return repository.findAll().stream().map(StudentResponse::from).toList();
    }

    public StudentResponse update(int id, StudentUpdateDto dto) {
        Student student = repository.updateDetails(id, dto.score(), dto.email());
        if (student == null) {
            throw new StudentNotFoundException(id);
        }
        return StudentResponse.from(student);
    }

    public void delete(int id) {
        if (!repository.deleteById(id)) {
            throw new StudentNotFoundException(id);
        }
    }

    private Student requireStudent(int id) {
        Student student = repository.findById(id);
        if (student == null) {
            throw new StudentNotFoundException(id);
        }
        return student;
    }
}
