"""用共同词项数排序。先预测每个分数，再比较命中、同分和无结果。"""

from pathlib import Path
import sys

# 允许从任意工作目录直接运行本课脚本。
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from rag_text import retrieve, score, tokenize


def main():
    chunks = [
        "Python can read files and process data.",
        "RAG retrieves relevant document chunks before answering.",
        "Streamlit can build a simple web demo.",
    ]
    query = "How does RAG answer questions?"
    results = retrieve(query, chunks, top_k=2)
    print(f"Query: {query}")
    for item in results:
        print(f"score={item['score']} | chunk={item['chunk']}")

    # Modify：把 query 换成文档中不存在的词，观察零命中时的空列表。
    # Exercise：独立设计最小分数过滤，并说明“无结果”应如何交给后续回答层处理。


if __name__ == "__main__":
    main()
