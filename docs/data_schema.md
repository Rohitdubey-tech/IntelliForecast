# Standardized Retail Sales Schema

All uploaded CSV/Excel datasets are validated against 9 core columns.

## Required Columns
- `date`: ISO-8601 date (`YYYY-MM-DD`)
- `product_id`: Unique SKU identifier
- `product_name`: Human-readable SKU title
- `category`: Product category grouping
- `store_id`: Store or warehouse identifier
- `units_sold`: Non-negative daily demand count
- `unit_price`: Positive unit selling price
- `inventory_level`: On-hand stock units
- `promotional_flag`: Binary indicator (`0` or `1`)
