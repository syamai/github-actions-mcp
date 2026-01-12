/**
 * gha-analyze - Analyze project for GitHub Actions workflow generation
 */

import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import * as fs from 'fs';
import * as path from 'path';
import {
  ToolContext,
  ToolResponse,
  ProjectAnalysis,
  WorkflowInfo,
  CONFIG_FILE,
  STATE_FILE,
  WORKFLOWS_DIR,
} from '../types.js';

export const ghaAnalyzeTool: Tool = {
  name: 'gha-analyze',
  description: '프로젝트 구조를 분석하여 GitHub Actions 워크플로우 생성에 필요한 정보를 수집합니다.',
  inputSchema: {
    type: 'object',
    properties: {},
  },
};

export async function handleGhaAnalyze(
  _args: Record<string, unknown>,
  context: ToolContext
): Promise<ToolResponse> {
  const { projectPath, configRoot, config, state } = context;

  if (!config || !state) {
    return {
      success: false,
      message: 'gha-init을 먼저 실행하세요.',
    };
  }

  const analysis = await analyzeProject(projectPath);

  // Update config with analysis
  const now = new Date().toISOString();
  const updatedConfig = {
    ...config,
    analysis,
    lastModified: now,
  };

  const updatedState = {
    ...state,
    lastAnalyzedAt: now,
    lastModified: now,
  };

  // Save updated config and state
  fs.writeFileSync(
    path.join(configRoot, CONFIG_FILE),
    JSON.stringify(updatedConfig, null, 2)
  );
  fs.writeFileSync(
    path.join(configRoot, STATE_FILE),
    JSON.stringify(updatedState, null, 2)
  );

  // Suggest workflows based on analysis
  const suggestions = generateWorkflowSuggestions(analysis);

  return {
    success: true,
    message: '프로젝트 분석이 완료되었습니다.',
    data: {
      analysis,
      suggestions,
    },
    nextSteps: suggestions.map((s) => `gha-generate --template ${s.template}: ${s.description}`),
  };
}

async function analyzeProject(projectPath: string): Promise<ProjectAnalysis> {
  const analysis: ProjectAnalysis = {
    projectType: 'unknown',
    languages: [],
    packageManager: null,
    hasTypeScript: false,
    hasDocker: false,
    hasDockerCompose: false,
    testFramework: null,
    buildTool: null,
    hasPrisma: false,
    hasDatabase: false,
    databaseType: null,
    frameworks: [],
    scripts: {},
    dependencies: [],
    devDependencies: [],
    nodeVersion: null,
    pythonVersion: null,
    goVersion: null,
    hasMonorepo: false,
    monorepoTool: null,
    existingWorkflows: [],
  };

  // Check for package.json (Node.js)
  const packageJsonPath = path.join(projectPath, 'package.json');
  if (fs.existsSync(packageJsonPath)) {
    analysis.projectType = 'node';
    analysis.languages.push('javascript');

    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
    analysis.scripts = pkg.scripts || {};
    analysis.dependencies = Object.keys(pkg.dependencies || {});
    analysis.devDependencies = Object.keys(pkg.devDependencies || {});

    // Detect package manager
    if (fs.existsSync(path.join(projectPath, 'pnpm-lock.yaml'))) {
      analysis.packageManager = 'pnpm';
    } else if (fs.existsSync(path.join(projectPath, 'yarn.lock'))) {
      analysis.packageManager = 'yarn';
    } else if (fs.existsSync(path.join(projectPath, 'package-lock.json'))) {
      analysis.packageManager = 'npm';
    }

    // Detect TypeScript
    if (fs.existsSync(path.join(projectPath, 'tsconfig.json'))) {
      analysis.hasTypeScript = true;
      analysis.languages.push('typescript');
    }

    // Detect test framework
    const allDeps = [...analysis.dependencies, ...analysis.devDependencies];
    if (allDeps.includes('vitest')) {
      analysis.testFramework = 'vitest';
    } else if (allDeps.includes('jest')) {
      analysis.testFramework = 'jest';
    } else if (allDeps.includes('mocha')) {
      analysis.testFramework = 'mocha';
    }

    // Detect build tool
    if (allDeps.includes('vite')) {
      analysis.buildTool = 'vite';
    } else if (allDeps.includes('webpack')) {
      analysis.buildTool = 'webpack';
    } else if (allDeps.includes('esbuild')) {
      analysis.buildTool = 'esbuild';
    } else if (analysis.hasTypeScript) {
      analysis.buildTool = 'tsc';
    }

    // Detect frameworks
    if (allDeps.includes('next')) analysis.frameworks.push('Next.js');
    if (allDeps.includes('react')) analysis.frameworks.push('React');
    if (allDeps.includes('vue')) analysis.frameworks.push('Vue');
    if (allDeps.includes('express')) analysis.frameworks.push('Express');
    if (allDeps.includes('fastify')) analysis.frameworks.push('Fastify');
    if (allDeps.includes('nestjs') || allDeps.includes('@nestjs/core')) analysis.frameworks.push('NestJS');

    // Detect Prisma
    if (allDeps.includes('prisma') || allDeps.includes('@prisma/client')) {
      analysis.hasPrisma = true;
      analysis.hasDatabase = true;
    }

    // Detect monorepo
    if (fs.existsSync(path.join(projectPath, 'lerna.json'))) {
      analysis.hasMonorepo = true;
      analysis.monorepoTool = 'lerna';
    } else if (fs.existsSync(path.join(projectPath, 'pnpm-workspace.yaml'))) {
      analysis.hasMonorepo = true;
      analysis.monorepoTool = 'pnpm';
    } else if (pkg.workspaces) {
      analysis.hasMonorepo = true;
      analysis.monorepoTool = analysis.packageManager === 'yarn' ? 'yarn' : 'npm';
    }

    // Detect Node version
    if (pkg.engines?.node) {
      analysis.nodeVersion = pkg.engines.node;
    }
  }

  // Check for Python
  if (fs.existsSync(path.join(projectPath, 'requirements.txt')) ||
      fs.existsSync(path.join(projectPath, 'pyproject.toml')) ||
      fs.existsSync(path.join(projectPath, 'setup.py'))) {
    if (analysis.projectType === 'unknown') {
      analysis.projectType = 'python';
    }
    analysis.languages.push('python');

    if (fs.existsSync(path.join(projectPath, 'pyproject.toml'))) {
      analysis.packageManager = 'poetry';
    } else {
      analysis.packageManager = 'pip';
    }

    // Check for pytest
    if (fs.existsSync(path.join(projectPath, 'pytest.ini')) ||
        fs.existsSync(path.join(projectPath, 'tests'))) {
      analysis.testFramework = 'pytest';
    }
  }

  // Check for Go
  if (fs.existsSync(path.join(projectPath, 'go.mod'))) {
    if (analysis.projectType === 'unknown') {
      analysis.projectType = 'go';
    }
    analysis.languages.push('go');
    analysis.packageManager = 'go';
    analysis.testFramework = 'go-test';
    analysis.buildTool = 'go-build';

    // Read go.mod for version
    const goMod = fs.readFileSync(path.join(projectPath, 'go.mod'), 'utf-8');
    const goVersionMatch = goMod.match(/^go\s+([\d.]+)/m);
    if (goVersionMatch) {
      analysis.goVersion = goVersionMatch[1];
    }
  }

  // Check for Rust
  if (fs.existsSync(path.join(projectPath, 'Cargo.toml'))) {
    if (analysis.projectType === 'unknown') {
      analysis.projectType = 'rust';
    }
    analysis.languages.push('rust');
    analysis.packageManager = 'cargo';
    analysis.testFramework = 'cargo-test';
    analysis.buildTool = 'cargo';
  }

  // Check for Docker
  if (fs.existsSync(path.join(projectPath, 'Dockerfile'))) {
    analysis.hasDocker = true;
  }
  if (fs.existsSync(path.join(projectPath, 'docker-compose.yml')) ||
      fs.existsSync(path.join(projectPath, 'docker-compose.yaml'))) {
    analysis.hasDockerCompose = true;
  }

  // Check for existing workflows
  const workflowsDir = path.join(projectPath, WORKFLOWS_DIR);
  if (fs.existsSync(workflowsDir)) {
    const files = fs.readdirSync(workflowsDir)
      .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));

    for (const file of files) {
      const content = fs.readFileSync(path.join(workflowsDir, file), 'utf-8');
      const workflow = parseWorkflowInfo(file, content);
      analysis.existingWorkflows.push(workflow);
    }
  }

  return analysis;
}

function parseWorkflowInfo(filename: string, content: string): WorkflowInfo {
  const info: WorkflowInfo = {
    name: filename.replace(/\.(yml|yaml)$/, ''),
    path: path.join(WORKFLOWS_DIR, filename),
    triggers: [],
    jobs: [],
  };

  // Simple YAML parsing for workflow name
  const nameMatch = content.match(/^name:\s*(.+)$/m);
  if (nameMatch) {
    info.name = nameMatch[1].trim().replace(/^['"]|['"]$/g, '');
  }

  // Parse triggers
  const onMatch = content.match(/^on:\s*\n([\s\S]*?)(?=\njobs:|$)/m);
  if (onMatch) {
    const triggers = onMatch[1].match(/^\s{2}(\w+):/gm);
    if (triggers) {
      info.triggers = triggers.map((t) => t.trim().replace(':', ''));
    }
  } else {
    const simpleOnMatch = content.match(/^on:\s*\[([^\]]+)\]/m);
    if (simpleOnMatch) {
      info.triggers = simpleOnMatch[1].split(',').map((t) => t.trim());
    }
  }

  // Parse jobs
  const jobsMatch = content.match(/^jobs:\s*\n([\s\S]*?)$/m);
  if (jobsMatch) {
    const jobs = jobsMatch[1].match(/^\s{2}(\w+):/gm);
    if (jobs) {
      info.jobs = jobs.map((j) => j.trim().replace(':', ''));
    }
  }

  return info;
}

function generateWorkflowSuggestions(analysis: ProjectAnalysis): Array<{ template: string; description: string }> {
  const suggestions: Array<{ template: string; description: string }> = [];

  // Always suggest CI
  if (analysis.testFramework || analysis.buildTool) {
    suggestions.push({
      template: 'ci',
      description: 'CI 파이프라인 (빌드, 테스트, 린트)',
    });
  }

  // Suggest Docker workflow if Dockerfile exists
  if (analysis.hasDocker) {
    suggestions.push({
      template: 'docker',
      description: 'Docker 이미지 빌드 및 푸시',
    });
  }

  // Suggest release workflow for library projects
  if (analysis.projectType === 'node' && analysis.scripts.build) {
    suggestions.push({
      template: 'release',
      description: 'npm 패키지 릴리스',
    });
  }

  // Suggest security workflow
  suggestions.push({
    template: 'security',
    description: '보안 취약점 스캔 (CodeQL)',
  });

  // Suggest dependency update
  suggestions.push({
    template: 'dependency-update',
    description: '의존성 자동 업데이트 (Dependabot)',
  });

  return suggestions;
}
