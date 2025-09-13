# === Build stage ===
FROM rust:latest AS builder

WORKDIR /usr/src/app

# Install musl for static builds
RUN apt-get update && apt-get install -y musl-tools musl-dev pkg-config && rm -rf /var/lib/apt/lists/*

# Add musl target
RUN rustup target add x86_64-unknown-linux-musl

# Copy Cargo manifests first for caching
COPY Cargo.toml Cargo.lock ./

# Copy source code
COPY src ./src

# Build statically linked binary
RUN cargo build --release --target x86_64-unknown-linux-musl

# === Runtime stage ===
FROM alpine:3.18

WORKDIR /usr/src/app

# Copy statically linked binary
COPY --from=builder /usr/src/app/target/x86_64-unknown-linux-musl/release/maastokartta-ng-backend .

EXPOSE 8080

# Start the backend
CMD ["./maastokartta-ng-backend"]