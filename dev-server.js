process.env.PORT ||= '3000';
process.env.NODE_ENV ||= 'development';

await import('./server.js');