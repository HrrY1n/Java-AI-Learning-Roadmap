package com.javaroadmap.network.net_http_status;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.ConnectException;
import java.net.InetSocketAddress;
import java.net.ProxySelector;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/** 只在回环地址验证 HTTP 响应与连接异常。配合第 2 章的缓存和条件请求。 */
public final class App {
    private static final String ETAG = "\"health-v1\"";

    private App() {}

    public static void main(String[] args) throws IOException, InterruptedException {
        HttpClient client = HttpClient.newBuilder()
                .proxy(ProxySelector.of(null))
                .connectTimeout(Duration.ofSeconds(2)).build();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        // HttpServer 的上下文按最长前缀匹配。用统一入口再检查完整路径。
        server.createContext("/", App::route);
        server.start();
        URI base = URI.create("http://127.0.0.1:" + server.getAddress().getPort());
        try {
            var first = send(client, base, "/health", "GET", null);
            String tag = first.headers().firstValue("ETag").orElseThrow();
            send(client, base, "/missing", "GET", null);
            send(client, base, "/health2", "GET", null);
            send(client, base, "/health", "HEAD", null);
            send(client, base, "/health", "GET", tag);
        } finally {
            server.stop(0);
        }

        try {
            send(client, base, "/health", "GET", null);
            throw new IllegalStateException("端口可能被其他进程复用，请重新运行");
        } catch (ConnectException expected) {
            System.out.println("服务停止后 -> ConnectException（未收到 HTTP 响应）");
        }
    }

    private static void route(HttpExchange exchange) throws IOException {
        try (exchange) {
            if (!"/health".equals(exchange.getRequestURI().getPath())) {
                respond(exchange, 404, "not found");
                return;
            }
            String method = exchange.getRequestMethod();
            if (!method.equals("GET") && !method.equals("HEAD")) {
                exchange.getResponseHeaders().set("Allow", "GET, HEAD");
                respond(exchange, 405, "method not allowed");
                return;
            }
            exchange.getResponseHeaders().set("ETag", ETAG);
            // 只演示客户端原样回传一个标签，不实现列表、弱标签等完整语法。
            if (ETAG.equals(exchange.getRequestHeaders().getFirst("If-None-Match"))) {
                exchange.sendResponseHeaders(304, -1);
                return;
            }
            respond(exchange, 200, "ok");
        }
    }

    private static void respond(HttpExchange exchange, int status, String text) throws IOException {
        byte[] body = text.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "text/plain; charset=utf-8");
        if ("HEAD".equals(exchange.getRequestMethod())) {
            exchange.getResponseHeaders().set("Content-Length", Integer.toString(body.length));
            exchange.sendResponseHeaders(status, -1);
        } else {
            exchange.sendResponseHeaders(status, body.length);
            exchange.getResponseBody().write(body);
        }
    }

    private static HttpResponse<String> send(HttpClient client, URI base, String path,
                                             String method, String tag)
            throws IOException, InterruptedException {
        var request = HttpRequest.newBuilder(base.resolve(path))
                .timeout(Duration.ofSeconds(3))
                .method(method, HttpRequest.BodyPublishers.noBody());
        if (tag != null) request.header("If-None-Match", tag);
        var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        System.out.println(method + " " + path + (tag == null ? "" : " 带标签")
                + " -> HTTP " + response.statusCode() + " | 正文=" + response.body());
        return response;
    }
}
