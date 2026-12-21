-- Extensions used by KjeveHelse (full-text search, fuzzy suggestions, case-insensitive email).
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;
