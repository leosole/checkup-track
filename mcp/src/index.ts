#!/usr/bin/env node
/**
 * stdio entry point. stdout belongs to JSON-RPC, so every message goes to
 * stderr. Tokens and health data are never logged.
 */

import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { createServer } from "./server.js";

const handle = serveStdio(() => createServer());

function shutdown(): void {
  const close = (handle as { close?: () => unknown } | undefined)?.close;
  void Promise.resolve(typeof close === "function" ? close.call(handle) : undefined).finally(() =>
    process.exit(0),
  );
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
process.on("uncaughtException", (error) => {
  console.error("[checkuptrack-mcp]", error);
});
process.on("unhandledRejection", (error) => {
  console.error("[checkuptrack-mcp]", error);
});
