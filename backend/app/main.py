from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from playwright.async_api import async_playwright

from app.routers import account, entries, exports, notebooks, pet, stats

STATIC_DIR = Path(__file__).parent / "static"


@asynccontextmanager
async def lifespan(app: FastAPI):
    # PDF 출판(섹션 3)마다 브라우저를 새로 띄우면 느려지므로, 앱 수명 동안 하나만 재사용한다.
    playwright = await async_playwright().start()
    browser = await playwright.chromium.launch()
    app.state.browser = browser
    try:
        yield
    finally:
        await browser.close()
        await playwright.stop()


app = FastAPI(title="실패작 노트 API", version="0.1.0", lifespan=lifespan)

app.include_router(entries.router)
app.include_router(notebooks.router)
app.include_router(exports.router)
app.include_router(stats.router)
app.include_router(account.router)
app.include_router(pet.router)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.middleware("http")
async def no_browser_cache_for_frontend(request, call_next):
    """Cache-Control이 없으면 브라우저가 Last-Modified만으로 며칠씩
    오래된 app.js/index.html을 멋대로 캐싱해버린다. 배포 직후에도
    사용자 화면엔 예전 코드가 보이는 원인이라, 매번 ETag로
    재검증하도록 강제한다."""
    response = await call_next(request)
    if request.url.path == "/" or request.url.path.startswith("/static/"):
        response.headers["Cache-Control"] = "no-cache"
    return response


@app.get("/health")
async def health_check() -> dict:
    return {"status": "ok"}


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")
