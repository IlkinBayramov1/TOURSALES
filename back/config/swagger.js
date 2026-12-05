import crypto from 'crypto';
import swaggerUi from 'swagger-ui-express';
import swaggerJsdoc from 'swagger-jsdoc';
import env from './env.js';

const apiBaseUrl = (env.API_BASE_URL || 'http://localhost:5000').replace(/\/+$/, '');

const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'TOURSALES Enterprise SaaS API Documentation',
      version: '1.0.0',
      description: 'TOURSALES Multi-tenant Travel Ecosystem API (B2B/B2C Enterprise Endpoints)'
    },
    servers: [
      {
        url: `${apiBaseUrl}/api/v1`,
        description: env.NODE_ENV === 'production' ? 'Production API Server' : 'Development API Server'
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      }
    },
    security: [{ bearerAuth: [] }]
  },
  apis: ['./modules/**/*.js', './routes/**/*.js']
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);

const timingSafeStringEqual = (provided, expected) => {
  const bufA = Buffer.from(String(provided), 'utf8');
  const bufB = Buffer.from(String(expected), 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
};

export const setupSwagger = (app) => {
  // Production-da SWAGGER_USER və SWAGGER_PASS konfiqurasiya edilməyibsə /api-docs tamamilə söndürülür
  if (env.NODE_ENV === 'production' && (!env.SWAGGER_USER || !env.SWAGGER_PASS)) {
    return;
  }

  const swaggerAuth = (req, res, next) => {
    if (env.NODE_ENV === 'production') {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Basic ')) {
        res.setHeader('WWW-Authenticate', 'Basic realm="Swagger API Docs"');
        return res.status(401).send('Production-da Swagger sənədləşməsi üçün giriş tələb olunur.');
      }

      try {
        const encoded = authHeader.slice(6).trim();
        const decoded = Buffer.from(encoded, 'base64').toString('utf8');
        const separatorIdx = decoded.indexOf(':');
        if (separatorIdx === -1) {
          res.setHeader('WWW-Authenticate', 'Basic realm="Swagger API Docs"');
          return res.status(401).send('Etibarsız giriş məlumatları.');
        }

        const username = decoded.slice(0, separatorIdx);
        const password = decoded.slice(separatorIdx + 1);

        const isUserValid = timingSafeStringEqual(username, env.SWAGGER_USER);
        const isPassValid = timingSafeStringEqual(password, env.SWAGGER_PASS);

        if (!isUserValid || !isPassValid) {
          res.setHeader('WWW-Authenticate', 'Basic realm="Swagger API Docs"');
          return res.status(401).send('İstifadəçi adı və ya şifrə yanlışdır.');
        }
      } catch {
        res.setHeader('WWW-Authenticate', 'Basic realm="Swagger API Docs"');
        return res.status(401).send('Etibarsız giriş başlığı.');
      }
    }
    next();
  };

  app.use('/api-docs', swaggerAuth, swaggerUi.serve, swaggerUi.setup(swaggerSpec));
};

export default setupSwagger;
