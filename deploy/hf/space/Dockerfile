FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends postgresql redis-server git \
    && rm -rf /var/lib/apt/lists/*
RUN useradd -m -u 1000 user
WORKDIR /app
# Pulls the code from GitHub at build time. Rebuild the Space to pick up new commits.
RUN git clone --depth 1 https://github.com/Anmol170405/Propagate..git /app && chown -R user:user /app
RUN pip install --no-cache-dir torch==2.13.0 --extra-index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r backend/requirements.txt
USER user
ENV ENVIRONMENT=production HOME=/home/user PORT=7860
EXPOSE 7860
CMD ["bash", "/app/deploy/hf/start.sh"]
