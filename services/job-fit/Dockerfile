FROM python:3.12-slim
WORKDIR /app
COPY requirements-arm64.lock fetch.py ./
RUN pip install --no-cache-dir -r requirements-arm64.lock && python fetch.py
ARG FIT_RERANKER=off
ENV FIT_RERANKER=${FIT_RERANKER}
COPY fetch_v5.py models-v5.json ./
RUN case "$FIT_RERANKER" in off) ;; tiny|mini) python fetch_v5.py "$FIT_RERANKER" ;; *) exit 1 ;; esac
COPY job_vectors.py reranker.py tiny-ranker.json mini-ranker.json ./
COPY runtime.py skill_model.py skills-v4.safetensors skills-v6.safetensors skills-v8.safetensors api.py pilot.safetensors roles-v2.safetensors roles-v3.safetensors smoke.py ./
COPY screen_queue.py application_fit.py application_models.py fetch_v7.py models-v7.json application-v7.safetensors application-v8.safetensors ./
RUN python smoke.py
USER 10001
CMD ["uvicorn","api:app","--host","0.0.0.0","--port","8090","--no-access-log"]
