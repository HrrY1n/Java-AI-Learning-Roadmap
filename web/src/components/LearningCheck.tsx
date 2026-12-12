import { useState } from "react";
import { catalog } from "../catalog";
import type { Lesson } from "../content-types";
import { Dialog } from "./Dialog";
import { Code, Markdown } from "./Markdown";
import "./learning-check.css";

const cases = [
  {
    stage: "01", title: "整数除法", lesson: "deep02",
    claim: "AI 说，把返回类型改成 double 就能保留平均分的小数。哪组输入能推翻这句话？",
    code: "double mean(int sum, int count) {\n    return sum / count;\n}",
    choices: ["总分 8，人数 2", "总分 7，人数 2", "总分 7，人数 1"],
    answer: 1,
    clue: "想一想，哪一次除法会产生余数？整除时两种写法的数值一样。",
    why: "两边都是 int，7 / 2 先得到 3，返回时才转换为 3.0。把转换移到除法之前，(double) sum / count 才能得到 3.5。",
    transfer: "改算 3 次请求里 2 次成功的成功率。若请求总数为 0，你会怎样约定返回值？",
  },
  {
    stage: "02", title: "引用与对象", lesson: "s02-reference-state",
    claim: "AI 说，备份数组后，修改原数组不会影响备份。最后打印什么？",
    code: "int[] scores = {60};\nint[] backup = scores;\nscores[0] = 90;\nSystem.out.println(backup[0]);",
    choices: ["90", "60", "编译失败"],
    answer: 0,
    clue: "数一数这里创建了几个数组。给两个变量分别画一条线，指向它们所引用的对象。",
    why: "赋值复制了引用，两个变量指向同一个数组。对这个 int 数组用 scores.clone() 才会得到独立的元素副本。",
    transfer: "如果元素换成可修改的 Student 对象，复制数组之后再改学生分数，两份记录会怎样？",
  },
  {
    stage: "03", title: "集合与数据丢失", lesson: "s03-hashmap",
    claim: "AI 建议用姓名作唯一键，说这样能保存每位学生的成绩。下面执行完有几条记录？",
    code: 'var scores = new java.util.HashMap<String, Integer>();\nscores.put("小林", 80);\nscores.put("小林", 95);',
    choices: ["两条，都保留", "一条，保留 80", "一条，保留 95"],
    answer: 2,
    clue: "两次调用的键相等。查一下 put 返回的旧值，观察第二次调用前后的 size()。",
    why: "相同的键只对应一个当前值。第二次 put 替换了原值。要区分同名学生，可以使用唯一学号作为键。",
    transfer: "一个学生有多门课，学号还能唯一定位一条成绩吗？给出一组会覆盖原值的数据。",
  },
  {
    stage: "04", title: "可见性与原子性", lesson: "s04-visibility-volatile",
    claim: "AI 说，给计数器加 volatile，两个线程各加一次，等待两者完成就一定是 2。哪种执行顺序能推翻它？",
    code: "volatile int count = 0;\nvoid add() { count++; }",
    choices: ["甲完成后乙才读", "甲乙都先读到 0，再各自写回 1", "乙完成后甲才读"],
    answer: 1,
    clue: "把一次自增拆成读、计算、写。找出两次写入没有保留两次增量的顺序。",
    why: "volatile 保证可见性，读和写之间仍允许其他线程执行。两个线程读到同一个旧值时会丢一次更新。可用同一把锁保护整个自增，或用 AtomicInteger.incrementAndGet()。",
    transfer: "给库存扣减加上“库存必须大于 0”的规则。只让扣减本身成为原子操作够吗？",
  },
  {
    stage: "05", title: "事务与回滚", lesson: "s05-transactions-acid",
    claim: "AI 说，第二条插入因唯一键冲突失败，第一条一定会自动撤销。哪项检查最有说服力？",
    code: "conn.setAutoCommit(false);\n// 插入新学号成功，再插入重复学号失败",
    choices: ["看到报错就算通过", "只看第一条的更新行数", "捕获错误后回滚，再从新连接查新学号"],
    answer: 2,
    clue: "一条语句失败只能说明这条语句的结果。你还需要观察事务结束后其他连接能读到什么。",
    why: "InnoDB 遇到普通重复键错误通常只撤销出错的语句。先确认第一条成功，再明确 rollback，最后从新连接确认两条写入没有部分生效。用成功提交的对照组排除查询条件写错。",
    transfer: "把场景换成订单和库存。如果两次写入用了不同连接，一次 rollback 能撤销哪些修改？",
  },
  {
    stage: "06", title: "接口与持久化", lesson: "s06-mybatis-mapper",
    claim: "AI 说，接口测试与 Mapper 绑定测试都通过了，重启学生 API 后一定能查回新数据。如何验证？",
    code: "POST /api/students  →  201 Created\nLocation: /api/students/1",
    choices: ["重启同一服务，再按 Location 核对学号", "只检查 201", "重新编译 Mapper"],
    answer: 0,
    clue: "想一想，哪项检查跨过了进程的生命周期？只在同一进程读写也能用内存实现。",
    why: "当前 student-api 使用内存仓库，重启后原记录消失。独立的 mybatis-lab 可以测试 SQL。若要证明 HTTP 写入了指定数据库，还要核对实际配置和库里的同一条记录。",
    transfer: "删除最后一名学生，再新增另一名。为旧 Location 写一个测试，避免它意外指向新人。",
  },
];

export function LearningCheck({ initialStage }: { initialStage?: string }) {
  const [task, setTask] = useState(
    () => cases.find((item) => item.stage === initialStage) ?? cases[0],
  );
  const [picked, setPicked] = useState<number | null>(null);
  const correct = picked === task.answer;
  const lesson = catalog.lessons.find((item) => item.id === task.lesson);
  return (
    <section className="learning-check" aria-label="验证 AI 建议">
      <div className="check-heading">
        <h2>这条建议可信吗？</h2>
        <select
          aria-label="选择阶段案例"
          value={task.stage}
          onChange={(event) => {
            setTask(cases[event.currentTarget.selectedIndex]);
            setPicked(null);
          }}
        >
          {cases.map((item) => (
            <option key={item.stage} value={item.stage}>
              {item.stage} · {item.title}
            </option>
          ))}
        </select>
      </div>
      <p>{task.claim}</p>
      <Code code={task.code} language={task.stage === "06" ? "text" : "java"} />
      <div className="check-choices">
        {task.choices.map((choice, i) => (
          <button
            key={choice}
            aria-pressed={picked === i}
            onClick={() => setPicked(i)}
          >
            <span>{String.fromCharCode(65 + i)}</span>{choice}
          </button>
        ))}
      </div>
      <div role="status">
        {picked !== null && (
          <div className={correct ? "check-pass" : "check-clue"}>
            <strong>{correct ? "判断正确" : "再试一次"}</strong>
            <p>{correct ? task.why : task.clue}</p>
            {correct && <p><b>换个场景</b>　{task.transfer}</p>}
          </div>
        )}
      </div>
      <div className="check-heading">
        {lesson && <a className="text-link" href={`#/lesson/${lesson.id}`}>回到课程 · {lesson.title}</a>}
        <button className="button subtle small" onClick={() => setPicked(null)}>重新判断</button>
      </div>
      <small>内置案例练习。选择只在当前页面生效，不计入学习进度。</small>
    </section>
  );
}

export function LessonCoach({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  // 深化课的练习保存在原讲义，基础课则由 steps 提供。
  const steps = lesson.steps.length
    ? lesson.steps.filter((item) => /^(预测|修改|独立练习|项目迁移)/.test(item.label))
    : lesson.markdown.split(/^## +/m).slice(1).flatMap((section) => {
        const [label, ...body] = section.split("\n");
        return /^(动手|独立练习|常见错误|与后面学习)/.test(label)
          ? [{ label, body: body.join("\n").trim() }]
          : [];
      });
  return (
    <Dialog title="课程辅导" drawer onClose={onClose}>
      <div className="lesson-coach">
        <p className="fine-print">依据本课讲义 · 未连接真实 AI 服务</p>
        <h2>{lesson.title}</h2>
        <p>{lesson.summary}</p>
        <p>先写下你的预测和理由。卡住时，按需要打开下面的提示。</p>
        {steps.map((step) => (
          <details key={step.label}>
            <summary>{step.label}</summary>
            <Markdown text={step.body} sourcePath={lesson.sourcePath} />
          </details>
        ))}
        <details>
          <summary>让 AI 当陪练</summary>
          <p>可以复制这段话给你的 AI 工具。请先删去口令和个人数据。</p>
          <p className="coach-prompt">
            我正在学《{lesson.title}》。请先问我的预期、最小输入与实际结果。
            每次只追问一步，帮我找一个能区分两种解释的反例，先不要给完整实现。
            等我解释原因并提交修复后，换个场景考我，再指出我的测试还漏了什么。
          </p>
        </details>
        <a className="text-link" href={`#/document/ai-learning/${lesson.stageId}`}>
          试一试本阶段的 AI 判断题 →
        </a>
      </div>
    </Dialog>
  );
}
