"""用带重叠窗口的原文切片分块，观察无空格中文在边界处的表现。"""

from pathlib import Path
import sys

# 允许从任意工作目录直接运行本课脚本。
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from rag_text import mock_answer, retrieve, score, split_text, tokenize


def main():
    text = (Path(__file__).parent / "data" / "sample_text.txt").read_text(encoding="utf-8")
    chunks = split_text(text, chunk_size=30, overlap=5)
    for i, chunk in enumerate(chunks, start=1):
        print(f"--- chunk {i} ---")
        print(chunk)


if __name__ == "__main__":
    main()
