import math
from collections import defaultdict
from statistics import median
from typing import List, Tuple
from app.schemas import (
    AreaAnalyticsBucket,
    GeoSearchHit,
    GeoSearchRequest,
    GeoSearchResponse,
)

EARTH_RADIUS_KM = 6371.0088


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return round(EARTH_RADIUS_KM * c, 3)


def bounding_box(lat: float, lon: float, radius_km: float) -> Tuple[float, float, float, float]:
    lat_delta = math.degrees(radius_km / EARTH_RADIUS_KM)
    cos_lat = max(0.01, abs(math.cos(math.radians(lat))))
    lon_delta = math.degrees(radius_km / (EARTH_RADIUS_KM * cos_lat))
    return (lat - lat_delta, lat + lat_delta, lon - lon_delta, lon + lon_delta)


def search_properties_geo(request: GeoSearchRequest) -> GeoSearchResponse:
    if request.min_rent is not None and request.max_rent is not None:
        if request.min_rent > request.max_rent:
            raise ValueError("min_rent cannot exceed max_rent")

    min_lat, max_lat, min_lon, max_lon = bounding_box(
        request.origin_lat, request.origin_lon, request.radius_km
    )
    req_amenities = {a.strip().lower() for a in request.required_amenities if a.strip()}

    hits: List[GeoSearchHit] = []
    for item in request.items:
        # Fast bounding-box pre-filter before exact Haversine computation
        if not (min_lat <= item.latitude <= max_lat and min_lon <= item.longitude <= max_lon):
            continue
        if request.only_vacant and item.occupancy_status != "vacant":
            continue
        if request.city and item.city.strip().lower() != request.city.strip().lower():
            continue
        if request.property_type and item.property_type != request.property_type:
            continue
        if request.min_rent is not None and item.asking_rent < request.min_rent:
            continue
        if request.max_rent is not None and item.asking_rent > request.max_rent:
            continue
        if request.min_bedrooms is not None and item.bedrooms < request.min_bedrooms:
            continue
        if req_amenities:
            item_amenities = {a.strip().lower() for a in item.amenities}
            if not req_amenities.issubset(item_amenities):
                continue

        dist = haversine_km(
            request.origin_lat, request.origin_lon, item.latitude, item.longitude
        )
        if dist <= request.radius_km:
            rent_per_sqft = round(item.asking_rent / item.area_sqft, 2)
            hits.append(
                GeoSearchHit(
                    **item.model_dump(),
                    distance_km=dist,
                    rent_per_sqft=rent_per_sqft,
                )
            )

    hits.sort(key=lambda h: (h.distance_km, h.asking_rent))

    # Aggregate area analytics per (city, neighborhood)
    grouped: dict[tuple[str, str], list[GeoSearchHit]] = defaultdict(list)
    for h in hits:
        grouped[(h.city, h.neighborhood)].append(h)

    area_analytics: List[AreaAnalyticsBucket] = []
    for (city, neighborhood), bucket in sorted(grouped.items()):
        avg_rent = round(sum(x.asking_rent for x in bucket) / len(bucket), 2)
        med_rps = round(median([x.rent_per_sqft for x in bucket]), 2)
        avg_dist = round(sum(x.distance_km for x in bucket) / len(bucket), 2)
        vacant_count = sum(1 for x in bucket if x.occupancy_status == "vacant")
        area_analytics.append(
            AreaAnalyticsBucket(
                neighborhood=neighborhood,
                city=city,
                listing_count=len(bucket),
                vacant_count=vacant_count,
                avg_rent=avg_rent,
                median_rent_per_sqft=med_rps,
                avg_distance_km=avg_dist,
            )
        )

    return GeoSearchResponse(
        total_matched=len(hits),
        approximation_method="WGS84 spherical bounding-box pre-filter + exact Haversine great-circle distance (R=6371.0088 km)",
        hits=hits,
        area_analytics=area_analytics,
    )
