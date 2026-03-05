from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI

from app.routes.chat import router as chat_router

app = FastAPI(title="Reelify Scout AI", version="0.1.0")

app.include_router(chat_router)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "scout-ai-python"}
