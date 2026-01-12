/**
 * GitHub Actions MCP - Tool Registry
 */

import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { ToolHandler } from '../types.js';

import { ghaInitTool, handleGhaInit } from './gha-init.js';
import { ghaAnalyzeTool, handleGhaAnalyze } from './gha-analyze.js';
import { ghaStatusTool, handleGhaStatus } from './gha-status.js';
import { ghaGenerateTool, handleGhaGenerate } from './gha-generate.js';

const toolRegistry = new Map<string, { tool: Tool; handler: ToolHandler }>();

function registerTool(tool: Tool, handler: ToolHandler): void {
  toolRegistry.set(tool.name, { tool, handler });
}

// Register all tools
registerTool(ghaInitTool, handleGhaInit);
registerTool(ghaAnalyzeTool, handleGhaAnalyze);
registerTool(ghaStatusTool, handleGhaStatus);
registerTool(ghaGenerateTool, handleGhaGenerate);

export function getTools(): Tool[] {
  return Array.from(toolRegistry.values()).map(({ tool }) => tool);
}

export function getHandler(name: string): ToolHandler | undefined {
  return toolRegistry.get(name)?.handler;
}
