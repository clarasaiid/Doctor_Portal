import uvicorn

if __name__ == "__main__":
    # Keep single-process mode so the app always runs under the same interpreter
    # (prevents mixed venv/system Python workers on Windows).
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=False)
