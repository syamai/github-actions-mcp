/**
 * gha-init - Initialize GitHub Actions configuration
 */

import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import * as fs from 'fs';
import * as path from 'path';
import {
  ToolContext,
  ToolResponse,
  GHActionsConfig,
  GHActionsState,
  CONFIG_FILE,
  STATE_FILE,
  WORKFLOWS_DIR,
  DEFAULT_NODE_VERSION,
  DEFAULT_PYTHON_VERSION,
} from '../types.js';

export const ghaInitTool: Tool = {
  name: 'gha-init',
  description: 'GitHub Actions 설정을 초기화합니다. 프로젝트에 .github-actions-mcp/ 디렉토리를 생성하고 기본 설정 파일을 만듭니다.',
  inputSchema: {
    type: 'object',
    properties: {
      defaultBranch: {
        type: 'string',
        description: '기본 브랜치 이름 (기본값: main)',
        default: 'main',
      },
      force: {
        type: 'boolean',
        description: '기존 설정을 덮어쓸지 여부',
        default: false,
      },
    },
  },
};

export async function handleGhaInit(
  args: Record<string, unknown>,
  context: ToolContext
): Promise<ToolResponse> {
  const { projectPath, configRoot } = context;
  const defaultBranch = (args.defaultBranch as string) || 'main';
  const force = args.force as boolean || false;

  // Check if already initialized
  if (context.config && !force) {
    return {
      success: false,
      message: 'GitHub Actions MCP가 이미 초기화되어 있습니다. force: true로 재초기화할 수 있습니다.',
      data: {
        configPath: configRoot,
        initializedAt: context.config.createdAt,
      },
    };
  }

  // Check if project directory exists
  if (!fs.existsSync(projectPath)) {
    return {
      success: false,
      message: `프로젝트 디렉토리를 찾을 수 없습니다: ${projectPath}`,
    };
  }

  // Create config directory
  if (!fs.existsSync(configRoot)) {
    fs.mkdirSync(configRoot, { recursive: true });
  }

  // Create .github/workflows directory
  const workflowsDir = path.join(projectPath, WORKFLOWS_DIR);
  if (!fs.existsSync(workflowsDir)) {
    fs.mkdirSync(workflowsDir, { recursive: true });
  }

  // Detect project name
  const projectName = detectProjectName(projectPath);

  // Create initial config
  const now = new Date().toISOString();
  const config: GHActionsConfig = {
    version: '1.0.0',
    project: {
      rootPath: projectPath,
      name: projectName,
    },
    analysis: null,
    preferences: {
      defaultBranch,
      nodeVersion: DEFAULT_NODE_VERSION,
      pythonVersion: DEFAULT_PYTHON_VERSION,
      cacheEnabled: true,
      useMatrix: true,
    },
    generatedWorkflows: [],
    createdAt: now,
    lastModified: now,
  };

  // Create initial state
  const state: GHActionsState = {
    version: '1.0.0',
    initialized: true,
    initializedAt: now,
    lastAnalyzedAt: null,
    generationHistory: [],
    lastModified: now,
  };

  // Write config and state files
  fs.writeFileSync(
    path.join(configRoot, CONFIG_FILE),
    JSON.stringify(config, null, 2)
  );
  fs.writeFileSync(
    path.join(configRoot, STATE_FILE),
    JSON.stringify(state, null, 2)
  );

  // Add to .gitignore if not already present
  updateGitignore(projectPath);

  return {
    success: true,
    message: 'GitHub Actions MCP가 초기화되었습니다.',
    data: {
      projectName,
      configPath: configRoot,
      workflowsPath: workflowsDir,
      defaultBranch,
    },
    nextSteps: [
      'gha-analyze를 실행하여 프로젝트를 분석하세요',
      'gha-generate를 사용하여 워크플로우를 생성하세요',
    ],
    generatedFiles: [
      path.join(configRoot, CONFIG_FILE),
      path.join(configRoot, STATE_FILE),
    ],
  };
}

function detectProjectName(projectPath: string): string {
  const packageJsonPath = path.join(projectPath, 'package.json');

  if (fs.existsSync(packageJsonPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
      if (pkg.name) {
        return pkg.name.replace(/^@[^/]+\//, ''); // Remove scope
      }
    } catch {
      // Ignore parsing errors
    }
  }

  return path.basename(projectPath);
}

function updateGitignore(projectPath: string): void {
  const gitignorePath = path.join(projectPath, '.gitignore');
  const entry = '\n# GitHub Actions MCP\n.github-actions-mcp/\n';

  if (fs.existsSync(gitignorePath)) {
    const content = fs.readFileSync(gitignorePath, 'utf-8');
    if (!content.includes('.github-actions-mcp')) {
      fs.appendFileSync(gitignorePath, entry);
    }
  } else {
    fs.writeFileSync(gitignorePath, entry.trim() + '\n');
  }
}
