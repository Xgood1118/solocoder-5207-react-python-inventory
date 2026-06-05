from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from .routers import skus, warehouses, transfers, inventory
from .email_service import check_and_send_warning_email


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Starting inventory management system...")
    yield
    print("Shutting down...")


app = FastAPI(title="库存管理系统", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(skus.router)
app.include_router(warehouses.router)
app.include_router(transfers.router)
app.include_router(inventory.router)


@app.get("/")
async def root():
    return {"message": "Inventory Management System API"}


@app.get("/api/health")
async def health_check():
    return {"status": "healthy"}


@app.post("/api/trigger-warning-email")
async def trigger_warning_email():
    result = await check_and_send_warning_email()
    if result:
        return {"success": True, "email_id": result.id}
    return {"success": True, "message": "No warnings to send"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
