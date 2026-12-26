-- Enable pgvector extension.
-- Tables and indexes are created by the application on startup
-- (see initializeDb in src/infra/postgres.repository.ts).
CREATE EXTENSION IF NOT EXISTS vector;
