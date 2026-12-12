"""Retrieve chunks for a question."""

from pathlib import Path
import sys

# 允许从任意工作目录直接运行本课脚本。
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from rag_tfidf import SimpleVectorStore


def main():
    store = SimpleVectorStore()
    store.add_texts(["RAG uses vector retrieval.", "SQLite can save chat history.", "Prompt templates organize context."])
    results = store.search("How does RAG retrieve context?", top_k=2)
    for item in results:
        print(item)


if __name__ == "__main__":
    main()
