.PHONY: dev-backend dev-frontend test test-backend test-frontend docker-up docker-down

dev-backend:
	.venv/bin/uvicorn backend.app.main:app --reload --port 8000

dev-frontend:
	cd frontend && npm run dev

test-backend:
	.venv/bin/pytest -v

test-frontend:
	cd frontend && npm test

test: test-backend test-frontend

docker-up:
	docker compose up --build -d

docker-down:
	docker compose down

