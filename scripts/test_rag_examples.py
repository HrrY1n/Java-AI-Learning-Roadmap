"""离线回归：python scripts/test_rag_examples.py。可选 FAISS 的原生用例按安装状态运行。"""

import importlib.util
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np

REPO = Path(__file__).resolve().parents[1]
EXAMPLES = REPO / "stages/stage12_rag/examples"
VECTOR_DEMO = EXAMPLES / "vector_retrieval/day06_mini_project_rag_paper_assistant_core"
WEB_DEMO = EXAMPLES / "streamlit_demo/day05_mini_project_rag_web_demo"
API_DEMO = REPO / "stages/stage10_python_for_ai/examples/fastapi_sqlite/day05_mini_project_rag_api"
sys.path.insert(0, str(EXAMPLES))
sys.path.insert(0, str(VECTOR_DEMO))
sys.path.insert(0, str(API_DEMO))

from rag_text import mock_answer, retrieve, split_text
from rag_tfidf import SimpleVectorStore
from faiss_vector_store import FaissVectorStore
from rag_core import DOCUMENT
from main import AskRequest, ask
from streamlit.testing.v1 import AppTest


class TextRetrievalTests(unittest.TestCase):
    def test_chunk_boundaries(self):
        self.assertEqual(split_text("中文检索文档", 3, 1), ["中文检", "检索文", "文档"])
        self.assertEqual(split_text("red  blue green", 2, 1), ["red  blue", "blue green"])
        self.assertEqual(split_text("  \n"), [])
        for size, overlap in [(0, 0), (-1, 0), (2, 2), (2, 3), (2, -1)]:
            with self.subTest(size=size, overlap=overlap), self.assertRaises(ValueError):
                split_text("中文", size, overlap)

    def test_positive_scores_and_source_order(self):
        chunks = ["检索向量", "水果生产", "向量表示"]
        hits = retrieve("向量", chunks, 9)
        self.assertEqual([row["chunk_id"] for row in hits], [1, 3])
        self.assertIn(hits[0]["chunk"], mock_answer("向量", hits))
        for query, k in [("", 3), ("火星天气", 3), ("向量", 0), ("向量", -1)]:
            self.assertEqual(retrieve(query, chunks, k), [])
        self.assertEqual(retrieve("向量", []), [])
        self.assertNotIn("[1]", mock_answer("火星天气", []))

    def test_index_rebuild_is_atomic(self):
        store = SimpleVectorStore()
        self.assertEqual(store.search("检索"), [])
        store.add_texts(["中文检索模块", "风力发电"])
        for bad in [[], [" "], ["!!!"], ["合法", None]]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                store.add_texts(bad)
            self.assertEqual([row["text"] for row in store.search("检索", 99)], ["中文检索模块"])
        for query in ["", "陌生词汇"]:
            self.assertEqual(store.search(query), [])
        self.assertEqual(store.search("检索", -1), [])


class DemoTests(unittest.TestCase):
    def test_api_evidence_matches_document(self):
        response = ask(AskRequest(question="文档如何切分？"))
        self.assertEqual(response["references"], [DOCUMENT.strip().splitlines()[0]])
        self.assertIn(response["references"][0], response["answer"])
        for query in [" ", "火星天气"]:
            response = ask(AskRequest(question=query))
            self.assertEqual(response["references"], [])
            self.assertNotIn("[1]", response["answer"])

    def test_streamlit_answers_change_with_question(self):
        app = AppTest.from_file(str(WEB_DEMO / "app.py")).run()
        app.button[0].click().run()
        self.assertFalse(app.exception)
        self.assertIn(app.text[1].value, app.text[0].value)
        app.text_input[0].set_value("火星天气")
        app.button[0].click().run()
        self.assertFalse(app.exception)
        self.assertEqual(len(app.caption), 0)
        self.assertIn("未找到", app.text[0].value)


    def test_uploaded_source_and_empty_or_invalid_upload(self):
        app = AppTest.from_file(str(WEB_DEMO / "app.py")).run()
        uploader = app.get("file_uploader")[0]
        if not hasattr(uploader, "upload"):
            self.skipTest("此版本 Streamlit 的 AppTest 不支持模拟文件上传")
        original = "实验室的苹果来自烟台。"
        uploader.upload("果园.txt", original.encode(), "text/plain")
        app.text_input[0].set_value("苹果")
        app.button[0].click().run()
        self.assertFalse(app.exception)
        self.assertIn(original, app.text[0].value)
        self.assertIn("果园.txt", app.caption[0].value)
        app.get("file_uploader")[0].set_value(("空.txt", b"", "text/plain"))
        app.button[0].click().run()
        self.assertFalse(app.exception)
        self.assertIn("未找到", app.text[0].value)
        self.assertEqual(len(app.caption), 0)
        app.get("file_uploader")[0].set_value(("坏.txt", bytes([255]), "text/plain")).run()
        self.assertFalse(app.exception)
        self.assertIn("UTF-8", app.error[0].value)


class FaissTests(unittest.TestCase):
    def test_limit_and_padding_without_optional_dependency(self):
        # 适配器契约替身：故意返回一个缺失邻居，检验 -1 不会引用到最后一段。
        observed = []

        class Index:
            def __init__(self, dimension):
                self.d = dimension

            def add(self, matrix):
                self.ntotal = len(matrix)

            def search(self, query, k):
                observed.append(k)
                return np.array([[0.0, np.inf]]), np.array([[0, -1]])

        with patch.dict(sys.modules, {"faiss": SimpleNamespace(IndexFlatL2=Index)}):
            store = FaissVectorStore()
        store.add_vectors(["甲", "乙"], [[0, 1], [1, 0]])
        with self.assertRaises(ValueError):
            store.add_vectors(["错位"], [[0], [1]])
        self.assertEqual(store.search([0, 1], 9), [{"text": "甲", "distance": 0.0}])
        self.assertEqual(observed, [2])
        self.assertEqual(store.search([], 2), [])
        self.assertEqual(store.search([0, 1], 0), [])

    @unittest.skipUnless(importlib.util.find_spec("faiss"), "未安装可选 faiss-cpu")
    def test_native_faiss_when_available(self):
        store = FaissVectorStore()
        store.add_vectors(["甲", "乙"], [[0, 1], [1, 0]])
        self.assertEqual([r["text"] for r in store.search([0, 1], 9)], ["甲", "乙"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
