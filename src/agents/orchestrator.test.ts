import { describe, expect, test } from 'bun:test';
import {
  buildOrchestratorPrompt,
  createCodioOrchestratorAgent,
} from './orchestrator';

describe('buildOrchestratorPrompt', () => {
  test('contains all required sections', () => {
    const p = buildOrchestratorPrompt();
    expect(p).toContain('<Role>');
    expect(p).toContain('<Domain>');
    expect(p).toContain('<Agents>');
    expect(p).toContain('<Tools>');
    expect(p).toContain('<Workflow>');
    expect(p).toContain('<Approval Gates>');
    expect(p).toContain('<Communication>');
  });

  test('lists all five subagents by name', () => {
    const p = buildOrchestratorPrompt();
    expect(p).toContain('@outline-architect');
    expect(p).toContain('@page-author');
    expect(p).toContain('@assessment-author');
    expect(p).toContain('@source-ingester');
    expect(p).toContain('@validator');
  });

  test('lists all three tools', () => {
    const p = buildOrchestratorPrompt();
    expect(p).toContain('create_page');
    expect(p).toContain('create_assessment');
    expect(p).toContain('validate_guide');
  });

  test('declares hard invariants (UUID v4, single-chapter, never-invent-fields)', () => {
    const p = buildOrchestratorPrompt();
    expect(p).toContain('v4 UUID');
    expect(p).toMatch(/flat or single-chapter/i);
    expect(p.toLowerCase()).toContain('never invent fields');
  });

  test('disabledAgents are stripped from <Agents> block', () => {
    const p = buildOrchestratorPrompt(new Set(['source-ingester']));
    expect(p).not.toContain('@source-ingester');
    expect(p).toContain('@outline-architect');
  });
});

describe('createCodioOrchestratorAgent', () => {
  test('returns expected shape', () => {
    const a = createCodioOrchestratorAgent('us.anthropic.claude-sonnet-4-6');
    expect(a.name).toBe('codio-orchestrator');
    expect(a.config.model).toBe('us.anthropic.claude-sonnet-4-6');
  });

  test('mode is primary (matches built-in build agent)', () => {
    const a = createCodioOrchestratorAgent();
    expect(a.config.mode).toBe('primary');
  });

  test('question permission is allow (enables interactive UI)', () => {
    const a = createCodioOrchestratorAgent();
    expect(a.config.permission?.question).toBe('allow');
  });

  test('temperature default 0.1', () => {
    const a = createCodioOrchestratorAgent();
    expect(a.config.temperature).toBe(0.1);
  });
});
