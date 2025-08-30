# Quick Start Guide

Get your TheBrain GraphQL/SPARQL Gateway running in 5 minutes!

## Prerequisites

- Docker and Docker Compose installed
- TheBrain API key ([Get one here](https://www.thebrain.com/api))

## Installation

### 1. Setup Environment

```bash
# Clone the repository
git clone <repository-url>
cd thebrain-graphql-gateway

# Run setup script
./scripts/setup.sh
```

The setup script will:
- Create `.env` file from template
- Pull Docker images
- Build the application
- Start all services
- Wait for services to be ready

### 2. Configure API Key

Edit the `.env` file:

```bash
# Required
THEBRAIN_API_KEY=your_api_key_here

# Recommended (change default password)
NEO4J_PASSWORD=your_secure_password
```

### 3. Start Services

```bash
docker-compose up -d
```

## Access Your Gateway

### GraphQL Interface
- **Playground**: http://localhost:4000/graphql
- **Query endpoint**: POST to http://localhost:4000/graphql

### SPARQL Interface  
- **Query endpoint**: http://localhost:4000/sparql
- **Examples**: http://localhost:4000/sparql/examples
- **Ontology**: http://localhost:4000/sparql/ontology

### System Monitoring
- **Health check**: http://localhost:4000/health
- **Neo4j browser**: http://localhost:7474

## First Queries

### GraphQL Query Example

```graphql
# Get your first thought
query {
  thoughts(brainId: "your-brain-id", limit: 5) {
    id
    name
    tags
    children(limit: 3) {
      name
    }
  }
}
```

### SPARQL Query Example

```sparql
PREFIX brain: <http://thebrain.com/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

SELECT ?thought ?name WHERE {
  ?thought a brain:Thought ;
          rdfs:label ?name .
}
LIMIT 10
```

## Test Your Setup

```bash
# Check all services are healthy
./scripts/health-check.sh

# View real-time logs
docker-compose logs -f

# Check specific service
docker-compose logs thebrain-gateway
```

## Common Commands

```bash
# Stop all services
docker-compose down

# Restart a service
docker-compose restart thebrain-gateway

# View service status
docker-compose ps

# Update and restart
git pull
docker-compose build
docker-compose up -d

# Backup your cache
./scripts/backup.sh
```

## Troubleshooting

### Service Won't Start?

1. **Check logs**: `docker-compose logs [service-name]`
2. **Verify environment**: Ensure `.env` has correct API key
3. **Check ports**: Make sure ports 4000, 7474, 7687 are available
4. **Reset everything**: `docker-compose down -v && docker-compose up -d`

### API Connection Issues?

1. **Test API key**: Visit https://api.bra.in with your key
2. **Check rate limits**: Visit http://localhost:4000/rate-limit
3. **Verify brain ID**: Use correct brain ID in queries

### Performance Issues?

1. **Monitor resources**: `docker stats`
2. **Check cache hit rate**: Visit http://localhost:4000/health
3. **Adjust cache TTL**: Edit cache settings in `.env`

## Next Steps

- 📖 Read the full [README](README.md) for detailed configuration
- 🎯 Try the [SPARQL examples](http://localhost:4000/sparql/examples)
- 🔍 Explore your data in [GraphQL Playground](http://localhost:4000/graphql)
- 📊 Monitor performance with [health checks](http://localhost:4000/health)

## Get Help

- 🐛 [Report issues on GitHub](https://github.com/your-repo/issues)
- 📚 Check the complete documentation in README.md
- 🔧 Run health check: `./scripts/health-check.sh`

Happy querying! 🚀