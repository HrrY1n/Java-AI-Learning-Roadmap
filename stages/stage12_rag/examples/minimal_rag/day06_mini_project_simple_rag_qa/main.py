"""最小离线问答：切分文档、检索、展示原文依据。"""

from pathlib import Path
import sys

# 允许从任意工作目录直接运行本课脚本。
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from rag_text import mock_answer, retrieve, score, split_text, tokenize


def main():
    paper = Path(__file__).parent / "data" / "sample_paper.txt"
    text = paper.read_text(encoding="utf-8")
    chunks = split_text(text, chunk_size=60, overlap=10)

    question = input("请输入问题，直接回车使用默认问题： ").strip()
    if not question:
        question = "检索模块如何找到相关片段？"

    contexts = retrieve(question, chunks, top_k=2)
    answer = mock_answer(question, contexts)

    print("\n=== 离线摘录 ===")
    print(answer)
    print("\n=== 引用片段 ===")
    for i, item in enumerate(contexts, start=1):
        print(f"[{i}] 文档片段 {item['chunk_id']} · score={item['score']} {item['chunk']}")


if __name__ == "__main__":
    main()
