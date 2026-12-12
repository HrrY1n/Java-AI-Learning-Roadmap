"""运行 streamlit run app.py，检索本地文档，并显示可核对的原文。"""

from pathlib import Path
import sys

# 允许从任意工作目录直接运行本课脚本。
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from rag_text import mock_answer, retrieve, split_text
import streamlit as st


def main():
    st.set_page_config(page_title="RAG 论文问答助手", page_icon="📄")
    st.title("RAG 论文问答助手")
    uploaded = st.file_uploader("上传 UTF-8 txt 或 md 文件", type=["txt", "md"])
    question = st.text_input("请输入问题", value="检索模块如何找到相关片段？")
    if uploaded is None:
        paper = Path(__file__).parent / "data" / "sample_paper.txt"
        source_name = paper.name
        text = paper.read_text(encoding="utf-8")
    else:
        source_name = uploaded.name
        try:
            text = uploaded.getvalue().decode("utf-8-sig")
        except UnicodeDecodeError:
            st.error("无法读取文档。请转换为 UTF-8 编码后重新上传。")
            return

    if st.button("生成回答"):
        results = retrieve(question, split_text(text), top_k=3)
        st.subheader("离线摘录")
        st.text(mock_answer(question, results))
        if results:
            st.subheader("引用片段")
        for rank, item in enumerate(results, start=1):
            st.caption(f"[{rank}] {source_name} · 片段 {item['chunk_id']} · 匹配词项 {item['score']}")
            st.text(item["chunk"])


if __name__ == "__main__":
    main()
