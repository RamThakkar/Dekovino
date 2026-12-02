# syntax=docker/dockerfile:1
#
# Multi-stage build for Dekovino.Api.
# Runtime is Ubuntu Chiseled (distroless): minimal packages, runs as a non-root
# user by default, dramatically smaller attack surface. Build context is the repo
# root (so Directory.*.props / NuGet.config are available for a reproducible restore).
#
# Build:  docker build -f deploy/docker/api.Dockerfile -t dekovino-api .

ARG DOTNET_VERSION=10.0

# ---- restore + publish ----
FROM mcr.microsoft.com/dotnet/sdk:${DOTNET_VERSION} AS build
WORKDIR /src

# Copy only the manifests first for a cached restore layer.
COPY global.json NuGet.config Directory.Build.props Directory.Packages.props ./
COPY src/Backend/ src/Backend/

# Restore the host project (pulls referenced projects transitively).
RUN dotnet restore src/Backend/Hosts/Dekovino.Api/Dekovino.Api.csproj

RUN dotnet publish src/Backend/Hosts/Dekovino.Api/Dekovino.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore \
    -p:UseAppHost=false

# ---- runtime ----
FROM mcr.microsoft.com/dotnet/aspnet:${DOTNET_VERSION}-noble-chiseled AS final
WORKDIR /app

# Chiseled images already run as the non-root "app" user (uid 64198).
COPY --from=build /app/publish .

# Kestrel listens on 8080 (non-privileged) inside the container; the ALB/ECS maps it.
ENV ASPNETCORE_HTTP_PORTS=8080 \
    ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_RUNNING_IN_CONTAINER=true
EXPOSE 8080

ENTRYPOINT ["dotnet", "Dekovino.Api.dll"]
