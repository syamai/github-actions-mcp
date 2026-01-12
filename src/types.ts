/**
 * GitHub Actions MCP - Type Definitions
 */

import type { Tool } from '@modelcontextprotocol/sdk/types.js';

// ============================================================================
// Project Analysis Types
// ============================================================================

export type ProjectType = 'node' | 'python' | 'go' | 'rust' | 'java' | 'dotnet' | 'ruby' | 'php' | 'unknown';
export type PackageManager = 'npm' | 'yarn' | 'pnpm' | 'pip' | 'poetry' | 'cargo' | 'go' | 'maven' | 'gradle' | 'bundler' | 'composer';
export type TestFramework = 'jest' | 'vitest' | 'mocha' | 'pytest' | 'unittest' | 'go-test' | 'cargo-test' | 'junit' | 'rspec' | 'phpunit';
export type BuildTool = 'tsc' | 'webpack' | 'vite' | 'rollup' | 'esbuild' | 'setuptools' | 'cargo' | 'go-build' | 'maven' | 'gradle';

export interface ProjectAnalysis {
  projectType: ProjectType;
  languages: string[];
  packageManager: PackageManager | null;
  hasTypeScript: boolean;
  hasDocker: boolean;
  hasDockerCompose: boolean;
  testFramework: TestFramework | null;
  buildTool: BuildTool | null;
  hasPrisma: boolean;
  hasDatabase: boolean;
  databaseType: string | null;
  frameworks: string[];
  scripts: Record<string, string>;
  dependencies: string[];
  devDependencies: string[];
  nodeVersion: string | null;
  pythonVersion: string | null;
  goVersion: string | null;
  hasMonorepo: boolean;
  monorepoTool: string | null;
  existingWorkflows: WorkflowInfo[];
}

export interface WorkflowInfo {
  name: string;
  path: string;
  triggers: string[];
  jobs: string[];
}

// ============================================================================
// Workflow Types
// ============================================================================

export interface WorkflowConfig {
  name: string;
  on: WorkflowTrigger;
  env?: Record<string, string>;
  jobs: Record<string, JobConfig>;
  permissions?: PermissionsConfig;
  concurrency?: ConcurrencyConfig;
}

export interface WorkflowTrigger {
  push?: PushTrigger;
  pull_request?: PullRequestTrigger;
  workflow_dispatch?: WorkflowDispatchTrigger;
  schedule?: ScheduleTrigger[];
  release?: ReleaseTrigger;
}

export interface PushTrigger {
  branches?: string[];
  tags?: string[];
  paths?: string[];
  'paths-ignore'?: string[];
}

export interface PullRequestTrigger {
  branches?: string[];
  types?: string[];
  paths?: string[];
  'paths-ignore'?: string[];
}

export interface WorkflowDispatchTrigger {
  inputs?: Record<string, InputConfig>;
}

export interface InputConfig {
  description: string;
  required: boolean;
  default?: string;
  type?: 'string' | 'boolean' | 'choice' | 'environment';
  options?: string[];
}

export interface ScheduleTrigger {
  cron: string;
}

export interface ReleaseTrigger {
  types: string[];
}

export interface JobConfig {
  name?: string;
  'runs-on': string | string[];
  needs?: string | string[];
  if?: string;
  env?: Record<string, string>;
  environment?: string | EnvironmentConfig;
  strategy?: StrategyConfig;
  steps: StepConfig[];
  services?: Record<string, ServiceConfig>;
  container?: ContainerConfig;
  outputs?: Record<string, string>;
  timeout_minutes?: number;
  continue_on_error?: boolean;
}

export interface EnvironmentConfig {
  name: string;
  url?: string;
}

export interface StrategyConfig {
  matrix?: MatrixConfig;
  'fail-fast'?: boolean;
  'max-parallel'?: number;
}

export type MatrixConfig = {
  include?: Record<string, string | number>[];
  exclude?: Record<string, string | number>[];
} & {
  [key: string]: string[] | number[] | Record<string, string | number>[] | undefined;
};

export interface StepConfig {
  name?: string;
  id?: string;
  uses?: string;
  run?: string;
  with?: Record<string, string | number | boolean>;
  env?: Record<string, string>;
  if?: string;
  'working-directory'?: string;
  shell?: string;
  'continue-on-error'?: boolean;
  'timeout-minutes'?: number;
}

export interface ServiceConfig {
  image: string;
  env?: Record<string, string>;
  ports?: string[];
  options?: string;
  credentials?: {
    username: string;
    password: string;
  };
}

export interface ContainerConfig {
  image: string;
  env?: Record<string, string>;
  ports?: string[];
  volumes?: string[];
  options?: string;
}

export interface PermissionsConfig {
  actions?: Permission;
  checks?: Permission;
  contents?: Permission;
  deployments?: Permission;
  issues?: Permission;
  packages?: Permission;
  pages?: Permission;
  'pull-requests'?: Permission;
  'repository-projects'?: Permission;
  'security-events'?: Permission;
  statuses?: Permission;
  'id-token'?: Permission;
}

export type Permission = 'read' | 'write' | 'none';

export interface ConcurrencyConfig {
  group: string;
  'cancel-in-progress'?: boolean;
}

// ============================================================================
// Workflow Templates
// ============================================================================

export type WorkflowTemplate =
  | 'ci'
  | 'cd'
  | 'test'
  | 'lint'
  | 'build'
  | 'release'
  | 'docker'
  | 'security'
  | 'dependency-update'
  | 'codeql'
  | 'pages';

export interface TemplateOptions {
  template: WorkflowTemplate;
  projectAnalysis: ProjectAnalysis;
  customizations?: WorkflowCustomizations;
}

export interface WorkflowCustomizations {
  branches?: string[];
  nodeVersion?: string;
  pythonVersion?: string;
  runnerOS?: string;
  cacheEnabled?: boolean;
  artifactsEnabled?: boolean;
  notifyOnFailure?: boolean;
  deployEnvironment?: string;
  dockerRegistry?: string;
  awsRegion?: string;
}

// ============================================================================
// Configuration Types
// ============================================================================

export interface GHActionsConfig {
  version: string;
  project: {
    rootPath: string;
    name: string;
  };
  analysis: ProjectAnalysis | null;
  preferences: {
    defaultBranch: string;
    nodeVersion: string;
    pythonVersion: string;
    cacheEnabled: boolean;
    useMatrix: boolean;
  };
  generatedWorkflows: GeneratedWorkflow[];
  createdAt: string;
  lastModified: string;
}

export interface GeneratedWorkflow {
  name: string;
  path: string;
  template: WorkflowTemplate;
  generatedAt: string;
  contentHash: string;
}

export interface GHActionsState {
  version: string;
  initialized: boolean;
  initializedAt: string | null;
  lastAnalyzedAt: string | null;
  generationHistory: GenerationEvent[];
  lastModified: string;
}

export interface GenerationEvent {
  id: string;
  timestamp: string;
  tool: string;
  action: string;
  workflows: string[];
  success: boolean;
  error: string | null;
}

// ============================================================================
// Tool Types
// ============================================================================

export interface ToolContext {
  projectPath: string;
  configRoot: string;
  config: GHActionsConfig | null;
  state: GHActionsState | null;
}

export interface ToolResponse {
  success: boolean;
  message: string;
  data?: unknown;
  nextSteps?: string[];
  warnings?: string[];
  generatedFiles?: string[];
}

export type ToolHandler = (
  args: Record<string, unknown>,
  context: ToolContext
) => Promise<ToolResponse>;

export interface ToolRegistration {
  tool: Tool;
  handler: ToolHandler;
}

// ============================================================================
// Constants
// ============================================================================

export const CONFIG_DIR = '.github-actions-mcp';
export const CONFIG_FILE = 'config.json';
export const STATE_FILE = 'state.json';
export const WORKFLOWS_DIR = '.github/workflows';

export const DEFAULT_NODE_VERSION = '20';
export const DEFAULT_PYTHON_VERSION = '3.11';

export const COMMON_ACTIONS = {
  checkout: 'actions/checkout@v4',
  setupNode: 'actions/setup-node@v4',
  setupPython: 'actions/setup-python@v5',
  setupGo: 'actions/setup-go@v5',
  cache: 'actions/cache@v4',
  uploadArtifact: 'actions/upload-artifact@v4',
  downloadArtifact: 'actions/download-artifact@v4',
  githubScript: 'actions/github-script@v7',
  dockerLogin: 'docker/login-action@v3',
  dockerBuildPush: 'docker/build-push-action@v5',
  dockerMetadata: 'docker/metadata-action@v5',
  configureAwsCreds: 'aws-actions/configure-aws-credentials@v4',
  codeql: 'github/codeql-action',
} as const;
