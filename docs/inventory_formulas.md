# Inventory Optimization Formulas

IntelliForecast computes replenishment policies per SKU.

## Safety Stock
`SS = Z * sigma_d * sqrt(lead_time_days)` where `Z` maps to target service level.

## Reorder Point (ROP)
`ROP = (avg_daily_demand * lead_time_days) + safety_stock`

## Economic Order Quantity (EOQ)
`EOQ = sqrt((2 * annual_demand * ordering_cost) / holding_cost_per_unit)`

## Risk Classification
- **HIGH Stockout**: `current_inventory <= ROP` or `days_remaining <= lead_time`
- **HIGH Overstock**: `days_remaining > 60`
