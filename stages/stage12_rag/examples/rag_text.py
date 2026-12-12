"""离线 RAG 的文本步骤。引用始终取自输入原文，排名相同时保留文档顺序。"""

import re


# 中文每个汉字作为一个切块单位；英文按空格分隔的词计数。
HAN = r"\u3400-\u4dbf\u4e00-\u9fff"
UNITS = re.compile(rf"[{HAN}]|[^\s{HAN}]+")
WORDS = re.compile(rf"[{HAN}]+|[a-z0-9_]+")
STOP_WORDS = {"a", "an", "and", "are", "do", "does", "how", "in", "is", "of", "the", "to", "what"}


def split_text(text, chunk_size=80, overlap=20):
    if chunk_size <= 0 or not 0 <= overlap < chunk_size:
        raise ValueError("chunk_size 必须为正数，overlap 必须在 0 到 chunk_size - 1 之间。")
    units = list(UNITS.finditer(text))
    chunks = []
    for start in range(0, len(units), chunk_size - overlap):
        end = min(start + chunk_size, len(units))
        # 原文切片保留标点、大小写和内部空白，引用可以直接回到原文核对。
        chunks.append(text[units[start].start():units[end - 1].end()])
        if end == len(units):
            break
    return chunks


def tokenize(text):
    terms = []
    for word in WORDS.findall(text.lower()):
        if word.isascii():
            if word not in STOP_WORDS:
                terms.append(word)
        else:
            # 无空格中文用相邻双字匹配，降低整句话被当成一个词的概率。
            for part in re.split("是什么|什么|如何|怎么|是否|的", word):
                if len(part) == 1:
                    terms.append(part)
                else:
                    terms.extend(part[i:i + 2] for i in range(len(part) - 1))
    return terms


def score(query, chunk):
    return len(set(tokenize(query)) & set(tokenize(chunk)))


def retrieve(query, chunks, top_k=2):
    terms = set(tokenize(query))
    if not terms or top_k <= 0:
        return []
    matches = []
    for index, chunk in enumerate(chunks, start=1):
        common = len(terms.intersection(tokenize(chunk)))
        if common:
            matches.append({"chunk": chunk, "score": common, "chunk_id": index})
    return sorted(matches, key=lambda row: row["score"], reverse=True)[:top_k]


def extract_answer(question, references):
    if not question.strip():
        return "请先输入问题。"
    if not references:
        return "未找到匹配的原文，无法根据当前文档回答。"
    return f"原文摘录 [1]：{references[0]}"


def mock_answer(question, contexts):
    return extract_answer(question, [item["chunk"] for item in contexts])
