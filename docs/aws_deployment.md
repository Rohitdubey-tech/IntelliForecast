# AWS Production Deployment Guide

1. **Container Registry (Amazon ECR)**:
   Build and push both `Dockerfile` (FastAPI backend) and `frontend/Dockerfile` (Nginx + React bundle) to ECR repositories.
2. **Compute (Amazon ECS Fargate)**:
   Run `backend` (port `8000`) and `frontend` (port `80`) behind an **Application Load Balancer (ALB)** with `/api/*` and `/docs` routed to the backend target group.
3. **Database (Amazon RDS PostgreSQL 16)**:
   Set `DATABASE_URL=postgresql+psycopg2://<user>:<pass>@<rds-endpoint>:5432/intelliforecast` in ECS task secrets (AWS Secrets Manager).
4. **Artifact & MLflow Storage (Amazon EFS / S3)**:
   Mount an EFS volume to `/app/data` for persistent `joblib` model bundles and configure `MLFLOW_TRACKING_URI` to a managed MLflow tracking server backed by RDS + S3.

