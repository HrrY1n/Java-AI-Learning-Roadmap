import { retryContentBodies, useContentBodies } from "../content-bodies";
import { Markdown } from "./Markdown";

export function BodyLoadNotice({ failed }: { failed: boolean }) {
  if (!failed) return <p role="status" className="reader-body-loading">正在载入正文…</p>;
  return (
    <div role="alert" className="reader-body-loading">
      正文暂时无法载入。请检查网络后重试；若仍失败，可刷新页面更新课程。
      {" "}<button type="button" className="text-link" onClick={retryContentBodies}>重新载入正文</button>
    </div>
  );
}

export function LazyDocumentBody({
  documentId,
  sourcePath,
  onReference,
}: {
  documentId: string;
  sourcePath: string;
  onReference: (path: string) => void;
}) {
  const { bodies, status } = useContentBodies();
  const markdown = bodies?.documents[documentId];
  if (markdown === undefined) {
    return <BodyLoadNotice failed={status === "error" || status === "ready"} />;
  }
  return (
    <Markdown text={markdown} sourcePath={sourcePath} onReference={onReference} />
  );
}
