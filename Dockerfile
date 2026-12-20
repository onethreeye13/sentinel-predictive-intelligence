FROM node:24-bookworm-slim AS ui
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci --no-audit
COPY web/ ./
RUN npm run build

FROM python:3.12-slim-bookworm
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu && pip install --no-cache-dir -r requirements.txt
COPY sentinel sentinel
COPY configs configs
COPY results results
COPY --from=ui /app/web/dist/ web/dist/
RUN useradd -m researcher && mkdir data runs && chown researcher data runs
USER researcher
EXPOSE 8000
CMD ["python","-m","uvicorn","sentinel.api:app","--host","0.0.0.0","--port","8000"]
