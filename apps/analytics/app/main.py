import logging
import time
import uuid
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from app.schemas import (
    DistanceRequest,
    DistanceResponse,
    GeoSearchRequest,
    GeoSearchResponse,
    PortfolioAnalyticsRequest,
    PortfolioAnalyticsResponse,
)
from app.services.analytics_engine import compute_portfolio_analytics
from app.services.geospatial_engine import haversine_km, search_properties_geo

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("propertysphere.analytics")

app = FastAPI(
    title="PropertySphere Analytics & Geospatial Engine",
    version="1.0.0",
    description="Bounded Python microservice for portfolio financial indicators, arrears aging, valuation bands, and geospatial search.",
)

METRICS = {"requests_total": 0, "analytics_runs": 0, "geo_searches": 0}


@app.middleware("http")
async def request_context_middleware(request: Request, call_next):
    request_id = request.headers.get("x-request-id", str(uuid.uuid4()))
    start = time.perf_counter()
    METRICS["requests_total"] += 1
    try:
        response = await call_next(request)
    except Exception:
        logger.exception("Unhandled error for request_id=%s path=%s", request_id, request.url.path)
        return JSONResponse(
            status_code=500,
            content={"error": "Internal analytics processing error", "requestId": request_id},
        )
    elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
    response.headers["X-Request-Id"] = request_id
    response.headers["X-Process-Time-Ms"] = str(elapsed_ms)
    return response


@app.get("/health")
def health():
    return {"status": "ok", "service": "propertysphere-analytics"}


@app.get("/ready")
def ready():
    return {"status": "ready", "service": "propertysphere-analytics"}


@app.get("/metrics")
def metrics():
    return METRICS


@app.post("/api/v1/analytics/portfolio", response_model=PortfolioAnalyticsResponse)
def analyze_portfolio(payload: PortfolioAnalyticsRequest):
    METRICS["analytics_runs"] += 1
    return compute_portfolio_analytics(payload)


@app.post("/api/v1/geo/search", response_model=GeoSearchResponse)
def geo_search(payload: GeoSearchRequest):
    METRICS["geo_searches"] += 1
    try:
        return search_properties_geo(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/geo/distance", response_model=DistanceResponse)
def geo_distance(payload: DistanceRequest):
    dist = haversine_km(payload.lat1, payload.lon1, payload.lat2, payload.lon2)
    return DistanceResponse(
        distance_km=dist,
        method="Haversine great-circle approximation (R=6371.0088 km)",
    )
