#!/usr/bin/env node

/**
 * GitHub Actions MCP - CLI Entry Point
 */

import { GitHubActionsMCPServer } from './server.js';

async function main(): Promise<void> {
  const projectPath = process.argv[2] || process.cwd();

  const server = new GitHubActionsMCPServer(projectPath);
  await server.run();
}

main().catch((error) => {
  console.error('Failed to start GitHub Actions MCP server:', error);
  process.exit(1);
});
