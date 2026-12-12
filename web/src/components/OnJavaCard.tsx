import { BookOpen, ChevronDown } from "lucide-react";
import { catalog } from "../catalog";
import type { OnJavaLink } from "../content-types";

const overlapLabels: Record<OnJavaLink["overlapType"], string> = {
  "full-overlap": "基础对照",
  extension: "深度扩展",
  "gap-supplement": "补充阅读",
  advanced: "进阶思考",
};

export function OnJavaCard({ lessonId }: { lessonId: string }) {
  const link = catalog.onJavaLinks?.find((item) => item.lessonId === lessonId);
  if (!link) return null;
  return (
    <details className="on-java-card reader-note">
      <summary><BookOpen size={16} />延伸阅读 ·《On Java 8》<ChevronDown size={16} /></summary>
      <div className="reader-book-body">
        <div><strong className="on-java-chapter">{link.bookChapter}</strong>
          <span className="on-java-pages">PDF 第 {link.pdfPages} 页</span></div>
        <p className="reader-book-topic">{link.topicTitle} · {overlapLabels[link.overlapType]}</p>
        <p>{link.rationale}</p>
        {link.modernJdkDiff && (
          <div className="on-java-jdk-diff"><h3>现代 JDK</h3><p>{link.modernJdkDiff}</p></div>
        )}
      </div>
    </details>
  );
}
