/**
 * GitHub Actions MCP Server
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import * as fs from 'fs';
import * as path from 'path';
import {
  ToolContext,
  ToolResponse,
  GHActionsConfig,
  GHActionsState,
  CONFIG_DIR,
  CONFIG_FILE,
  STATE_FILE,
} from './types.js';
import { getTools, getHandler } from './tools/index.js';

export class GitHubActionsMCPServer {
  private server: Server;
  private projectPath: string;

  constructor(projectPath: string) {
    this.projectPath = path.resolve(projectPath);
    this.server = new Server(
      {
        name: 'github-actions-mcp',
        version: '0.1.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupHandlers();
  }

  private setupHandlers(): void {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: getTools(),
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      const handler = getHandler(name);

      if (!handler) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                success: false,
                message: `Unknown tool: ${name}`,
              }),
            },
          ],
        };
      }

      const context = this.createContext();
      const result: ToolResponse = await handler(args || {}, context);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    });
  }

  private createContext(): ToolContext {
    const configRoot = path.join(this.projectPath, CONFIG_DIR);
    const config = this.loadConfig();
    const state = this.loadState();

    return {
      projectPath: this.projectPath,
      configRoot,
      config,
      state,
    };
  }

  private loadConfig(): GHActionsConfig | null {
    const configPath = path.join(this.projectPath, CONFIG_DIR, CONFIG_FILE);

    if (!fs.existsSync(configPath)) {
      return null;
    }

    try {
      const content = fs.readFileSync(configPath, 'utf-8');
      return JSON.parse(content) as GHActionsConfig;
    } catch {
      return null;
    }
  }

  private loadState(): GHActionsState | null {
    const statePath = path.join(this.projectPath, CONFIG_DIR, STATE_FILE);

    if (!fs.existsSync(statePath)) {
      return null;
    }

    try {
      const content = fs.readFileSync(statePath, 'utf-8');
      return JSON.parse(content) as GHActionsState;
    } catch {
      return null;
    }
  }

  async run(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error(`GitHub Actions MCP Server running for: ${this.projectPath}`);
  }
}
