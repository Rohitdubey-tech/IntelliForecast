# Security & Authentication

Authentication uses bcrypt password hashing and HS256 JWT tokens.

## Production Recommendations
Rotate `SECRET_KEY` via environment variables and enable HTTPS via ALB.
