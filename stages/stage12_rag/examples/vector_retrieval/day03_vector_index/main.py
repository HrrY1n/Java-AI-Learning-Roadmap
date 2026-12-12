"""Build a vector index with the sklearn fallback."""

from pathlib import Path
import sys

# 允许从任意工作目录直接运行本课脚本。
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from rag_tfidf import SimpleVectorStore


def main():
    store = SimpleVectorStore()
    texts = ["RAG retrieves document chunks.", "FastAPI provides an API.", "Streamlit shows a web page."]
    store.add_texts(texts)
    print("Index built. Document count:", len(texts))


if __name__ == "__main__":
    main()
