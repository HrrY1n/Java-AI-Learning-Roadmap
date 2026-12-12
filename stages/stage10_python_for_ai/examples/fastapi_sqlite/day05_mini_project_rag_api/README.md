# 用 FastAPI 返回可核对的引用

在本目录使用项目 Python 环境运行 `python main.py`，打开 `http://127.0.0.1:8000/docs`，在 `POST /ask` 中输入 `{"question":"文档如何切分？"}`。响应保留问题、离线摘录和实际命中的原文列表。换成“火星天气”或空白问题，观察空的 `references`。

本课按行检索内置的两段短文，共用 Stage 12 的中英文词项匹配。真实用户文档的上传演示在 `stages/stage12_rag/examples/streamlit_demo/`。
