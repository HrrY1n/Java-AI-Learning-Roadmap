"""小项目：RAG 论文问答核心系统。"""

from pathlib import Path
import sys

# 允许从任意工作目录直接运行本课脚本。
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from rag_text import extract_answer, split_text
from rag_tfidf import SimpleVectorStore


def main():
    paper = Path(__file__).parent / "data" / "sample_paper.txt"
    chunks = split_text(paper.read_text(encoding="utf-8"))
    store = SimpleVectorStore()
    store.add_texts(chunks)

    question = input("请输入问题，直接回车使用默认问题：").strip() or "本文如何实现 RAG？"
    results = store.search(question, top_k=3)
    print(extract_answer(question, [item["text"] for item in results]))
    print("\n引用片段：")
    for index, item in enumerate(results, start=1):
        print(f"[{index}] 文档片段 {item['chunk_id']} · score={item['score']:.4f} {item['text']}")


if __name__ == "__main__":
    main()
