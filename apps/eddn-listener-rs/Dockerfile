# syntax=docker/dockerfile:1
# Build context must be the repository root.

FROM rust:1.100.1-slim-trixie@sha256:ad7ede69a91f2774ba938f9beeb7971568f056854f269b7be7b27cfb4d72062e AS build
# libzmq is C++ and is built from source
RUN apt-get update && \
    apt-get install -y --no-install-recommends cmake g++ make && \
    rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY apps/eddn-listener-rs/Cargo.toml apps/eddn-listener-rs/Cargo.lock ./
# Build the dependencies in their own layer, so a source change does not rebuild them
RUN mkdir src && echo 'fn main() {}' > src/main.rs && cargo build --release --locked
COPY apps/eddn-listener-rs/src src
RUN touch src/main.rs && cargo build --release --locked

FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979 AS runtime
ENV NODE_ENV=production
RUN apt-get update && \
    apt-get install -y --no-install-recommends ca-certificates libstdc++6 && \
    rm -rf /var/lib/apt/lists/*
COPY --from=build /app/target/release/eddn-listener /usr/local/bin/eddn-listener
USER nobody
CMD ["eddn-listener"]
