# PMP Multi-Agent Setup

This workspace defines custom GitHub Copilot agents for the Placement Management Platform (PMP) SPC Internal Tool.

## Agent Files
- .github/agents/ORCH-001.agent.md
- .github/agents/BE-001.agent.md
- .github/agents/BE-002.agent.md
- .github/agents/BE-003.agent.md
- .github/agents/FE-001.agent.md
- .github/agents/FE-002.agent.md
- .github/agents/QA-001.agent.md

## Recommended Flow
1. Start with ORCH-001 to plan and delegate phase work.
2. Run Phase 0 in parallel: BE-001, BE-002, FE-001.
3. Run Phase 1: BE-003.
4. Run Phase 2: FE-002.
5. Run Phase 3: QA-001.

## Phase Gates
- TypeScript compile passes (tsc --noEmit)
- ESLint passes
- Status engine tests pass with 100 percent coverage
- No hardcoded secrets

## Non-Negotiable Rules
- Uploads always preview before commit.
- Unrecognized IDs always persist in unresolved_ids.
- PLACED is terminal for CSV-driven updates.
- Status engine is pure and has no Firestore calls.
- Multi-document writes use Firestore transactions.
- Activity log is immutable.
- CR scope is restricted to assigned companies.
- student_id normalization is trim plus lowercase.

## Notes
- Source docs are in DOCS: SRS, System Design, and UI/UX DRD.
- Update each agent file if responsibilities or constraints change.
