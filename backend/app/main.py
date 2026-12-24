from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import auth, project, note, vault, credential

from app.core.config import settings

app = FastAPI(title="InternDev API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(project.router)
app.include_router(note.router)
app.include_router(vault.router)
app.include_router(credential.router)

@app.get("/health", tags=["system"])
def health() -> dict[str, str]:
    return {"status": "ok"}
