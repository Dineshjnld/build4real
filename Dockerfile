FROM rust:1.95-bookworm AS build
WORKDIR /src
COPY prototype/server/ ./server/
COPY prototype/assets/ ./assets/
COPY prototype/agent-manifest.json prototype/build4real.network.json ./
ENV CARGO_PROFILE_DEV_DEBUG=0 CARGO_PROFILE_DEV_INCREMENTAL=false
RUN cargo build --manifest-path server/Cargo.toml --locked -j 2

FROM postgres:17-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates libssl3 && install -d -m 700 -o postgres -g postgres /var/lib/build4real
WORKDIR /app
COPY --from=build /src/server/target/debug/build4real /usr/local/bin/build4real
COPY prototype/ ./
ENV B4R_RENDER=1 LOCALAPPDATA=/var/lib/build4real PYTHONDONTWRITEBYTECODE=1
EXPOSE 10000
ENTRYPOINT ["python3","render_demo.py"]
