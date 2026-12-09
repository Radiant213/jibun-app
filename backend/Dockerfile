FROM rust:1-bookworm AS builder
WORKDIR /app

COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo "fn main() {}" > src/main.rs && cargo build --release && rm -rf src

COPY src ./src
COPY migrations ./migrations
RUN touch src/main.rs && rm -rf target/release/.fingerprint/jibun-backend-* && cargo build --release

FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates tzdata \
    && rm -rf /var/lib/apt/lists/*

ENV TZ=Asia/Jakarta
WORKDIR /app

COPY --from=builder /app/target/release/jibun-backend /app/jibun-backend
COPY --from=builder /app/migrations /app/migrations

EXPOSE 8080
CMD ["/app/jibun-backend"]
