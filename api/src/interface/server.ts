import "./load-env";
import { createApp } from "./http/app";
import { buildContainer } from "./container";
import { buildProductionPorts } from "./composition";
import { loadConfig } from "./config";

const config = loadConfig(process.env);
const { ports, close } = buildProductionPorts(config);
const app = createApp({
  container: buildContainer(ports),
  tokens: ports.tokens,
  adminAllowedOrigins: config.ADMIN_ALLOWED_ORIGINS,
});

const server = app.listen(config.PORT, () => {
  console.log(`API listening on port ${config.PORT}`);
});

// Hosts stop the process with SIGTERM on every deploy: finish the current requests first.
const shutdown = () => {
  server.close(() => {
    void close().finally(() => process.exit(0));
  });
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
