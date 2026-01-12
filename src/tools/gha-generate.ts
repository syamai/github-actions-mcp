/**
 * gha-generate - Generate GitHub Actions workflow files
 */

import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import {
  ToolContext,
  ToolResponse,
  WorkflowTemplate,
  WorkflowConfig,
  StepConfig,
  GeneratedWorkflow,
  GenerationEvent,
  ProjectAnalysis,
  CONFIG_FILE,
  STATE_FILE,
  WORKFLOWS_DIR,
  DEFAULT_NODE_VERSION,
  COMMON_ACTIONS,
} from '../types.js';

export const ghaGenerateTool: Tool = {
  name: 'gha-generate',
  description: 'GitHub Actions 워크플로우 파일을 생성합니다.',
  inputSchema: {
    type: 'object',
    properties: {
      template: {
        type: 'string',
        description: '워크플로우 템플릿 (ci, cd, test, lint, build, release, docker, security, dependency-update, codeql, pages)',
        enum: ['ci', 'cd', 'test', 'lint', 'build', 'release', 'docker', 'security', 'dependency-update', 'codeql', 'pages'],
      },
      name: {
        type: 'string',
        description: '워크플로우 파일 이름 (기본값: 템플릿 이름)',
      },
      branches: {
        type: 'array',
        items: { type: 'string' },
        description: '트리거할 브랜치 (기본값: [main])',
      },
    },
    required: ['template'],
  },
};

export async function handleGhaGenerate(
  args: Record<string, unknown>,
  context: ToolContext
): Promise<ToolResponse> {
  const { projectPath, configRoot, config, state } = context;

  if (!config || !state) {
    return {
      success: false,
      message: 'gha-init을 먼저 실행하세요.',
    };
  }

  if (!config.analysis) {
    return {
      success: false,
      message: 'gha-analyze를 먼저 실행하세요.',
    };
  }

  const template = args.template as WorkflowTemplate;
  const workflowName = (args.name as string) || template;
  const branches = (args.branches as string[]) || [config.preferences.defaultBranch];

  // Generate workflow content
  const workflow = generateWorkflow(template, config.analysis, {
    branches,
    nodeVersion: config.preferences.nodeVersion,
    pythonVersion: config.preferences.pythonVersion,
    cacheEnabled: config.preferences.cacheEnabled,
    useMatrix: config.preferences.useMatrix,
  });

  // Convert to YAML
  const yamlContent = workflowToYaml(workflow);

  // Write workflow file
  const workflowsDir = path.join(projectPath, WORKFLOWS_DIR);
  if (!fs.existsSync(workflowsDir)) {
    fs.mkdirSync(workflowsDir, { recursive: true });
  }

  const filename = `${workflowName}.yml`;
  const filepath = path.join(workflowsDir, filename);

  fs.writeFileSync(filepath, yamlContent);

  // Update config
  const now = new Date().toISOString();
  const contentHash = crypto.createHash('md5').update(yamlContent).digest('hex');

  const generatedWorkflow: GeneratedWorkflow = {
    name: workflow.name,
    path: path.join(WORKFLOWS_DIR, filename),
    template,
    generatedAt: now,
    contentHash,
  };

  // Remove existing entry for same template
  const existingIndex = config.generatedWorkflows.findIndex(
    (w) => w.template === template
  );
  if (existingIndex !== -1) {
    config.generatedWorkflows.splice(existingIndex, 1);
  }
  config.generatedWorkflows.push(generatedWorkflow);
  config.lastModified = now;

  // Add to generation history
  const event: GenerationEvent = {
    id: crypto.randomUUID(),
    timestamp: now,
    tool: 'gha-generate',
    action: `Generated ${template} workflow`,
    workflows: [filename],
    success: true,
    error: null,
  };
  state.generationHistory.push(event);
  state.lastModified = now;

  // Save config and state
  fs.writeFileSync(
    path.join(configRoot, CONFIG_FILE),
    JSON.stringify(config, null, 2)
  );
  fs.writeFileSync(
    path.join(configRoot, STATE_FILE),
    JSON.stringify(state, null, 2)
  );

  return {
    success: true,
    message: `${template} 워크플로우가 생성되었습니다.`,
    data: {
      workflow: generatedWorkflow,
      filepath,
    },
    generatedFiles: [filepath],
    nextSteps: [
      `git add ${filepath} && git commit -m "Add ${template} workflow"`,
      '다른 워크플로우를 추가하려면 gha-generate를 다시 실행하세요',
    ],
  };
}

interface GenerateOptions {
  branches: string[];
  nodeVersion: string;
  pythonVersion: string;
  cacheEnabled: boolean;
  useMatrix: boolean;
}

function generateWorkflow(
  template: WorkflowTemplate,
  analysis: ProjectAnalysis,
  options: GenerateOptions
): WorkflowConfig {
  switch (template) {
    case 'ci':
      return generateCIWorkflow(analysis, options);
    case 'test':
      return generateTestWorkflow(analysis, options);
    case 'lint':
      return generateLintWorkflow(analysis, options);
    case 'build':
      return generateBuildWorkflow(analysis, options);
    case 'release':
      return generateReleaseWorkflow(analysis, options);
    case 'docker':
      return generateDockerWorkflow(analysis, options);
    case 'security':
    case 'codeql':
      return generateSecurityWorkflow(analysis, options);
    case 'dependency-update':
      return generateDependencyWorkflow();
    case 'cd':
      return generateCDWorkflow(analysis, options);
    case 'pages':
      return generatePagesWorkflow(analysis, options);
    default:
      return generateCIWorkflow(analysis, options);
  }
}

function generateCIWorkflow(
  analysis: ProjectAnalysis,
  options: GenerateOptions
): WorkflowConfig {
  const steps: WorkflowConfig['jobs'][string]['steps'] = [
    { uses: COMMON_ACTIONS.checkout },
  ];

  if (analysis.projectType === 'node') {
    const setupNodeStep: StepConfig = {
      name: 'Setup Node.js',
      uses: COMMON_ACTIONS.setupNode,
      with: {
        'node-version': options.nodeVersion || DEFAULT_NODE_VERSION,
      },
    };
    if (options.cacheEnabled && analysis.packageManager) {
      setupNodeStep.with!['cache'] = analysis.packageManager;
    }
    steps.push(setupNodeStep);

    const installCmd = getInstallCommand(analysis.packageManager);
    steps.push({ name: 'Install dependencies', run: installCmd });

    if (analysis.scripts.lint) {
      steps.push({ name: 'Lint', run: getRunCommand(analysis.packageManager, 'lint') });
    }

    if (analysis.scripts.build) {
      steps.push({ name: 'Build', run: getRunCommand(analysis.packageManager, 'build') });
    }

    if (analysis.scripts.test) {
      steps.push({ name: 'Test', run: getRunCommand(analysis.packageManager, 'test') });
    }
  }

  return {
    name: 'CI',
    on: {
      push: { branches: options.branches },
      pull_request: { branches: options.branches },
    },
    jobs: {
      build: {
        'runs-on': 'ubuntu-latest',
        steps,
      },
    },
  };
}

function generateTestWorkflow(
  analysis: ProjectAnalysis,
  options: GenerateOptions
): WorkflowConfig {
  const steps: WorkflowConfig['jobs'][string]['steps'] = [
    { uses: COMMON_ACTIONS.checkout },
  ];

  if (analysis.projectType === 'node') {
    const setupNodeStep: StepConfig = {
      name: 'Setup Node.js',
      uses: COMMON_ACTIONS.setupNode,
      with: {
        'node-version': options.nodeVersion || DEFAULT_NODE_VERSION,
      },
    };
    if (options.cacheEnabled && analysis.packageManager) {
      setupNodeStep.with!['cache'] = analysis.packageManager;
    }
    steps.push(setupNodeStep);

    steps.push({ name: 'Install dependencies', run: getInstallCommand(analysis.packageManager) });
    steps.push({ name: 'Run tests', run: getRunCommand(analysis.packageManager, 'test') });
  }

  return {
    name: 'Test',
    on: {
      push: { branches: options.branches },
      pull_request: { branches: options.branches },
    },
    jobs: {
      test: {
        'runs-on': 'ubuntu-latest',
        steps,
      },
    },
  };
}

function generateLintWorkflow(
  analysis: ProjectAnalysis,
  options: GenerateOptions
): WorkflowConfig {
  const steps: WorkflowConfig['jobs'][string]['steps'] = [
    { uses: COMMON_ACTIONS.checkout },
  ];

  if (analysis.projectType === 'node') {
    const setupNodeStep: StepConfig = {
      name: 'Setup Node.js',
      uses: COMMON_ACTIONS.setupNode,
      with: {
        'node-version': options.nodeVersion || DEFAULT_NODE_VERSION,
      },
    };
    if (options.cacheEnabled && analysis.packageManager) {
      setupNodeStep.with!['cache'] = analysis.packageManager;
    }
    steps.push(setupNodeStep);

    steps.push({ name: 'Install dependencies', run: getInstallCommand(analysis.packageManager) });
    steps.push({ name: 'Run linter', run: getRunCommand(analysis.packageManager, 'lint') });
  }

  return {
    name: 'Lint',
    on: {
      push: { branches: options.branches },
      pull_request: { branches: options.branches },
    },
    jobs: {
      lint: {
        'runs-on': 'ubuntu-latest',
        steps,
      },
    },
  };
}

function generateBuildWorkflow(
  analysis: ProjectAnalysis,
  options: GenerateOptions
): WorkflowConfig {
  const steps: WorkflowConfig['jobs'][string]['steps'] = [
    { uses: COMMON_ACTIONS.checkout },
  ];

  if (analysis.projectType === 'node') {
    const setupNodeStep: StepConfig = {
      name: 'Setup Node.js',
      uses: COMMON_ACTIONS.setupNode,
      with: {
        'node-version': options.nodeVersion || DEFAULT_NODE_VERSION,
      },
    };
    if (options.cacheEnabled && analysis.packageManager) {
      setupNodeStep.with!['cache'] = analysis.packageManager;
    }
    steps.push(setupNodeStep);

    steps.push({ name: 'Install dependencies', run: getInstallCommand(analysis.packageManager) });
    steps.push({ name: 'Build', run: getRunCommand(analysis.packageManager, 'build') });

    steps.push({
      name: 'Upload build artifacts',
      uses: COMMON_ACTIONS.uploadArtifact,
      with: {
        name: 'build-output',
        path: 'dist/',
      },
    });
  }

  return {
    name: 'Build',
    on: {
      push: { branches: options.branches },
    },
    jobs: {
      build: {
        'runs-on': 'ubuntu-latest',
        steps,
      },
    },
  };
}

function generateReleaseWorkflow(
  analysis: ProjectAnalysis,
  options: GenerateOptions
): WorkflowConfig {
  const steps: WorkflowConfig['jobs'][string]['steps'] = [
    { uses: COMMON_ACTIONS.checkout },
  ];

  if (analysis.projectType === 'node') {
    steps.push({
      name: 'Setup Node.js',
      uses: COMMON_ACTIONS.setupNode,
      with: {
        'node-version': options.nodeVersion || DEFAULT_NODE_VERSION,
        'registry-url': 'https://registry.npmjs.org',
      },
    });

    steps.push({ name: 'Install dependencies', run: getInstallCommand(analysis.packageManager) });
    steps.push({ name: 'Build', run: getRunCommand(analysis.packageManager, 'build') });
    steps.push({
      name: 'Publish to npm',
      run: 'npm publish',
      env: { NODE_AUTH_TOKEN: '${{ secrets.NPM_TOKEN }}' },
    });
  }

  return {
    name: 'Release',
    on: {
      release: { types: ['published'] },
    },
    jobs: {
      publish: {
        'runs-on': 'ubuntu-latest',
        steps,
      },
    },
  };
}

function generateDockerWorkflow(
  _analysis: ProjectAnalysis,
  options: GenerateOptions
): WorkflowConfig {
  return {
    name: 'Docker Build',
    on: {
      push: { branches: options.branches },
      release: { types: ['published'] },
    },
    jobs: {
      build: {
        'runs-on': 'ubuntu-latest',
        steps: [
          { uses: COMMON_ACTIONS.checkout },
          {
            name: 'Docker meta',
            id: 'meta',
            uses: COMMON_ACTIONS.dockerMetadata,
            with: {
              images: '${{ github.repository }}',
            },
          },
          {
            name: 'Login to Docker Hub',
            uses: COMMON_ACTIONS.dockerLogin,
            with: {
              username: '${{ secrets.DOCKERHUB_USERNAME }}',
              password: '${{ secrets.DOCKERHUB_TOKEN }}',
            },
          },
          {
            name: 'Build and push',
            uses: COMMON_ACTIONS.dockerBuildPush,
            with: {
              push: true,
              tags: '${{ steps.meta.outputs.tags }}',
              labels: '${{ steps.meta.outputs.labels }}',
            },
          },
        ],
      },
    },
  };
}

function generateSecurityWorkflow(
  analysis: ProjectAnalysis,
  options: GenerateOptions
): WorkflowConfig {
  return {
    name: 'CodeQL',
    on: {
      push: { branches: options.branches },
      pull_request: { branches: options.branches },
      schedule: [{ cron: '0 0 * * 0' }], // Weekly
    },
    jobs: {
      analyze: {
        'runs-on': 'ubuntu-latest',
        steps: [
          { uses: COMMON_ACTIONS.checkout },
          {
            name: 'Initialize CodeQL',
            uses: `${COMMON_ACTIONS.codeql}/init@v3`,
            with: {
              languages: analysis.languages.filter((l: string) =>
                ['javascript', 'typescript', 'python', 'go', 'java', 'ruby'].includes(l)
              ).join(', ') || 'javascript',
            },
          },
          {
            name: 'Autobuild',
            uses: `${COMMON_ACTIONS.codeql}/autobuild@v3`,
          },
          {
            name: 'Perform CodeQL Analysis',
            uses: `${COMMON_ACTIONS.codeql}/analyze@v3`,
          },
        ],
      },
    },
    permissions: {
      'security-events': 'write',
      actions: 'read',
      contents: 'read',
    },
  };
}

function generateDependencyWorkflow(): WorkflowConfig {
  return {
    name: 'Dependabot auto-merge',
    on: {
      pull_request: {},
    },
    jobs: {
      'dependabot-auto-merge': {
        'runs-on': 'ubuntu-latest',
        if: "github.actor == 'dependabot[bot]'",
        steps: [
          { uses: COMMON_ACTIONS.checkout },
          {
            name: 'Enable auto-merge for Dependabot PRs',
            run: 'gh pr merge --auto --merge "$PR_URL"',
            env: {
              PR_URL: '${{ github.event.pull_request.html_url }}',
              GITHUB_TOKEN: '${{ secrets.GITHUB_TOKEN }}',
            },
          },
        ],
      },
    },
    permissions: {
      'pull-requests': 'write',
      contents: 'write',
    },
  };
}

function generateCDWorkflow(
  analysis: ProjectAnalysis,
  options: GenerateOptions
): WorkflowConfig {
  const steps: WorkflowConfig['jobs'][string]['steps'] = [
    { uses: COMMON_ACTIONS.checkout },
  ];

  if (analysis.projectType === 'node') {
    const setupNodeStep: StepConfig = {
      name: 'Setup Node.js',
      uses: COMMON_ACTIONS.setupNode,
      with: {
        'node-version': options.nodeVersion || DEFAULT_NODE_VERSION,
      },
    };
    if (options.cacheEnabled && analysis.packageManager) {
      setupNodeStep.with!['cache'] = analysis.packageManager;
    }
    steps.push(setupNodeStep);

    steps.push({ name: 'Install dependencies', run: getInstallCommand(analysis.packageManager) });
    steps.push({ name: 'Build', run: getRunCommand(analysis.packageManager, 'build') });
  }

  steps.push({
    name: 'Deploy',
    run: 'echo "Add your deployment commands here"',
  });

  return {
    name: 'CD',
    on: {
      push: { branches: [options.branches[0] || 'main'] },
    },
    jobs: {
      deploy: {
        'runs-on': 'ubuntu-latest',
        environment: 'production',
        steps,
      },
    },
  };
}

function generatePagesWorkflow(
  analysis: ProjectAnalysis,
  options: GenerateOptions
): WorkflowConfig {
  const steps: WorkflowConfig['jobs'][string]['steps'] = [
    { uses: COMMON_ACTIONS.checkout },
  ];

  if (analysis.projectType === 'node') {
    const setupNodeStep: StepConfig = {
      name: 'Setup Node.js',
      uses: COMMON_ACTIONS.setupNode,
      with: {
        'node-version': options.nodeVersion || DEFAULT_NODE_VERSION,
      },
    };
    if (options.cacheEnabled && analysis.packageManager) {
      setupNodeStep.with!['cache'] = analysis.packageManager;
    }
    steps.push(setupNodeStep);

    steps.push({ name: 'Install dependencies', run: getInstallCommand(analysis.packageManager) });
    steps.push({ name: 'Build', run: getRunCommand(analysis.packageManager, 'build') });
  }

  steps.push({
    name: 'Setup Pages',
    uses: 'actions/configure-pages@v4',
  });

  steps.push({
    name: 'Upload artifact',
    uses: 'actions/upload-pages-artifact@v3',
    with: {
      path: './dist',
    },
  });

  steps.push({
    name: 'Deploy to GitHub Pages',
    id: 'deployment',
    uses: 'actions/deploy-pages@v4',
  });

  return {
    name: 'Deploy to GitHub Pages',
    on: {
      push: { branches: [options.branches[0] || 'main'] },
    },
    permissions: {
      contents: 'read',
      pages: 'write',
      'id-token': 'write',
    },
    jobs: {
      deploy: {
        'runs-on': 'ubuntu-latest',
        environment: {
          name: 'github-pages',
          url: '${{ steps.deployment.outputs.page_url }}',
        },
        steps,
      },
    },
  };
}

function getInstallCommand(packageManager: string | null): string {
  switch (packageManager) {
    case 'pnpm':
      return 'pnpm install --frozen-lockfile';
    case 'yarn':
      return 'yarn install --frozen-lockfile';
    default:
      return 'npm ci';
  }
}

function getRunCommand(packageManager: string | null, script: string): string {
  switch (packageManager) {
    case 'pnpm':
      return `pnpm ${script}`;
    case 'yarn':
      return `yarn ${script}`;
    default:
      return `npm run ${script}`;
  }
}

function workflowToYaml(config: WorkflowConfig): string {
  const lines: string[] = [];

  lines.push(`name: ${config.name}`);
  lines.push('');

  // Triggers
  lines.push('on:');
  for (const [trigger, value] of Object.entries(config.on)) {
    if (!value) continue;

    if (Array.isArray(value)) {
      // schedule
      lines.push(`  ${trigger}:`);
      for (const item of value) {
        if ('cron' in item) {
          lines.push(`    - cron: '${item.cron}'`);
        }
      }
    } else if (typeof value === 'object') {
      const entries = Object.entries(value);
      if (entries.length === 0) {
        lines.push(`  ${trigger}:`);
      } else {
        lines.push(`  ${trigger}:`);
        for (const [key, val] of entries) {
          if (Array.isArray(val)) {
            lines.push(`    ${key}:`);
            for (const item of val) {
              lines.push(`      - ${item}`);
            }
          } else if (val !== undefined) {
            lines.push(`    ${key}: ${val}`);
          }
        }
      }
    }
  }
  lines.push('');

  // Permissions
  if (config.permissions) {
    lines.push('permissions:');
    for (const [key, value] of Object.entries(config.permissions)) {
      lines.push(`  ${key}: ${value}`);
    }
    lines.push('');
  }

  // Concurrency
  if (config.concurrency) {
    lines.push('concurrency:');
    lines.push(`  group: ${config.concurrency.group}`);
    if (config.concurrency['cancel-in-progress'] !== undefined) {
      lines.push(`  cancel-in-progress: ${config.concurrency['cancel-in-progress']}`);
    }
    lines.push('');
  }

  // Jobs
  lines.push('jobs:');
  for (const [jobId, job] of Object.entries(config.jobs)) {
    lines.push(`  ${jobId}:`);

    if (job.name) {
      lines.push(`    name: ${job.name}`);
    }

    lines.push(`    runs-on: ${Array.isArray(job['runs-on']) ? job['runs-on'].join(', ') : job['runs-on']}`);

    if (job.if) {
      lines.push(`    if: ${job.if}`);
    }

    if (job.environment) {
      if (typeof job.environment === 'string') {
        lines.push(`    environment: ${job.environment}`);
      } else {
        lines.push('    environment:');
        lines.push(`      name: ${job.environment.name}`);
        if (job.environment.url) {
          lines.push(`      url: ${job.environment.url}`);
        }
      }
    }

    if (job.env) {
      lines.push('    env:');
      for (const [key, value] of Object.entries(job.env)) {
        lines.push(`      ${key}: ${value}`);
      }
    }

    lines.push('    steps:');
    for (const step of job.steps) {
      if (step.uses) {
        lines.push(`      - uses: ${step.uses}`);
      } else if (step.name) {
        lines.push(`      - name: ${step.name}`);
      }

      if (step.name && step.uses) {
        // Already added uses, now add name as a property
        lines.pop();
        lines.push(`      - name: ${step.name}`);
        lines.push(`        uses: ${step.uses}`);
      }

      if (step.id) {
        lines.push(`        id: ${step.id}`);
      }

      if (step.with) {
        lines.push('        with:');
        for (const [key, value] of Object.entries(step.with)) {
          if (value !== undefined) {
            lines.push(`          ${key}: ${typeof value === 'string' && value.includes('${{') ? value : value}`);
          }
        }
      }

      if (step.run) {
        lines.push(`        run: ${step.run}`);
      }

      if (step.env) {
        lines.push('        env:');
        for (const [key, value] of Object.entries(step.env)) {
          lines.push(`          ${key}: ${value}`);
        }
      }

      if (step.if) {
        // Insert if after the first line
        const lastLine = lines.pop()!;
        lines.push(`        if: ${step.if}`);
        lines.push(lastLine);
      }
    }
  }

  return lines.join('\n') + '\n';
}
