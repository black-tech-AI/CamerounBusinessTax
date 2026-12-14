import { existsSync } from "node:fs";

/** Local development only: reads `api/.env` if it exists. Hosts provide real environment variables. */
if (existsSync(".env")) process.loadEnvFile(".env");
