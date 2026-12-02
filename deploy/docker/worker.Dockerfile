# syntax=docker/dockerfile:1
#
# Multi-stage build for Dekovino.Worker (Hangfire background processor).
# Same distroless, non-root runtime as the API. Deployed as its own ECS service.
#
# Build:  docker build -f deploy/docker/worker.Dockerfile -t dekovino-worker .

ARG DOTNET_VERSION=10.0

FROM mcr.microsoft.com/dotnet/sdk:${DOTNET_VERSION} AS build
WORKDIR /src

COPY global.json NuGet.config Directory.Build.props Directory.Packages.props ./
COPY src/Backend/ src/Backend/

RUN dotnet restore src/Backend/Hosts/Dekovino.Worker/Dekovino.Worker.csproj

RUN dotnet publish src/Backend/Hosts/Dekovino.Worker/Dekovino.Worker.csproj \
    -c Release \
    -o /app/publish \
    --no-restore \
    -p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:${DOTNET_VERSION}-noble-chiseled AS final
WORKDIR /app

COPY --from=build /app/publish .

# Port for health checks; the Hangfire dashboard is mapped only in Development.
ENV ASPNETCORE_HTTP_PORTS=8080 \
    ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_RUNNING_IN_CONTAINER=true
EXPOSE 8080

ENTRYPOINT ["dotnet", "Dekovino.Worker.dll"]
