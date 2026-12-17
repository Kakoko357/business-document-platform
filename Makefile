.PHONY: api-test api-run api-seed web-install web-run

api-test:
	cd apps/api && python -m pytest

api-run:
	cd apps/api && uvicorn app.main:app --reload

web-install:
	cd apps/web && npm install

web-run:
	cd apps/web && npm run dev

api-seed:
	python scripts/seed_demo_data.py

