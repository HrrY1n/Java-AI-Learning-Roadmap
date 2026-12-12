"""用 TF-IDF + 余弦相似度做离线检索；词项由同一份中英文分词规则产生。"""

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from rag_text import tokenize


class SimpleVectorStore:
    def __init__(self):
        self.texts = []
        self.vectorizer = None
        self.matrix = None

    def add_texts(self, texts):
        """重新建立整份索引；失败时仍可查询上一次成功的文档。"""
        documents = list(texts)
        if not documents or any(not isinstance(text, str) or not text.strip() for text in documents):
            raise ValueError("请提供至少一个非空文本，每条记录都必须为非空字符串。")
        vectorizer = TfidfVectorizer(analyzer=tokenize)
        matrix = vectorizer.fit_transform(documents)
        self.texts, self.vectorizer, self.matrix = documents, vectorizer, matrix

    def search(self, query, top_k=3):
        if self.matrix is None or not query.strip() or top_k <= 0:
            return []
        scores = cosine_similarity(self.vectorizer.transform([query]), self.matrix)[0]
        matches = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)
        return [
            {"text": self.texts[i], "score": float(scores[i]), "chunk_id": i + 1}
            for i in matches[:top_k] if scores[i] > 0
        ]
