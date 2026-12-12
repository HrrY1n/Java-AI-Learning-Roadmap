"""本课的 TF-IDF 检索器，与前几课共用同一实现。"""

from pathlib import Path
import sys

# 允许从任意工作目录直接运行本课脚本。
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from rag_tfidf import SimpleVectorStore

__all__ = ["SimpleVectorStore"]
