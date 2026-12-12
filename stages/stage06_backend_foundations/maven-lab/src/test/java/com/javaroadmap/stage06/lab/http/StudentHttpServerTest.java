package com.javaroadmap.stage06.lab.http;

import com.javaroadmap.stage06.lab.student.InMemoryStudentRepository;
import com.javaroadmap.stage06.lab.student.Student;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class StudentHttpServerTest {
    private final HttpClient client = HttpClient.newHttpClient();
    private StudentHttpServer server;
    private int port;

    private void start(InMemoryStudentRepository repository) throws IOException {
        server = new StudentHttpServer(repository);
        port = server.start(0);
    }

    @AfterEach
    void stop() {
        if (server != null) server.stop();
        client.close();
    }

    private HttpResponse<String> send(String method, String path) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .method(method, HttpRequest.BodyPublishers.noBody())
                .timeout(Duration.ofSeconds(5)).build();
        return client.send(request, HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void distinguishesInvalidIdsMissingRoutesAndUnsupportedMethods() throws Exception {
        start(new InMemoryStudentRepository());
        server.seed();
        assertEquals(200, send("GET", "/api/students/%31/?view=detail").statusCode());
        for (String id : List.of("abc", "0", "-1", "2147483648", "1%2F")) {
            var response = send("GET", "/api/students/" + id);
            assertEquals(400, response.statusCode(), id);
            assertTrue(response.headers().firstValue("Allow").isEmpty());
        }
        for (String path : List.of("/api/students/999", "/api/students/1/more", "/api/studentsX")) {
            assertEquals(404, send("GET", path).statusCode(), path);
        }
        assertEquals(404, send("POST", "/api/students/1/more").statusCode());
        assertTrue(server.request(client, port, "/api/students", "POST")
                .startsWith("POST /api/students → 405 "));
        var unsupported = send("HEAD", "/api/students");
        assertEquals(405, unsupported.statusCode());
        assertEquals("GET", unsupported.headers().firstValue("Allow").orElseThrow());
        assertEquals("", unsupported.body());
    }

    @Test
    void serializesControlCharactersInAStudentName() throws Exception {
        var repository = new InMemoryStudentRepository();
        repository.save(new Student(1, "S001", "前\"\\\n\r\t\b\f\0\u001f后", 88, "-"));
        start(repository);
        var response = send("GET", "/api/students/1");
        assertEquals(200, response.statusCode());
        assertEquals("{\"id\":1,\"studentNo\":\"S001\",\"name\":\"前\\\"\\\\\\n\\r\\t\\b\\f\\u0000\\u001f后\","
                + "\"score\":88,\"email\":\"-\"}", response.body());
    }

    @Test
    void returnsGenericErrorForUnexpectedRepositoryFailure() throws Exception {
        start(new InMemoryStudentRepository() {
            @Override public List<Student> findAll() {
                throw new IllegalStateException("测试异常，用于核对 500 响应");
            }
        });
        var response = send("GET", "/api/students");
        assertEquals(500, response.statusCode());
        assertEquals("{\"error\":\"服务器内部错误\"}", response.body());
    }
}
