const winston = require('winston');
const LokiTransport = require('winston-loki');

const transports = [
  new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.timestamp(),
      winston.format.printf(({ level, message, timestamp, ...meta }) => {
        const metaStr = Object.keys(meta).length ? JSON.stringify(meta) : '';
        return `${timestamp} [${level}] ${typeof message === 'object' ? JSON.stringify(message) : message} ${metaStr}`;
      })
    ),
  }),
];

if (process.env.LOKI_URL) {
  transports.push(new LokiTransport({
    host: process.env.LOKI_URL,
    labels: { app: 'botforge-api', env: process.env.NODE_ENV || 'production' },
    json: true,
    batching: true,
    interval: 5,
  }));
}

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.json(),
  transports,
});

// Bot-specific logger (each bot gets a labeled sub-logger)
const botLogger = (botId, userId) => logger.child({ botId, userId, source: 'bot' });

module.exports = { logger, botLogger };
