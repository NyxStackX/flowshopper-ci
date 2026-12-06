"""Recommendation API (see CONTRACT.md, section 5).

Run from reco/:  uvicorn src.api:app --port 8000
"""
import time
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field

from src.service import DEFAULT_K, MAX_K, RecommendationService, ServiceError

CONTRACT_VERSION = "0.4.0"

_service = None


@asynccontextmanager
async def lifespan(_app):
    service()  # load the data once, before the first request
    yield


app = FastAPI(title="Flowshopper recommendations", version=CONTRACT_VERSION, lifespan=lifespan)


def service():
    global _service
    if _service is None:
        _service = RecommendationService()
    return _service


def error_body(code, message):
    return {"error": {"code": code, "message": message}}


@app.exception_handler(ServiceError)
async def service_error_handler(_request, error):
    return JSONResponse(status_code=error.status, content=error_body(error.code, error.message))


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_request, error):
    details = "; ".join(
        f"{'.'.join(str(part) for part in item['loc'][1:])}: {item['msg']}" for item in error.errors()
    )
    return JSONResponse(status_code=400, content=error_body("invalid_parameter", details))


@app.middleware("http")
async def response_time(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    response.headers["X-Response-Time-Ms"] = f"{(time.perf_counter() - start) * 1000:.1f}"
    response.headers["X-Contract-Version"] = CONTRACT_VERSION
    return response


# ---------------------------------------------------------------- health

@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse(url="/docs")


@app.get("/health")
def health():
    svc = service()
    return {
        "status": "ok",
        "contract_version": CONTRACT_VERSION,
        "products": len(svc.catalog),
        "villagers": len(svc.villagers),
        "load_seconds": svc.load_seconds,
    }


# ---------------------------------------------------------------- recommendations

@app.get("/v1/recommendations/popular")
def popular(user_id: Optional[str] = None, k: int = Query(DEFAULT_K, ge=1, le=MAX_K)):
    return service().popular_products(user_id, k)


@app.get("/v1/recommendations/usual")
def usual(user_id: str, k: int = Query(DEFAULT_K, ge=1, le=MAX_K)):
    return service().usual_products(user_id, k)


@app.get("/v1/recommendations/buy_again")
def buy_again(user_id: str, k: int = Query(DEFAULT_K, ge=1, le=MAX_K)):
    return service().buy_again_products(user_id, k)


@app.get("/v1/recommendations/similar")
def similar(product_id: str, user_id: Optional[str] = None, k: int = Query(DEFAULT_K, ge=1, le=MAX_K)):
    return service().similar_products(product_id, user_id, k)


@app.get("/v1/recommendations/picked_for_you")
def picked_for_you(user_id: str, k: int = Query(DEFAULT_K, ge=1, le=MAX_K)):
    return service().picked_for_you_products(user_id, k)


@app.get("/v1/recommendations/cold_start")
def cold_start(user_id: str, k: int = Query(DEFAULT_K, ge=1, le=MAX_K)):
    return service().cold_start_products(user_id, k)


# ---------------------------------------------------------------- villagers

class Preferences(BaseModel):
    diets: List[str] = Field(default_factory=list)
    allergens: List[str] = Field(default_factory=list)
    favorite_categories: List[str] = Field(default_factory=list)


class NewVillager(Preferences):
    user_id: str


@app.post("/v1/villagers", status_code=201)
def create_villager(body: NewVillager):
    return service().upsert_villager(body.user_id, body.diets, body.allergens, body.favorite_categories)


@app.put("/v1/villagers/{user_id}/preferences")
def update_preferences(user_id: str, body: Preferences):
    service().villager(user_id)
    return service().upsert_villager(user_id, body.diets, body.allergens, body.favorite_categories)


@app.delete("/v1/villagers/{user_id}")
def erase_villager(user_id: str):
    return service().erase_villager(user_id)


# ---------------------------------------------------------------- stock and events

class StockUpdate(BaseModel):
    product_id: str
    stock: int = Field(ge=0)


@app.post("/v1/stock")
def update_stock(body: StockUpdate):
    return service().update_stock(body.product_id, body.stock)


class EventBatch(BaseModel):
    events: List[dict]


@app.post("/v1/events")
def ingest_events(body: EventBatch):
    return service().ingest_events(body.events)
