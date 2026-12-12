package com.javaroadmap.stage05.student;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Properties;

/**
 * Stage 05 连续项目数据库配置入口：严禁写死真实凭据。
 */
public final class DbEnv {
    private DbEnv() {}

    /** 脚本先检查指定测试库的连接与登录权限，再运行建表实验。 */
    public static void main(String[] args) throws SQLException {
        DriverManager.setLoginTimeout(5);
        try (Connection connection = openConnection()) {
            if (!connection.isValid(3)) {
                throw new SQLException("数据库连接无效，请核对测试库服务及连接配置。");
            }
            System.out.println("测试库 JDBC 连接成功。");
        }
    }

    public static Connection openConnection() throws SQLException {
        Properties props = loadProperties();
        String url = resolve("JRL_MYSQL_URL", props.getProperty("url"));
        String user = resolve("JRL_MYSQL_USER", props.getProperty("user"));
        String password = resolve("JRL_MYSQL_PASSWORD", props.getProperty("password"));
        if (url == null || user == null || password == null) {
            throw new IllegalStateException(
                    "未检测到数据库连接配置。请设置环境变量 JRL_MYSQL_URL / JRL_MYSQL_USER / JRL_MYSQL_PASSWORD，"
                            + "或将 stages/stage05_mysql_db/db.local.properties.example 复制为 db.local.properties。");
        }
        return DriverManager.getConnection(url, user, password);
    }

    private static String resolve(String envKey, String propVal) {
        String env = System.getenv(envKey);
        if (env != null && !env.trim().isEmpty()) return env.trim();
        return (propVal != null && !propVal.trim().isEmpty()) ? propVal.trim() : null;
    }

    private static Properties loadProperties() {
        Properties props = new Properties();
        Path cur = Paths.get("").toAbsolutePath();
        for (int depth = 0; depth < 7 && cur != null; depth++) {
            for (Path candidate : new Path[]{
                    cur.resolve("db.local.properties"),
                    cur.resolve("stages/stage05_mysql_db/db.local.properties")
            }) {
                if (Files.isRegularFile(candidate)) {
                    try (InputStream in = Files.newInputStream(candidate)) {
                        props.load(in);
                        return props;
                    } catch (IOException e) {
                        throw new IllegalStateException("读取配置文件失败：" + candidate, e);
                    }
                }
            }
            cur = cur.getParent();
        }
        return props;
    }
}
