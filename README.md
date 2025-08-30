# TheBrain GraphQL/SPARQL Gateway

A bilingual query interface for TheBrain's REST API featuring GraphQL and SPARQL endpoints with intelligent Neo4j caching.

## Features

- 🔍 **Dual Query Languages**: GraphQL for developer-friendly queries, SPARQL for semantic web queries
- ⚡ **Intelligent Caching**: Neo4j-based lazy caching with configurable TTL
- 🚀 **High Performance**: Query-driven caching strategy, only stores what you actually use
- 🔒 **Rate Limiting**: Configurable rate limits to protect TheBrain API
- 📊 **Monitoring**: Health checks, metrics, and comprehensive logging
- 🔍 **Fuzzy Search**: Enhanced search combining REST API + cached data fuzzy matching
- 🐳 **Docker Ready**: Complete Docker Compose setup with Neo4j

## Quick Start

### Prerequisites

- Docker and Docker Compose
- TheBrain API key

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd thebrain-graphql-gateway
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your THEBRAIN_API_KEY and other settings
   ```

3. **Start services**
   ```bash
   docker-compose up -d
   ```

4. **Access endpoints**
   - GraphQL Playground: http://localhost:4000/graphql
   - SPARQL Endpoint: http://localhost:4000/sparql  
   - Health Check: http://localhost:4000/health
   - Neo4j Browser: http://localhost:7474

## API Endpoints

### GraphQL Endpoint
- **URL**: `/graphql`
- **Methods**: POST, GET (for queries)
- **Features**: Type-safe queries, schema introspection, GraphQL Playground

#### Example GraphQL Query
```graphql
query GetThoughtHierarchy {
  thought(id: "your-thought-id") {
    name
    tags
    children(limit: 10) {
      name
      notes {
        content
        format
      }
    }
  }
}
```

### SPARQL Endpoint
- **URL**: `/sparql`
- **Methods**: GET, POST
- **Content Types**: `application/sparql-query`, `application/json`, `application/x-www-form-urlencoded`

#### Example SPARQL Query
```sparql
PREFIX brain: <http://thebrain.com/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

SELECT ?thought ?name WHERE {
  ?thought a brain:Thought ;
          rdfs:label ?name ;
          brain:hasTag ?tag .
  FILTER(CONTAINS(LCASE(?name), "ai"))
}
LIMIT 20
```

### Additional Endpoints
- `/health` - Health check and system status
- `/sparql/examples` - SPARQL query examples
- `/sparql/ontology` - RDF ontology definition
- `/sparql/describe?uri=<uri>` - Describe RDF resource
- `/rate-limit` - Rate limit status

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `THEBRAIN_API_KEY` | **Required** - Your TheBrain API key | - |
| `NEO4J_PASSWORD` | Neo4j database password | `changeme` |
| `NEO4J_DATABASE` | Neo4j database name | `thebrain` |
| `CACHE_TTL_THOUGHTS` | Thought cache TTL (ms) | `3600000` (1h) |
| `CACHE_TTL_NOTES` | Note cache TTL (ms) | `1800000` (30m) |
| `RATE_LIMIT_API` | TheBrain API requests/minute | `60` |
| `FUZZY_SEARCH_ENABLED` | Enable fuzzy search on cached data | `true` |

See `.env.example` for complete configuration options.

### Docker Compose Configuration

```yaml
# Modify docker-compose.yml for your needs
services:
  thebrain-gateway:
    environment:
      - THEBRAIN_API_KEY=your_key_here
      - NEO4J_PASSWORD=your_secure_password
  
  neo4j:
    environment:
      - NEO4J_AUTH=neo4j/your_secure_password
```

## Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   GraphQL       │    │   Cache-First   │    │   TheBrain      │
│   SPARQL        │───▶│   Resolver      │───▶│   REST API      │
│   Queries       │    │                 │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                              │
                              ▼
                       ┌─────────────────┐
                       │   Neo4j         │
                       │   Query Cache   │
                       │   + Search      │
                       └─────────────────┘
```

### Caching Strategy

- **Lazy Loading**: Only caches data that's actually queried
- **TTL-Based**: Configurable expiration times by entity type
- **Relationship Caching**: Automatically caches thought relationships
- **Search Indexing**: Full-text search on cached content
- **Background Cleanup**: Automatic cleanup of expired cache entries

## Development

### Local Development

```bash
# Install dependencies
npm install

# Start Neo4j only
docker-compose up -d neo4j

# Run development server
npm run dev

# Run tests
npm test

# Build production
npm run build
```

### Project Structure

```
src/
├── config/          # Environment and database configuration
├── services/        # Business logic (API client, cache, rate limiting)
├── graphql/         # GraphQL schema and resolvers
├── sparql/          # SPARQL engine and RDF mappings
├── models/          # TypeScript type definitions
├── utils/           # Helper functions and utilities
├── server.ts        # Express server setup
└── index.ts         # Application entry point
```

## GraphQL Schema

### Core Types

- **Thought**: Knowledge graph nodes with relationships
- **Note**: Text content associated with thoughts  
- **Attachment**: Files and URLs linked to thoughts
- **SearchResult**: Search results with pagination
- **HealthStatus**: System health and metrics

### Query Capabilities

- Single thought retrieval with nested data
- Thought hierarchy traversal
- Graph relationship queries (children, parents, siblings)
- Full-text and fuzzy search
- Shortest path between thoughts
- Health and cache statistics

## SPARQL Ontology

The system provides a complete RDF ontology for TheBrain data:

### Namespaces
- `brain:` - TheBrain ontology (`http://thebrain.com/ontology#`)
- `rdfs:` - RDF Schema
- `dcterms:` - Dublin Core terms

### Key Classes
- `brain:Thought` - Knowledge graph nodes
- `brain:Note` - Text content
- `brain:Attachment` - File/URL attachments

### Key Properties
- `brain:hasChild` / `brain:hasParent` - Hierarchical relationships
- `brain:hasNote` / `brain:hasAttachment` - Content relationships
- `brain:hasTag` - Tagging
- `rdfs:label` - Primary name/title

## Monitoring & Operations

### Health Monitoring

The `/health` endpoint provides comprehensive system status:

```json
{
  "status": "healthy",
  "services": {
    "neo4j": true,
    "thebrain_api": true
  },
  "cache": {
    "totalNodes": 1234,
    "cacheHitRate": 0.85,
    "lastCached": "2024-01-15T10:30:00Z"
  },
  "uptime": 86400,
  "memory": {
    "used": "512MB",
    "available": "1.5GB"
  }
}
```

### Logging

- Structured JSON logging with correlation IDs
- Request/response logging with performance metrics
- Error tracking with stack traces
- Configurable log levels (error, warn, info, debug)

### Rate Limiting

- Client rate limiting (requests per hour)
- TheBrain API protection (requests per minute)
- Separate limits for GraphQL vs SPARQL
- Rate limit status endpoint

## Performance

- **Cache Hit Rate**: Target >80% for repeated queries
- **Response Time**: <200ms cached, <2s fresh data
- **Memory Usage**: ~2GB total (app + Neo4j)
- **Concurrent Users**: 100+ simultaneous connections

## Security

- API key authentication for TheBrain access
- Input validation and sanitization
- SPARQL query complexity limits
- Request rate limiting
- CORS configuration
- No exposed database credentials

## Troubleshooting

### Common Issues

1. **Connection refused to Neo4j**
   - Check Neo4j container is running: `docker-compose ps`
   - Verify password matches in .env and docker-compose.yml

2. **TheBrain API authentication failed**
   - Verify THEBRAIN_API_KEY is correct
   - Check API key permissions in TheBrain

3. **Rate limit exceeded** 
   - Adjust RATE_LIMIT_API in environment
   - Monitor usage with `/rate-limit` endpoint

4. **Cache not updating**
   - Check cache TTL settings
   - Use GraphQL mutation `refreshCache(thoughtId: "...")`

### Debug Mode

```bash
# Enable debug logging
LOG_LEVEL=debug docker-compose up

# Check container logs  
docker-compose logs -f thebrain-gateway
docker-compose logs -f neo4j
```

## License

MIT License - see [LICENSE](LICENSE) file for details.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## Contributing to Future Development

We welcome contributions in any of these areas:

1. **Feature Requests**: Submit detailed proposals for new capabilities
2. **Performance Improvements**: Optimize existing code and algorithms  
3. **Integration Development**: Build connectors to new systems
4. **Documentation**: Improve guides, tutorials, and examples
5. **Testing**: Add test coverage and quality assurance
6. **Research**: Explore new graph algorithms and AI applications

See our [Contributing Guide](CONTRIBUTING.md) for development setup and guidelines.

## Support

- Create issues on GitHub for bugs/feature requests
- Check logs for detailed error information
- Use health endpoint for system diagnostics
- Join our community discussions for feature planning