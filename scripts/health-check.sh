#!/bin/bash
set -e

# Configuration
APP_PORT=${APP_PORT:-4000}
NEO4J_PORT=${NEO4J_BOLT_PORT:-7687}
NEO4J_HTTP_PORT=${NEO4J_HTTP_PORT:-7474}

echo "🔍 TheBrain GraphQL Gateway Health Check"
echo "========================================"

# Function to check if a port is open
check_port() {
    local host=$1
    local port=$2
    local service=$3
    
    if nc -z "$host" "$port" 2>/dev/null; then
        echo "✅ $service (port $port): Available"
        return 0
    else
        echo "❌ $service (port $port): Not available"
        return 1
    fi
}

# Function to check HTTP endpoint
check_http() {
    local url=$1
    local service=$2
    local expected_status=${3:-200}
    
    local response=$(curl -s -o /dev/null -w "%{http_code}" "$url" 2>/dev/null || echo "000")
    
    if [ "$response" = "$expected_status" ]; then
        echo "✅ $service: HTTP $response"
        return 0
    else
        echo "❌ $service: HTTP $response (expected $expected_status)"
        return 1
    fi
}

# Function to check service with detailed response
check_service() {
    local url=$1
    local service=$2
    
    echo ""
    echo "🔍 Checking $service..."
    echo "URL: $url"
    
    local response=$(curl -s "$url" 2>/dev/null || echo '{"error":"Connection failed"}')
    echo "Response: $response"
    
    if echo "$response" | grep -q '"status":"healthy"' || echo "$response" | grep -q '"name":"'; then
        echo "✅ $service: OK"
        return 0
    else
        echo "❌ $service: Error or unexpected response"
        return 1
    fi
}

# Check Docker containers
echo ""
echo "🐳 Checking Docker containers..."
if command -v docker-compose &> /dev/null; then
    docker-compose ps
else
    echo "⚠️  Docker Compose not available"
fi

echo ""

# Check ports
echo "🌐 Checking network connectivity..."
check_port "localhost" "$APP_PORT" "Application Server"
check_port "localhost" "$NEO4J_PORT" "Neo4j Bolt"
check_port "localhost" "$NEO4J_HTTP_PORT" "Neo4j HTTP"

echo ""

# Check HTTP endpoints
echo "🔗 Checking HTTP endpoints..."
check_http "http://localhost:$APP_PORT/health" "Health Check"
check_http "http://localhost:$APP_PORT/" "Root Endpoint"

# Check specific services with detailed output
check_service "http://localhost:$APP_PORT/health" "Application Health"
check_service "http://localhost:$APP_PORT/" "API Information"

echo ""

# Check Neo4j browser
echo "🔍 Checking Neo4j Browser..."
if check_http "http://localhost:$NEO4J_HTTP_PORT" "Neo4j Browser"; then
    echo "   Access at: http://localhost:$NEO4J_HTTP_PORT"
fi

echo ""

# Check GraphQL endpoint
echo "🔍 Checking GraphQL endpoint..."
GRAPHQL_QUERY='{"query":"{ __schema { queryType { name } } }"}'
GRAPHQL_RESPONSE=$(curl -s -X POST \
    -H "Content-Type: application/json" \
    -d "$GRAPHQL_QUERY" \
    "http://localhost:$APP_PORT/graphql" 2>/dev/null || echo '{"error":"Connection failed"}')

if echo "$GRAPHQL_RESPONSE" | grep -q '"queryType"'; then
    echo "✅ GraphQL: Schema introspection successful"
    echo "   Playground: http://localhost:$APP_PORT/graphql"
else
    echo "❌ GraphQL: Schema introspection failed"
    echo "   Response: $GRAPHQL_RESPONSE"
fi

echo ""

# Check SPARQL endpoint
echo "🔍 Checking SPARQL endpoint..."
SPARQL_QUERY="SELECT * WHERE { ?s ?p ?o } LIMIT 1"
SPARQL_RESPONSE=$(curl -s -X POST \
    -H "Content-Type: application/sparql-query" \
    -d "$SPARQL_QUERY" \
    "http://localhost:$APP_PORT/sparql" 2>/dev/null || echo '{"error":"Connection failed"}')

if echo "$SPARQL_RESPONSE" | grep -q '"head"' || echo "$SPARQL_RESPONSE" | grep -q '"results"'; then
    echo "✅ SPARQL: Query execution successful"
    echo "   Examples: http://localhost:$APP_PORT/sparql/examples"
    echo "   Ontology: http://localhost:$APP_PORT/sparql/ontology"
else
    echo "❌ SPARQL: Query execution failed"
    echo "   Response: $SPARQL_RESPONSE"
fi

echo ""

# System resource usage
echo "💻 System resource usage..."
if command -v docker &> /dev/null; then
    echo "Docker container stats:"
    docker stats --no-stream --format "table {{.Container}}\t{{.CPUPerc}}\t{{.MemUsage}}" $(docker-compose ps -q) 2>/dev/null || echo "   Could not retrieve container stats"
fi

echo ""

# Memory usage
echo "Memory usage:"
if command -v free &> /dev/null; then
    free -h
elif command -v vm_stat &> /dev/null; then
    # macOS
    vm_stat | head -5
else
    echo "   Memory information not available"
fi

echo ""

# Disk usage
echo "Disk usage:"
df -h . 2>/dev/null || echo "   Disk information not available"

echo ""
echo "========================================"
echo "🎉 Health check completed!"
echo ""
echo "📋 Quick commands:"
echo "   View logs:           docker-compose logs -f"
echo "   Restart services:    docker-compose restart"  
echo "   Stop services:       docker-compose down"
echo "   Full backup:         ./scripts/backup.sh"
echo ""

# Exit with error code if any critical service is down
if ! check_port "localhost" "$APP_PORT" "Application" >/dev/null 2>&1; then
    echo "❌ Critical service is down!"
    exit 1
fi

echo "✅ All critical services are running!"