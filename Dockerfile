FROM python:3.11-slim

WORKDIR /app
ENV PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=8080 \
    TZ=America/Sao_Paulo

COPY db.py seed.py server.py ./
COPY public ./public

RUN mkdir -p /app/storage/uploads

EXPOSE 8080
CMD ["python3", "server.py"]
