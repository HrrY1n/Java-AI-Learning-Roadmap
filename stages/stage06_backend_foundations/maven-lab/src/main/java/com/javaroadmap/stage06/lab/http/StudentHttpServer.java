package com.javaroadmap.stage06.lab.http;

import com.javaroadmap.stage06.lab.student.InMemoryStudentRepository;
import com.javaroadmap.stage06.lab.student.Student;
import com.javaroadmap.stage06.lab.student.StudentRepository;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.logging.Level;
import java.util.logging.Logger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * 课 3：用 JDK 自带的 HttpServer 手写一个最小的学生 HTTP 服务。
 *
 * 目的不是让你以后手写生产服务器（那是 Spring Boot 的职责），而是把"框架到底替你做了什么"
 * 拆开看清楚：一个 HTTP 交互 = 请求行（方法 + 路径）+ 请求头 + 请求体；响应 = 状态码 + 头 + 体。
 * 手写一遍后，课 4 的 Spring MVC 注解才知道各自对应这里的哪几行代码。
 *
 * 运行方式：
 *   java ... com.javaroadmap.stage06.lab.http.StudentHttpServer        → 启动在 8080，等待请求
 *   java ... com.javaroadmap.stage06.lab.http.StudentHttpServer --selftest
 *       → 起临时端口、用 JDK HttpClient 打自己的接口、打印结果后退出（可进入自动回归）
 */
public class StudentHttpServer {

    private static final String COLLECTION = "/api/students";
    private static final Pattern ITEM = Pattern.compile(COLLECTION + "/([^/]+)");
    private static final Logger LOG = Logger.getLogger(StudentHttpServer.class.getName());

    private final StudentRepository repository;
    private HttpServer server;

    public StudentHttpServer(StudentRepository repository) {
        this.repository = repository;
    }

    public static void main(String[] args) throws IOException, InterruptedException {
        StudentHttpServer app = new StudentHttpServer(new InMemoryStudentRepository());
        app.seed();
        if (args.length > 0 && "--selftest".equals(args[0])) {
            System.out.print(app.runSelfTest());
            return;
        }
        app.start(8080);
        System.out.println("学生 HTTP 服务已启动：http://127.0.0.1:8080/api/students（Ctrl+C 停止）");
    }

    /** 预置两名学生，让 GET 立即有内容可看。 */
    void seed() {
        repository.save(new Student(1, "S001", "小明", 88, "ming@school.cn"));
        repository.save(new Student(2, "S002", "小红", 95, "-"));
    }

    public int start(int port) throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        // 请求分发：一个 context 绑定一条资源路径——Spring 的 @GetMapping 本质上就是这张表的语法糖
        server.createContext(COLLECTION, this::handleStudents);
        server.start();
        return server.getAddress().getPort();
    }

    public void stop() {
        if (server != null) {
            server.stop(0);
        }
    }

    private void handleStudents(HttpExchange exchange) throws IOException {
        try {
            dispatch(exchange);
        } catch (RuntimeException failure) {
            LOG.log(Level.SEVERE, "处理学生请求失败", failure);
            respond(exchange, 500, "{\"error\":\"服务器内部错误\"}");
        } finally {
            exchange.close();
        }
    }

    private void dispatch(HttpExchange exchange) throws IOException {
        // JDK context 匹配前缀；仍需核对完整路径。查询串不属于路径。
        String path = exchange.getRequestURI().getRawPath().replaceAll("/+$", "");
        boolean collection = COLLECTION.equals(path);
        Matcher item = ITEM.matcher(path);
        if (!collection && !item.matches()) {
            respond(exchange, 404, "{\"error\":\"路径不存在\"}");
            return;
        }

        int id = collection ? 0 : parseId(item.group(1));
        if (!collection && id == 0) {
            respond(exchange, 400, "{\"error\":\"学生 id 必须是 int 范围内的正整数\"}");
            return;
        }

        String method = exchange.getRequestMethod();
        if (!"GET".equals(method)) {
            exchange.getResponseHeaders().set("Allow", "GET");
            respond(exchange, 405, "{\"error\":\"不支持的方法\",\"method\":\"" + escape(method) + "\"}");
            return;
        }
        if (collection) {
            respond(exchange, 200, toJson(repository.findAll()));
            return;
        }
        Student student = repository.findById(id);
        if (student == null) {
            respond(exchange, 404, "{\"error\":\"学生不存在\",\"id\":" + id + "}");
        } else {
            respond(exchange, 200, toJson(student));
        }
    }

    /** 学生资源路径使用十进制正整数 id，0 表示格式错误或超出 int 范围。 */
    private static int parseId(String segment) {
        // 先按原始路径分段，再解码参数，避免把参数中的 %2F 当成路由分隔符。
        String decoded = URLDecoder.decode(segment, StandardCharsets.UTF_8);
        if (!decoded.matches("[0-9]+")) return 0;
        try {
            return Integer.parseInt(decoded);
        } catch (NumberFormatException tooLarge) {
            return 0;
        }
    }

    /** 把学生列表拼成 JSON 数组（手写转义，体会 Jackson 替你挡掉的部分）。 */
    static String toJson(List<Student> students) {
        return students.stream().map(StudentHttpServer::toJson).collect(Collectors.joining(",", "[", "]"));
    }

    static String toJson(Student s) {
        return "{\"id\":" + s.getId()
                + ",\"studentNo\":\"" + escape(s.getStudentNo()) + "\""
                + ",\"name\":\"" + escape(s.getName()) + "\""
                + ",\"score\":" + s.getScore()
                + ",\"email\":\"" + escape(s.getEmail()) + "\"}";
    }

    static String escape(String text) {
        StringBuilder result = new StringBuilder();
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            switch (ch) {
                case '"' -> result.append("\\\"");
                case '\\' -> result.append("\\\\");
                case '\b' -> result.append("\\b");
                case '\f' -> result.append("\\f");
                case '\n' -> result.append("\\n");
                case '\r' -> result.append("\\r");
                case '\t' -> result.append("\\t");
                default -> {
                    if (ch < 0x20) result.append(String.format("\\u%04x", (int) ch));
                    else result.append(ch);
                }
            }
        }
        return result.toString();
    }

    private void respond(HttpExchange exchange, int status, String json) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        if ("HEAD".equals(exchange.getRequestMethod())) {
            exchange.sendResponseHeaders(status, -1);
            return;
        }
        byte[] body = json.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, body.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(body);
        }
    }

    /**
     * 自验证：随机端口起服务 → JDK HttpClient 请求自己的三个端点 → 拼成可断言的文本后停止。
     * 该方法让 HTTP 课程同样可以进入自动回归（verify_stage06.sh）。
     */
    String runSelfTest() throws IOException, InterruptedException {
        int port = start(0); // 端口 0 = 由操作系统分配空闲端口
        StringBuilder report = new StringBuilder();
        try (HttpClient client = HttpClient.newHttpClient()) {
            report.append(request(client, port, "/api/students", "GET"));
            report.append(request(client, port, "/api/students/1", "GET"));
            report.append(request(client, port, "/api/students/999", "GET"));
        } finally {
            stop();
        }
        return report.toString();
    }

    String request(HttpClient client, int port, String path, String method)
            throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .method(method, HttpRequest.BodyPublishers.noBody()).build();
        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        String result = method + " " + path + " → " + response.statusCode();
        return result + (response.body().isEmpty() ? "" : " " + response.body()) + "\n";
    }
}
