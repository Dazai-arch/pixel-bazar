# Jenkins with the tools the pipeline needs: docker CLI, kubectl, kind, Node 20.
FROM jenkins/jenkins:lts-jdk17
USER root

RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates gnupg \
 && rm -rf /var/lib/apt/lists/*

# Node 20
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
 && apt-get install -y nodejs && rm -rf /var/lib/apt/lists/*

# docker CLI (talks to the host Docker through the mounted socket), kubectl, kind
RUN set -eux; \
    ARCH="$(dpkg --print-architecture)"; \
    case "$ARCH" in amd64) DARCH=x86_64;; arm64) DARCH=aarch64;; esac; \
    curl -fsSL "https://download.docker.com/linux/static/stable/${DARCH}/docker-27.3.1.tgz" | tar xz --strip-components=1 -C /usr/local/bin docker/docker; \
    curl -fsSL -o /usr/local/bin/kubectl "https://dl.k8s.io/release/v1.31.0/bin/linux/${ARCH}/kubectl"; \
    curl -fsSL -o /usr/local/bin/kind "https://github.com/kubernetes-sigs/kind/releases/download/v0.24.0/kind-linux-${ARCH}"; \
    chmod +x /usr/local/bin/kubectl /usr/local/bin/kind; \
    docker --version; kubectl version --client; kind --version

# Runs as root so it can use the Docker socket (fine for a local lab).
USER root
