FROM rust:1.95-bookworm AS build
WORKDIR /src
# Only assets embedded by Rust belong before the compiler layer.
COPY prototype/server/Cargo.toml prototype/server/Cargo.lock ./server/
COPY prototype/server/src/ ./server/src/
COPY prototype/assets/hubs.json prototype/assets/roles.json ./assets/
COPY prototype/agent-manifest.json prototype/build4real.network.json ./
ENV CARGO_INCREMENTAL=0
RUN cargo build --release --manifest-path server/Cargo.toml --locked -j 2

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 postgresql-client ca-certificates libssl3 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /src/server/target/release/build4real /usr/local/bin/build4real
COPY --chown=65534:65534 prototype/ ./
ENV B4R_RENDER=1 PYTHONDONTWRITEBYTECODE=1
EXPOSE 10000
USER 65534:65534
ENTRYPOINT ["python3","render_demo.py"]
