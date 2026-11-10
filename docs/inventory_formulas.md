# Inventory Optimization Formulas

IntelliForecast computes replenishment policies per SKU.

## Safety Stock
`SS = Z * sigma_d * sqrt(lead_time_days)` where `Z` maps to target service level.

## Reorder Point (ROP)
`ROP = (avg_daily_demand * lead_time_days) + safety_stock`
