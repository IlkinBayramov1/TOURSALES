import env from '../config/env.js';

export const errorHandler = (err, req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let isOperational = Boolean(err.isOperational);
  let rawMessage = err.message || 'Daxili server xətası baş verdi.';

  if (err.name === 'MulterError') {
    statusCode = 400;
    isOperational = true;
    if (err.code === 'LIMIT_FILE_SIZE') {
      rawMessage = 'Fayl ölçüsü icazə verilən maksimum həddi aşır.';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      rawMessage = 'Gözlənilməyən fayl sahəsi göndərildi.';
    }
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    isOperational = true;
    rawMessage = 'Sorğu gövdəsi etibarsız JSON formatındadır.';
  }

  const status = err.status || (`${statusCode}`.startsWith('4') ? 'fail' : 'error');

  if (statusCode >= 500) {
    console.error(`[Server Error ${statusCode}] ${req.method} ${req.originalUrl}:`, {
      correlationId: req.correlationId,
      message: rawMessage,
      stack: err.stack
    });
  } else {
    console.warn(`[Client Notice ${statusCode}] ${req.method} ${req.originalUrl}: ${rawMessage}`);
  }

  const publicMessage =
    env.NODE_ENV === 'production' && statusCode >= 500 && !isOperational
      ? 'Daxili server xətası baş verdi.'
      : rawMessage;

  return res.status(statusCode).json({
    status,
    msg: publicMessage,
    message: publicMessage,
    ...(env.NODE_ENV === 'development' && statusCode >= 500 ? { stack: err.stack } : {})
  });
};

export default errorHandler;
