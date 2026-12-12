import { catalog } from "../catalog";
import type { LearningState } from "./learning-store";

const lessons = catalog.topics.flatMap((topic) =>
  topic.modules.flatMap((module) =>
    module.lessons
      .filter((lesson) => lesson.status === "published")
      .map(({ id, title }) => ({
        id, title, href: `#/topic/${topic.id}/${id}/check`,
      })),
  ),
);

export const topicById = new Map(lessons.map((item) => [item.id, item]));

export function topicReview(state: LearningState) {
  const attempted = lessons.filter(({ id }) => state.predictions[id]);
  const missed = attempted.filter(({ id }) => !state.predictions[id].correct);
  const marked = lessons.filter(({ id }) => state.reflections[id]?.needsReview);
  const viewed = lessons.filter(({ id }) => state.referenceViews[id] && !state.predictions[id]);
  const pending = new Set([...missed, ...marked, ...viewed]);
  const queue = [...pending].map((lesson) => {
    const { id } = lesson;
    const reasons = [];
    if (state.predictions[id]?.correct === false) reasons.push("上次答错");
    if (!state.predictions[id] && state.referenceViews[id]) reasons.push("看过解析，未作答");
    if (state.reflections[id]?.needsReview) reasons.push("自己标记");
    return { ...lesson, reason: reasons.join(" · ") };
  });
  const next = lessons.find((lesson) => !state.predictions[lesson.id] && !pending.has(lesson));
  return {
    total: lessons.length,
    attempted: attempted.length,
    correct: attempted.length - missed.length,
    queue,
    next,
  };
}
