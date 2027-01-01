// Vercel starts the server from this file. It looks for one that imports
// Express, and running the finished build avoids Vercel's own TypeScript check,
// which rejects how helmet is imported. Everywhere else, use `npm start`.
import "express";
import "./dist/index.js";
