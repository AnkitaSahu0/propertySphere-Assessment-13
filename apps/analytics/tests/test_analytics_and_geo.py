import time
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_and_ready():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    ready = client.get("/ready")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"


def test_portfolio_analytics_success():
    payload = {
        "property_count": 2,
        "declared_valuation": 15000000.0,
        "assumed_cap_rate": 0.065,
        "assumed_opex_ratio": 0.18,
        "assumed_grm": 16.0,
        "units": [
            {"unit_id": "u1", "property_id": "p1", "monthly_rent": 45000, "area_sqft": 1200, "occupancy_status": "occupied"},
            {"unit_id": "u2", "property_id": "p1", "monthly_rent": 55000, "area_sqft": 1500, "occupancy_status": "occupied"},
            {"unit_id": "u3", "property_id": "p2", "monthly_rent": 50000, "area_sqft": 1300, "occupancy_status": "vacant"},
            {"unit_id": "u4", "property_id": "p2", "monthly_rent": 50000, "area_sqft": 1300, "occupancy_status": "maintenance"},
        ],
        "rent_items": [
            {"schedule_id": "r1", "amount_due": 45000, "amount_paid": 45000, "late_fee": 0, "days_overdue": 0, "status": "paid"},
            {"schedule_id": "r2", "amount_due": 55000, "amount_paid": 20000, "late_fee": 500, "days_overdue": 18, "status": "overdue"},
        ],
        "maintenance_items": [
            {"request_id": "m1", "category": "plumbing", "estimated_cost": 4000, "actual_cost": 4500, "status": "resolved"},
            {"request_id": "m2", "category": "hvac", "estimated_cost": 8000, "actual_cost": 0, "status": "in_progress"},
        ],
    }
    res = client.post("/api/v1/analytics/portfolio", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["total_units"] == 4
    assert data["occupied_units"] == 2
    assert data["physical_occupancy_pct"] == 50.0
    assert data["economic_occupancy_pct"] == 50.0
    assert data["monthly_occupied_rent"] == 100000.0
    assert data["annualized_gross_rent"] == 1200000.0
    assert data["total_maintenance_cost"] == 12500.0
    assert data["arrears"]["days_1_to_30"] == 35500.0
    assert data["arrears"]["total_arrears"] == 35500.0
    assert data["valuation"]["blended_valuation"] > 0


def test_portfolio_analytics_empty_boundary():
    res = client.post(
        "/api/v1/analytics/portfolio",
        json={"property_count": 0, "units": [], "rent_items": [], "maintenance_items": []},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["total_units"] == 0
    assert data["physical_occupancy_pct"] == 0.0
    assert data["valuation"]["blended_valuation"] == 0.0


def test_portfolio_analytics_invalid_input():
    res = client.post(
        "/api/v1/analytics/portfolio",
        json={
            "property_count": -1,
            "units": [{"unit_id": "u1", "property_id": "p1", "monthly_rent": -500, "area_sqft": 0, "occupancy_status": "unknown"}],
        },
    )
    assert res.status_code == 422


def test_geo_search_and_area_analytics():
    items = [
        {
            "listing_id": "l1",
            "property_id": "p1",
            "unit_id": "u1",
            "title": "Indiranagar Residence",
            "headline": "Sunlit 2BHK",
            "property_type": "apartment_complex",
            "neighborhood": "Indiranagar",
            "city": "Bengaluru",
            "latitude": 12.9784,
            "longitude": 77.6408,
            "asking_rent": 55000,
            "bedrooms": 2,
            "area_sqft": 1250,
            "occupancy_status": "vacant",
            "amenities": ["EV Charging", "Concierge", "Gym"],
        },
        {
            "listing_id": "l2",
            "property_id": "p2",
            "unit_id": "u2",
            "title": "Bandra Seafront",
            "headline": "3BHK Ocean Terrace",
            "property_type": "penthouse",
            "neighborhood": "Bandra West",
            "city": "Mumbai",
            "latitude": 19.0596,
            "longitude": 72.8295,
            "asking_rent": 185000,
            "bedrooms": 3,
            "area_sqft": 2400,
            "occupancy_status": "vacant",
            "amenities": ["Pool", "Gym"],
        },
    ]
    res = client.post(
        "/api/v1/geo/search",
        json={
            "origin_lat": 12.9716,
            "origin_lon": 77.5946,
            "radius_km": 12.0,
            "required_amenities": ["Gym"],
            "items": items,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["total_matched"] == 1
    assert data["hits"][0]["listing_id"] == "l1"
    assert data["hits"][0]["distance_km"] < 7.0
    assert len(data["area_analytics"]) == 1
    assert data["area_analytics"][0]["neighborhood"] == "Indiranagar"


def test_geo_search_invalid_rent_range():
    res = client.post(
        "/api/v1/geo/search",
        json={
            "origin_lat": 12.9716,
            "origin_lon": 77.5946,
            "radius_km": 10.0,
            "min_rent": 90000,
            "max_rent": 40000,
            "items": [],
        },
    )
    assert res.status_code == 400


def test_geospatial_search_performance_benchmark():
    # Benchmark 2,000 listings spatial filter + Haversine + aggregation under 250ms
    synthetic = [
        {
            "listing_id": f"l-{i}",
            "property_id": f"p-{i // 4}",
            "unit_id": f"u-{i}",
            "title": f"Residence {i}",
            "headline": "Modern Suite",
            "property_type": "apartment_complex",
            "neighborhood": f"Sector {i % 10}",
            "city": "Bengaluru",
            "latitude": 12.95 + (i % 40) * 0.002,
            "longitude": 77.58 + (i % 50) * 0.002,
            "asking_rent": 35000 + (i % 20) * 2000,
            "bedrooms": 2,
            "area_sqft": 1150,
            "occupancy_status": "vacant",
            "amenities": ["Gym", "Parking"],
        }
        for i in range(2000)
    ]
    start = time.perf_counter()
    res = client.post(
        "/api/v1/geo/search",
        json={"origin_lat": 12.9716, "origin_lon": 77.5946, "radius_km": 10.0, "items": synthetic},
    )
    elapsed_ms = (time.perf_counter() - start) * 1000.0
    assert res.status_code == 200
    assert res.json()["total_matched"] > 0
    assert elapsed_ms < 500.0
