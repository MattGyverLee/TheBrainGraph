import rateLimit from 'express-rate-limit';
import { Request, Response, NextFunction } from 'express';
import { config } from '../config/environment';
import logger from '../config/logging';

// Create rate limiter for client requests
export const clientRateLimit = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.clientPerHour,
  message: {
    error: 'Too many requests',
    message: `Rate limit exceeded. Maximum ${config.rateLimit.clientPerHour} requests per hour allowed.`,
    retryAfter: Math.ceil(config.rateLimit.windowMs / 1000),
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn('Rate limit exceeded', {
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      path: req.path,
    });
    
    res.status(429).json({
      error: 'Rate limit exceeded',
      message: `Too many requests. Maximum ${config.rateLimit.clientPerHour} requests per hour allowed.`,
      retryAfter: Math.ceil(config.rateLimit.windowMs / 1000),
    });
  },
  skip: (req: Request) => {
    // Skip rate limiting for health checks
    return req.path === config.paths.health;
  },
});

// GraphQL specific rate limiter (more lenient for complex queries)
export const graphqlRateLimit = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: Math.floor(config.rateLimit.clientPerHour * 0.8), // 80% of client limit
  message: {
    error: 'GraphQL rate limit exceeded',
    message: 'Too many GraphQL requests. Please reduce query frequency.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// SPARQL specific rate limiter (more restrictive due to complexity)
export const sparqlRateLimit = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: Math.floor(config.rateLimit.clientPerHour * 0.6), // 60% of client limit
  message: {
    error: 'SPARQL rate limit exceeded', 
    message: 'Too many SPARQL requests. SPARQL queries are more resource intensive.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Custom middleware for request logging and monitoring
export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    const logData = {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      contentLength: res.get('Content-Length'),
    };
    
    if (res.statusCode >= 400) {
      logger.warn('HTTP Request Error', logData);
    } else {
      logger.info('HTTP Request', logData);
    }
  });
  
  next();
};

// Rate limit status endpoint
export const getRateLimitStatus = (req: Request, res: Response) => {
  const store = (clientRateLimit as any).store;
  
  res.json({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.clientPerHour,
    current: store.current || 0,
    remaining: Math.max(0, config.rateLimit.clientPerHour - (store.current || 0)),
    resetTime: new Date(Date.now() + config.rateLimit.windowMs).toISOString(),
  });
};