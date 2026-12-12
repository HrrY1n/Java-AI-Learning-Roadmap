import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Clipboard, RotateCcw } from "lucide-react";
import type { TopicCheck, TopicLesson } from "../content-types";
import type { LearningState } from "../lib/learning-store";
import { topicReview } from "../lib/topic-review";
import "./learning-check.css";
import "./topic-practice.css";

export interface PracticeProps {
  state: LearningState;
  change: (update: (state: LearningState) => LearningState) => void;
  reflection: (id: string) => ReactNode;
  openCheck?: boolean;
}

export function TopicReview({ state }: { state: LearningState }) {
  const { total, attempted, correct, queue, next } = topicReview(state);
  const first = queue[0] ?? next;
  return (
    <section className="topic-review" aria-label="专题复习">
      <div className="check-heading">
        <h2>专题复习</h2>
        {first && (
          <a className="text-link" href={first.href}>
            {queue.length ? "先复习一题" : "试一道新题"} <ArrowRight size={16} />
          </a>
        )}
      </div>
      <p>已答 {attempted} / {total}　按每题最后一次作答，答对 {correct} 题　待复习 {queue.length} 题</p>
      {queue.length ? (
        <details open={queue.length <= 4}>
          <summary>查看待复习课程</summary>
          {queue.map(({ id, title, href, reason }) => (
            <a key={id} href={href}><span>{title}</span><small>{reason}</small></a>
          ))}
        </details>
      ) : (
        <small>上次答错的题、只看过解析的题和自己标记的课会出现在这里。</small>
      )}
    </section>
  );
}

const modes = [
  ["给我提示", "先问我一个能缩小问题范围的问题，等我回答。不要给出正确选项或完整解法。"],
  ["排查错误", "先问我的预期、实际结果和最小复现条件。每次只建议一个能排除一种原因的检查，等我给出证据。"],
  ["出一道变式", "沿用这个原理，改变一个关键条件，出一道需要我推演的新题。先不公布答案，等我解释再用反例检验。"],
];

function TopicCoach({ lesson, check, choice }: {
  lesson: TopicLesson; check: TopicCheck; choice?: string;
}) {
  const [mode, setMode] = useState(0);
  const [feedback, setFeedback] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  // 仅带公开课题和本题选项。不要拼入草稿、复盘、正确答案或整份学习记录。
  const prompt = [
    `我在学习《${lesson.title}》。${lesson.summary}`,
    check.question,
    ...check.choices.map((option, index) => `${String.fromCharCode(65 + index)}. ${option}`),
    choice && `我刚才选择了“${choice}”。`,
    modes[mode][1],
  ].filter(Boolean).join("\n");
  useEffect(() => setFeedback(""), [prompt]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setFeedback("已复制，可以粘贴给你的 AI 助手。");
    } catch {
      field.current?.select();
      setFeedback("浏览器未允许自动复制，请手动复制选中的文字。");
    }
  }
  return (
    <details className="topic-coach">
      <summary>用本课内容向 AI 提问</summary>
      <p>在本机生成提问稿，网站不会把内容发给模型。先检查文字，再自行复制。</p>
      <div role="group" aria-label="提问方式">
        {modes.map(([name], i) => (
          <button key={name} type="button" aria-pressed={mode === i} onClick={() => setMode(i)}>{name}</button>
        ))}
      </div>
      <textarea ref={field} aria-label="提问稿" value={prompt} readOnly rows={7} />
      <button type="button" className="button secondary small" onClick={copy}>
        <Clipboard size={15} />复制提问稿
      </button>
      <span role="status">{feedback}</span>
    </details>
  );
}

export function TopicPractice({ lesson, check, state, change, reflection, openCheck }: PracticeProps & {
  lesson: TopicLesson; check: TopicCheck;
}) {
  const { id } = lesson;
  const saved = state.predictions[id];
  const [retry, setRetry] = useState(Boolean(openCheck));
  const [reveal, setReveal] = useState(false);
  const [hint, setHint] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const picked = !retry && saved ? check.choices.indexOf(saved.answer) : -1;
  const correct = picked === check.answer;
  const answered = picked !== -1;
  const showWhy = correct || reveal;
  const next = topicReview(state).queue.find((entry) => entry.id !== id);

  useEffect(() => {
    if (!openCheck) return;
    // 等路由完成置顶和正文渲染，再把键盘焦点交给复习题。
    const frame = requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [openCheck]);

  function choose(index: number) {
    if (picked === index || showWhy) return;
    const updatedAt = new Date().toISOString();
    change((current) => ({
      ...current,
      predictions: {
        ...current.predictions,
        [id]: {
          answer: check.choices[index], correct: index === check.answer,
          attempts: Math.min(100_000, (current.predictions[id]?.attempts ?? 0) + 1), updatedAt,
        },
      },
    }));
    setRetry(false);
  }

  function seeWhy() {
    const now = new Date().toISOString();
    change((current) => ({
      ...current, referenceViews: { ...current.referenceViews, [id]: now },
    }));
    setReveal(true);
  }

  function reset() {
    setRetry(true);
    setHint(false);
    setReveal(false);
    panel.current?.focus({ preventScroll: true });
  }

  return (
    <section className="learning-check topic-practice" id="topic-check" ref={panel} tabIndex={-1} aria-label="本课自测">
      <div className="check-heading">
        <h2>本课自测</h2>
        <span>已作答 {saved?.attempts ?? 0} 次{state.referenceViews[id] && " · 已主动查看解析"}</span>
      </div>
      <p id="topic-question">{check.question}</p>
      <div className="check-choices" role="group" aria-labelledby="topic-question">
        {check.choices.map((option, index) => (
          <button type="button" key={option} disabled={showWhy} aria-pressed={picked === index} onClick={() => choose(index)}>
            <span>{String.fromCharCode(65 + index)}</span>{option}
          </button>
        ))}
      </div>
      <div role="status" className="topic-feedback">
        {showWhy ? (
          <div className={correct ? "check-pass" : "check-clue"}>
            <strong>{correct ? "判断正确" : "参考解析"} · {String.fromCharCode(65 + check.answer)}　{check.choices[check.answer]}</strong>
            <p>{check.why}</p>
            <p><b>换个条件再试</b>　{check.transfer}</p>
          </div>
        ) : (answered || hint) && (
          <div className="check-clue">
            <strong>{answered ? "再想一步，试试其他选项" : "提示"}</strong>
            <p>{check.hint}</p>
          </div>
        )}
      </div>
      <div className="check-heading">
        {!answered && !showWhy && !hint && (
          <button type="button" className="button secondary small" onClick={() => setHint(true)}>给一点提示</button>
        )}
        {!showWhy && <button type="button" className="text-link" onClick={seeWhy}>查看解析并记录</button>}
        {(answered || showWhy || hint) && (
          <button type="button" className="button secondary small" onClick={reset}><RotateCcw size={15} />重新判断</button>
        )}
        {showWhy && next && <a className="text-link" href={next.href}>下一道待复习题 <ArrowRight size={15} /></a>}
      </div>
      <small>答错会加入复习列表，答对后移出。自己标记的课需要手动取消。作答和阅读分开记录。</small>
      <TopicCoach lesson={lesson} check={check} choice={check.choices[picked]} />
      {reflection(id)}
    </section>
  );
}
