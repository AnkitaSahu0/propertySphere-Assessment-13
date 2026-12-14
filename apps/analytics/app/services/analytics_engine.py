from collections import defaultdict
from app.schemas import (
    ArrearsAgingBuckets,
    PortfolioAnalyticsRequest,
    PortfolioAnalyticsResponse,
    ValuationIndicator,
)


def compute_portfolio_analytics(payload: PortfolioAnalyticsRequest) -> PortfolioAnalyticsResponse:
    total_units = len(payload.units)
    occupied_units = sum(1 for u in payload.units if u.occupancy_status == "occupied")
    vacant_units = sum(1 for u in payload.units if u.occupancy_status == "vacant")
    reserved_units = sum(1 for u in payload.units if u.occupancy_status == "reserved")
    maintenance_units = sum(1 for u in payload.units if u.occupancy_status == "maintenance")

    monthly_potential_rent = round(sum(u.monthly_rent for u in payload.units), 2)
    monthly_occupied_rent = round(
        sum(u.monthly_rent for u in payload.units if u.occupancy_status == "occupied"), 2
    )
    annualized_gross_rent = round(monthly_occupied_rent * 12.0, 2)

    physical_occupancy_pct = (
        round((occupied_units / total_units) * 100.0, 2) if total_units > 0 else 0.0
    )
    economic_occupancy_pct = (
        round((monthly_occupied_rent / monthly_potential_rent) * 100.0, 2)
        if monthly_potential_rent > 0
        else 0.0
    )

    # Maintenance metrics
    total_maintenance_cost = 0.0
    by_category: dict[str, float] = defaultdict(float)
    for item in payload.maintenance_items:
        cost = item.actual_cost if item.actual_cost > 0 else item.estimated_cost
        total_maintenance_cost += cost
        by_category[item.category] += cost

    total_maintenance_cost = round(total_maintenance_cost, 2)
    maintenance_by_category = {k: round(v, 2) for k, v in sorted(by_category.items())}

    annual_potential_rent = monthly_potential_rent * 12.0
    maintenance_to_rent_ratio_pct = (
        round((total_maintenance_cost / annualized_gross_rent) * 100.0, 2)
        if annualized_gross_rent > 0
        else 0.0
    )

    # Arrears & aging buckets
    current_due = 0.0
    d_1_30 = 0.0
    d_31_60 = 0.0
    d_60_plus = 0.0
    total_billed = 0.0

    for r in payload.rent_items:
        total_obligation = r.amount_due + r.late_fee
        total_billed += total_obligation
        unpaid = max(0.0, total_obligation - r.amount_paid)
        if unpaid <= 0 or r.status in ("paid", "waived"):
            continue
        if r.days_overdue == 0:
            current_due += unpaid
        elif r.days_overdue <= 30:
            d_1_30 += unpaid
        elif r.days_overdue <= 60:
            d_31_60 += unpaid
        else:
            d_60_plus += unpaid

    total_arrears = round(d_1_30 + d_31_60 + d_60_plus, 2)
    arrears_ratio_pct = (
        round((total_arrears / total_billed) * 100.0, 2) if total_billed > 0 else 0.0
    )

    arrears = ArrearsAgingBuckets(
        current_due=round(current_due, 2),
        days_1_to_30=round(d_1_30, 2),
        days_31_to_60=round(d_31_60, 2),
        days_60_plus=round(d_60_plus, 2),
        total_arrears=total_arrears,
        arrears_ratio_pct=arrears_ratio_pct,
    )

    # Operating expense & NOI estimation
    base_rent_for_valuation = annualized_gross_rent if annualized_gross_rent > 0 else annual_potential_rent
    operating_expenses = max(base_rent_for_valuation * payload.assumed_opex_ratio, total_maintenance_cost)
    estimated_annual_noi = max(0.0, round(base_rent_for_valuation - operating_expenses, 2))

    # Valuation indicators
    income_cap_val = round(estimated_annual_noi / payload.assumed_cap_rate, 2) if estimated_annual_noi > 0 else 0.0
    grm_val = round(base_rent_for_valuation * payload.assumed_grm, 2) if base_rent_for_valuation > 0 else 0.0
    blended_val = round((income_cap_val * 0.6) + (grm_val * 0.4), 2) if (income_cap_val + grm_val) > 0 else 0.0

    valuation_basis = payload.declared_valuation if payload.declared_valuation > 0 else blended_val
    gross_rental_yield_pct = (
        round((annualized_gross_rent / valuation_basis) * 100.0, 2)
        if valuation_basis > 0
        else 0.0
    )
    net_rental_yield_pct = (
        round((estimated_annual_noi / valuation_basis) * 100.0, 2)
        if valuation_basis > 0
        else 0.0
    )

    valuation = ValuationIndicator(
        income_cap_valuation=income_cap_val,
        grm_valuation=grm_val,
        blended_valuation=blended_val,
        valuation_low=round(blended_val * 0.92, 2),
        valuation_high=round(blended_val * 1.08, 2),
        estimated_annual_noi=estimated_annual_noi,
        assumptions={
            "cap_rate": f"{payload.assumed_cap_rate * 100:.2f}% capitalization rate",
            "opex_ratio": f"{payload.assumed_opex_ratio * 100:.1f}% baseline operating expense ratio (floored by actual maintenance spend)",
            "grm": f"{payload.assumed_grm:.1f}x Gross Rent Multiplier",
            "blending": "60% Income Capitalization + 40% Gross Rent Multiplier, +/- 8% sensitivity band",
        },
    )

    return PortfolioAnalyticsResponse(
        property_count=payload.property_count,
        total_units=total_units,
        occupied_units=occupied_units,
        vacant_units=vacant_units,
        reserved_units=reserved_units,
        maintenance_units=maintenance_units,
        physical_occupancy_pct=physical_occupancy_pct,
        economic_occupancy_pct=economic_occupancy_pct,
        monthly_potential_rent=monthly_potential_rent,
        monthly_occupied_rent=monthly_occupied_rent,
        annualized_gross_rent=annualized_gross_rent,
        gross_rental_yield_pct=gross_rental_yield_pct,
        net_rental_yield_pct=net_rental_yield_pct,
        total_maintenance_cost=total_maintenance_cost,
        maintenance_to_rent_ratio_pct=maintenance_to_rent_ratio_pct,
        maintenance_by_category=maintenance_by_category,
        arrears=arrears,
        valuation=valuation,
    )
