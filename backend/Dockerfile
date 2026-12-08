FROM python:3.12-slim

WORKDIR /workspace

# Install Python dependencies
COPY backend/requirements.txt /workspace/backend/requirements.txt
RUN pip install --no-cache-dir -r /workspace/backend/requirements.txt

# Copy backend, ML pipeline, and datasets structure
COPY backend /workspace/backend
COPY ml /workspace/ml
COPY datasets /workspace/datasets

WORKDIR /workspace/backend

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
