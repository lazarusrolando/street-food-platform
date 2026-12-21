FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv/api
COPY pyproject.toml ./
COPY app ./app
COPY start-hosted.sh ./
RUN python -m pip install --no-cache-dir . && groupadd -g 10001 api && useradd -u 10001 -g api api
USER 10001:10001
EXPOSE 8080
CMD ["/bin/sh", "/srv/api/start-hosted.sh"]
