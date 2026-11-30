# Ollama with the chat + embedding models baked in, for the Azure sidecar.
# Built in ACR: az acr build -r slacrspotlight01 -t ollama-models:v1 -f infra/ollama/Dockerfile .
FROM ollama/ollama:0.6.2

ENV OLLAMA_HOST=0.0.0.0:11434
ENV OLLAMA_KEEP_ALIVE=30m

# Pull models at build time so cold starts never wait on a download.
RUN ollama serve & sleep 6 && \
    ollama pull qwen2.5:1.5b-instruct && \
    ollama pull nomic-embed-text && \
    sleep 1

EXPOSE 11434