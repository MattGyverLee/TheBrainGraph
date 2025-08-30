#!/bin/bash
set -e

echo "🚀 Setting up TheBrain GraphQL/SPARQL Gateway..."

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file from template..."
    cp .env.example .env
    echo "⚠️  Please edit .env file with your THEBRAIN_API_KEY and other settings before continuing."
    echo "   Required: THEBRAIN_API_KEY"
    echo "   Recommended: NEO4J_PASSWORD (change from default)"
    read -p "Press Enter to continue after editing .env file..."
fi

# Validate required environment variables
source .env

if [ -z "$THEBRAIN_API_KEY" ] || [ "$THEBRAIN_API_KEY" = "your_api_key_here" ]; then
    echo "❌ THEBRAIN_API_KEY is not set in .env file"
    echo "   Please edit .env and set your TheBrain API key"
    exit 1
fi

# Create logs directory
echo "📁 Creating logs directory..."
mkdir -p logs

# Pull Docker images
echo "⬇️  Pulling Docker images..."
docker-compose pull

# Build application image
echo "🔨 Building application image..."
docker-compose build

# Start services
echo "🚀 Starting services..."
docker-compose up -d

# Wait for Neo4j to be ready
echo "⏳ Waiting for Neo4j to start..."
max_attempts=30
attempt=0

while [ $attempt -lt $max_attempts ]; do
    if docker-compose exec -T neo4j cypher-shell -u "${NEO4J_USERNAME:-neo4j}" -p "${NEO4J_PASSWORD:-changeme}" "MATCH () RETURN count(*) as count" &> /dev/null; then
        echo "✅ Neo4j is ready"
        break
    fi
    
    attempt=$((attempt + 1))
    echo "   Attempt $attempt/$max_attempts - Neo4j not ready yet..."
    sleep 2
done

if [ $attempt -eq $max_attempts ]; then
    echo "❌ Neo4j failed to start within expected time"
    echo "   Check logs: docker-compose logs neo4j"
    exit 1
fi

# Wait for application to be ready
echo "⏳ Waiting for application to start..."
max_attempts=15
attempt=0

while [ $attempt -lt $max_attempts ]; do
    if curl -s "http://localhost:${APP_PORT:-4000}/health" | grep -q '"status":"healthy"'; then
        echo "✅ Application is ready"
        break
    fi
    
    attempt=$((attempt + 1))
    echo "   Attempt $attempt/$max_attempts - Application not ready yet..."
    sleep 2
done

if [ $attempt -eq $max_attempts ]; then
    echo "⚠️  Application may still be starting up"
    echo "   Check logs: docker-compose logs thebrain-gateway"
fi

# Display access information
echo ""
echo "🎉 Setup complete! Your TheBrain GraphQL/SPARQL Gateway is running:"
echo ""
echo "📍 Endpoints:"
echo "   GraphQL Playground: http://localhost:${APP_PORT:-4000}/graphql"
echo "   SPARQL Endpoint:   http://localhost:${APP_PORT:-4000}/sparql"
echo "   Health Check:      http://localhost:${APP_PORT:-4000}/health"
echo "   Neo4j Browser:     http://localhost:${NEO4J_HTTP_PORT:-7474}"
echo ""
echo "📚 Documentation:"
echo "   SPARQL Examples:   http://localhost:${APP_PORT:-4000}/sparql/examples"
echo "   RDF Ontology:      http://localhost:${APP_PORT:-4000}/sparql/ontology"
echo ""
echo "🔧 Management:"
echo "   View logs:         docker-compose logs -f"
echo "   Stop services:     docker-compose down"
echo "   Restart:          docker-compose restart"
echo ""
echo "Happy querying! 🚀"