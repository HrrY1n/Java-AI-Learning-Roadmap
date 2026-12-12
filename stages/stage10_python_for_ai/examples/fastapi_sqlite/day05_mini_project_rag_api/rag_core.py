"""按行检索内置文档，用实际命中片段组成 FastAPI 响应。"""

from pathlib import Path
import sys

RAG_EXAMPLES = Path(__file__).resolve().parents[4] / "stage12_rag" / "examples"
sys.path.insert(0, str(RAG_EXAMPLES))
from rag_text import extract_answer, retrieve


DOCUMENT = """
RAG 系统会读取文档、切分文本、检索相关片段，并把片段放入 Prompt。
这个 API 示例返回命中的原文摘录和引用片段，方便调用方核对。
"""


def answer_question(question: str) -> dict:
    matches = retrieve(question, DOCUMENT.strip().splitlines())
    references = [item["chunk"] for item in matches]
    return {
        "question": question,
        "answer": extract_answer(question, references),
        "references": references,
    }
