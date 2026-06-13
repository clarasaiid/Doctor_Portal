---
description: How to run the PaddleOCR Backend and connect it to the Doctor System
---

To run the high-accuracy PaddleOCR backend, follow these steps:

### 1. Install Dependencies
Open a terminal in the `paddle_ocr_backend` directory and run:
```powershell
pip install -r requirements.txt
```

### 2. Start the OCR Server
Run the startup script:
```powershell
python start_server.py
```
> [!NOTE]
> The server will start on **port 8001** to avoid conflict with the main backend.

### 3. Verify Connection
- **Health Check**: Visit `http://localhost:8001/health`
- **Main Backend**: Ensure you have installed `requests` in your main backend environment (`pip install requests`) and then start it as usual.

### 4. Use in AI Assistant
Once both servers are running, the AI Assistant will automatically use PaddleOCR for every new document scan.
