import { ArrowUpRight, ChevronDown, Laptop } from "lucide-react";
import type { Lesson } from "../content-types";
import { Code } from "./Markdown";

export function lessonCommands(lesson: Lesson) {
  const main = `${lesson.packageName}.${lesson.className}`;
  const module = lesson.codePath.split("/src/main/java/")[0];
  if (lesson.stageId === "06") {
    const commands = [`cd ${module}`, "./mvnw test"];
    if (module.endsWith("/maven-lab"))
      commands.push(`java -cp target/classes ${main} --selftest`);
    if (module.endsWith("/student-api"))
      commands.push("./mvnw spring-boot:run");
    return {
      unix: commands.join("\n"),
      windows: commands.join("\n").replaceAll("./mvnw", ".\\mvnw.cmd"),
    };
  }

  const dir = lesson.codePath.slice(0, lesson.codePath.indexOf("/com/"));
  const sources = lesson.codeFiles.map(({ path }) => path.slice(dir.length + 1));
  const compile = `cd ${dir}\njavac -encoding UTF-8 -d out ${sources.join(" ")}`;
  if (lesson.stageId === "05") {
    return {
      unix: `${compile}\njava -cp "out:/path/to/mysql-connector-j.jar" ${main}`,
      windows: `${compile}\njava -cp "out;C:\\path\\to\\mysql-connector-j.jar" ${main}`,
    };
  }
  return { unix: `${compile}\njava -cp out ${main}` };
}

export function LessonRunInstructions({ lesson }: { lesson: Lesson }) {
  const commands = lessonCommands(lesson);
  return (
    <details className="run-instructions">
      <summary>
        <Laptop size={17} />
        在本地 JDK 运行本节源码 <ChevronDown size={16} />
      </summary>
      <p>从仓库根目录打开新终端，按顺序执行。上一步成功后再继续。</p>
      {lesson.stageId === "05" && (
        <p className="notice">
          示例会重建练习表。只用可清空的 MySQL 8 测试库，在 stages/stage05_mysql_db
          下按示例填写 db.local.properties，并把命令中的驱动路径换成本机 Connector/J 文件的绝对路径。
        </p>
      )}
      {lesson.stageId === "06" && (
        <p>
          使用 JDK 21 或更高版本。首次运行 Maven Wrapper 需要联网下载依赖。
          {lesson.codePath.includes("/mybatis-lab/") &&
            "默认测试只验证 Mapper 绑定。要实际执行 SQL，请按下方数据库实验指南准备独立测试库。"}
          {lesson.codePath.includes("/student-api/") &&
            "测试通过后启动内存版 API。访问 http://127.0.0.1:8080/api/students，按 Ctrl+C 停止，重启后数据清空。"}
        </p>
      )}
      {commands.windows && <p>macOS / Linux</p>}
      <Code language="text" code={commands.unix} />
      {commands.windows && (
        <>
          <p>Windows PowerShell</p>
          <Code language="text" code={commands.windows} />
        </>
      )}
      <p className="source-path">仓库来源：{lesson.codePath}</p>
      {lesson.codePath.includes("/mybatis-lab/") ? (
        <a href="#/document/database-lab" className="text-link">
          数据库实验指南 <ArrowUpRight size={15} />
        </a>
      ) : (
        <a href="#/document/environment" className="text-link">
          环境搭建与 JDK 检查 <ArrowUpRight size={15} />
        </a>
      )}
    </details>
  );
}
