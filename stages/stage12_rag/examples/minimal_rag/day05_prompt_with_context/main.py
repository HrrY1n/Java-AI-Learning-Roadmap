"""用实际命中的片段拼接提示词。"""

from pathlib import Path
import sys

# 允许从任意工作目录直接运行本课脚本。
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from rag_text import retrieve, score, tokenize


def build_prompt(question, contexts):
    context_text = "\n".join(
        f"[{i}] {item['chunk']}" for i, item in enumerate(contexts, start=1)
    )
    return (
        "Answer only from the references.\n"
        "References:\n"
        f"{context_text}\n"
        f"Question: {question}"
    )


def main():
    chunks = ["RAG retrieves relevant chunks first.", "Answers should show reference evidence."]
    contexts = retrieve("Why does RAG need references?", chunks, top_k=2)
    prompt = build_prompt("Why does RAG need references?", contexts)
    print(prompt)


if __name__ == "__main__":
    main()
