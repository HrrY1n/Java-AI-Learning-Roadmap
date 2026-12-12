"""将文本表示为可比较的词项集合。"""

from pathlib import Path
import sys

# 允许从任意工作目录直接运行本课脚本。
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from rag_text import mock_answer, retrieve, score, split_text, tokenize


def main():
    text = "RAG uses retrieval to provide context for LLM answers."
    print("Text:", text)
    print("Simple embedding:", sorted(set(tokenize(text))))


if __name__ == "__main__":
    main()
