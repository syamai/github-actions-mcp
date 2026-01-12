/**
 * gha-status - Show GitHub Actions configuration status
 */

import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import * as fs from 'fs';
import * as path from 'path';
import { ToolContext, ToolResponse, WORKFLOWS_DIR } from '../types.js';

export const ghaStatusTool: Tool = {
  name: 'gha-status',
  description: 'GitHub Actions 설정 상태를 확인합니다. 분석 결과, 생성된 워크플로우, 설정 정보를 표시합니다.',
  inputSchema: {
    type: 'object',
    properties: {},
  },
};

export async function handleGhaStatus(
  _args: Record<string, unknown>,
  context: ToolContext
): Promise<ToolResponse> {
  const { projectPath, config, state } = context;

  if (!config || !state) {
    return {
      success: true,
      message: 'GitHub Actions MCP가 초기화되지 않았습니다.',
      data: {
        initialized: false,
      },
      nextSteps: ['gha-init을 실행하여 초기화하세요'],
    };
  }

  // Get existing workflows
  const workflowsDir = path.join(projectPath, WORKFLOWS_DIR);
  const existingWorkflows: string[] = [];

  if (fs.existsSync(workflowsDir)) {
    const files = fs.readdirSync(workflowsDir)
      .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));
    existingWorkflows.push(...files);
  }

  // Count generated vs manual workflows
  const generatedWorkflowNames = config.generatedWorkflows.map((w) =>
    path.basename(w.path)
  );
  const manualWorkflows = existingWorkflows.filter(
    (w) => !generatedWorkflowNames.includes(w)
  );

  return {
    success: true,
    message: 'GitHub Actions MCP 상태 조회 완료',
    data: {
      initialized: true,
      project: {
        name: config.project.name,
        path: config.project.rootPath,
      },
      analysis: config.analysis ? {
        projectType: config.analysis.projectType,
        languages: config.analysis.languages,
        packageManager: config.analysis.packageManager,
        testFramework: config.analysis.testFramework,
        buildTool: config.analysis.buildTool,
        hasDocker: config.analysis.hasDocker,
        frameworks: config.analysis.frameworks,
        hasMonorepo: config.analysis.hasMonorepo,
      } : null,
      preferences: config.preferences,
      workflows: {
        total: existingWorkflows.length,
        generated: config.generatedWorkflows.length,
        manual: manualWorkflows.length,
        list: existingWorkflows.map((w) => ({
          name: w,
          generated: generatedWorkflowNames.includes(w),
        })),
      },
      history: {
        initializedAt: state.initializedAt,
        lastAnalyzedAt: state.lastAnalyzedAt,
        generationCount: state.generationHistory.length,
        lastGeneration: state.generationHistory[state.generationHistory.length - 1] || null,
      },
    },
    nextSteps: !config.analysis
      ? ['gha-analyze를 실행하여 프로젝트를 분석하세요']
      : config.generatedWorkflows.length === 0
      ? ['gha-generate를 사용하여 워크플로우를 생성하세요']
      : [],
  };
}
