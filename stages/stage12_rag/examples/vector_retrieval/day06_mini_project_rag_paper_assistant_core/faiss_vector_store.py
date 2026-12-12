"""可选 FAISS 数值向量索引。未安装 faiss-cpu 时可运行同目录的 TF-IDF 示例。"""

import numpy as np


class FaissVectorStore:
    def __init__(self):
        try:
            import faiss
        except ImportError as exc:
            raise ImportError("当前环境没有安装 faiss，请先使用 simple_vector_store.py。") from exc
        self.faiss = faiss
        self.index = None
        self.texts = []

    def add_vectors(self, texts, vectors):
        documents = list(texts)
        matrix = np.ascontiguousarray(vectors, dtype="float32")
        if matrix.ndim != 2 or not matrix.size or len(documents) != len(matrix):
            raise ValueError("需要非空二维向量矩阵，向量行数须与文本数一致。")
        if not np.isfinite(matrix).all():
            raise ValueError("向量必须是有限数值。")
        index = self.faiss.IndexFlatL2(matrix.shape[1])
        index.add(matrix)
        self.texts, self.index = documents, index

    def search(self, vector, top_k=3):
        if self.index is None or top_k <= 0:
            return []
        query = np.asarray(vector, dtype="float32")
        if not query.size:
            return []
        if query.shape != (self.index.d,) or not np.isfinite(query).all():
            raise ValueError("查询向量须为有限数值的一维数组，维度与索引一致。")
        distances, indexes = self.index.search(query.reshape(1, -1), min(top_k, self.index.ntotal))
        # FAISS 用 -1 表示未填充的位置，不能把它当成 Python 的末项下标。
        return [
            {"text": self.texts[i], "distance": float(distance)}
            for i, distance in zip(indexes[0], distances[0]) if 0 <= i < len(self.texts)
        ]
