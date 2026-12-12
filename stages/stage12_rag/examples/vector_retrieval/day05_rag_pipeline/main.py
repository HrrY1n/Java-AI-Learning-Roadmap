"""A complete simple RAG pipeline."""

from pathlib import Path
import sys

# 允许从任意工作目录直接运行本课脚本。
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from rag_text import extract_answer
from rag_tfidf import SimpleVectorStore


def main():
    chunks = [
        "The first step of RAG is loading and splitting documents.",
        "The retriever finds chunks related to the question.",
        "The prompt combines the question and the retrieved chunks.",
    ]
    store = SimpleVectorStore()
    store.add_texts(chunks)
    question = "What does the retriever do in RAG?"
    contexts = store.search(question, top_k=2)
    print("Question:", question)
    print(extract_answer(question, [item["text"] for item in contexts]))
    print("References:")
    for item in contexts:
        print(item)


if __name__ == "__main__":
    main()
