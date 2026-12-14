from typing import List, Optional, Dict
from pydantic import BaseModel, Field


class UnitSnapshot(BaseModel):
    unit_id: str
    property_id: str
    monthly_rent: float = Field(gt=0)
    area_sqft: int = Field(gt=0)
    occupancy_status: str = Field(pattern="^(vacant|reserved|occupied|maintenance)$")


class RentItemSnapshot(BaseModel):
    schedule_id: str
    amount_due: float = Field(gt=0)
    amount_paid: float = Field(ge=0)
    late_fee: float = Field(ge=0, default=0.0)
    days_overdue: int = Field(ge=0, default=0)
    status: str


class MaintenanceSnapshot(BaseModel):
    request_id: str
    category: str
    estimated_cost: float = Field(ge=0, default=0.0)
    actual_cost: float = Field(ge=0, default=0.0)
    status: str


class PortfolioAnalyticsRequest(BaseModel):
    property_count: int = Field(ge=0)
    declared_valuation: float = Field(ge=0, default=0.0)
    assumed_cap_rate: float = Field(gt=0.01, le=0.25, default=0.065)
    assumed_opex_ratio: float = Field(ge=0.0, le=0.8, default=0.18)
    assumed_grm: float = Field(gt=1.0, le=40.0, default=16.0)
    units: List[UnitSnapshot] = Field(default_factory=list)
    rent_items: List[RentItemSnapshot] = Field(default_factory=list)
    maintenance_items: List[MaintenanceSnapshot] = Field(default_factory=list)


class ArrearsAgingBuckets(BaseModel):
    current_due: float
    days_1_to_30: float
    days_31_to_60: float
    days_60_plus: float
    total_arrears: float
    arrears_ratio_pct: float


class ValuationIndicator(BaseModel):
    income_cap_valuation: float
    grm_valuation: float
    blended_valuation: float
    valuation_low: float
    valuation_high: float
    estimated_annual_noi: float
    assumptions: Dict[str, str]


class PortfolioAnalyticsResponse(BaseModel):
    property_count: int
    total_units: int
    occupied_units: int
    vacant_units: int
    reserved_units: int
    maintenance_units: int
    physical_occupancy_pct: float
    economic_occupancy_pct: float
    monthly_potential_rent: float
    monthly_occupied_rent: float
    annualized_gross_rent: float
    gross_rental_yield_pct: float
    net_rental_yield_pct: float
    total_maintenance_cost: float
    maintenance_to_rent_ratio_pct: float
    maintenance_by_category: Dict[str, float]
    arrears: ArrearsAgingBuckets
    valuation: ValuationIndicator


class GeoPropertyItem(BaseModel):
    listing_id: str
    property_id: str
    unit_id: str
    title: str
    headline: str
    property_type: str
    neighborhood: str
    city: str
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    asking_rent: float = Field(gt=0)
    deposit_amount: float = Field(ge=0, default=0)
    available_from: Optional[str] = None
    unit_number: Optional[str] = None
    bedrooms: int = Field(ge=0)
    bathrooms: float = Field(gt=0, default=2.0)
    area_sqft: int = Field(gt=0)
    furnishing: Optional[str] = None
    occupancy_status: str
    amenities: List[str] = Field(default_factory=list)
    image_urls: List[str] = Field(default_factory=list)


class GeoSearchRequest(BaseModel):
    origin_lat: float = Field(ge=-90.0, le=90.0)
    origin_lon: float = Field(ge=-180.0, le=180.0)
    radius_km: float = Field(gt=0.0, le=500.0, default=15.0)
    city: Optional[str] = None
    property_type: Optional[str] = None
    min_rent: Optional[float] = Field(ge=0, default=None)
    max_rent: Optional[float] = Field(gt=0, default=None)
    min_bedrooms: Optional[int] = Field(ge=0, default=None)
    required_amenities: List[str] = Field(default_factory=list)
    only_vacant: bool = True
    items: List[GeoPropertyItem] = Field(default_factory=list)


class GeoSearchHit(GeoPropertyItem):
    distance_km: float
    rent_per_sqft: float


class AreaAnalyticsBucket(BaseModel):
    neighborhood: str
    city: str
    listing_count: int
    vacant_count: int
    avg_rent: float
    median_rent_per_sqft: float
    avg_distance_km: float


class GeoSearchResponse(BaseModel):
    total_matched: int
    approximation_method: str
    hits: List[GeoSearchHit]
    area_analytics: List[AreaAnalyticsBucket]


class DistanceRequest(BaseModel):
    lat1: float = Field(ge=-90.0, le=90.0)
    lon1: float = Field(ge=-180.0, le=180.0)
    lat2: float = Field(ge=-90.0, le=90.0)
    lon2: float = Field(ge=-180.0, le=180.0)


class DistanceResponse(BaseModel):
    distance_km: float
    method: str
