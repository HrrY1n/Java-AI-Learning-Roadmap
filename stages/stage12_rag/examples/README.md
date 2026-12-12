# 离线 RAG 参考示例

从仓库根目录用已配置的 Python 环境运行：

```bash
python stages/stage12_rag/examples/minimal_rag/day02_text_splitter/main.py
python stages/stage12_rag/examples/minimal_rag/day06_mini_project_simple_rag_qa/main.py
python stages/stage12_rag/examples/vector_retrieval/day06_mini_project_rag_paper_assistant_core/main.py
python -m streamlit run stages/stage12_rag/examples/streamlit_demo/day05_mini_project_rag_web_demo/app.py
python scripts/test_rag_examples.py
```

可以先问“检索模块如何找到相关片段？”，再试文档外的“火星天气”。成功时，列表中的 `[1]` 就是回答逐字摘录的第一条原文。空查询、空文档和零分查询均无引用。结果只是词项匹配，仍需自己判断片段能否回答问题；示例不会调用付费模型。

- `rag_text.py` 共享中文双字、英文词项和重叠切块实现。切块单位是单个汉字或连续的非空格非汉字文本，保留原文片段的标点与内部空白。`overlap` 必须小于 `chunk_size`。中文双字匹配依赖字面重合，对同义转述和中文单字查询有局限。
- `rag_tfidf.py` 汇总整份文档的 TF-IDF，按余弦相似度返回正分项。重新建库发生异常时，可以继续查询旧索引。
- 可选 FAISS 示例输入的是预先算好的数值向量，返回最近邻及平方 L2 距离。距离的业务阈值由向量模型和样本决定。未安装 FAISS 时，仍可运行所有 TF-IDF 示例。
- `evaluation/` 的引用命中仅检查非空字串。引用文字出现在回答中，仍需核对上下文、原句含义和结论。
