# Agent Toolkit for AWS: install record

Installed for this project on 26 December 2026, before the first line of the app was written:

```
$ claude plugin marketplace add aws/agent-toolkit-for-aws --scope project
√ Successfully added marketplace: agent-toolkit-for-aws (declared in project settings)
$ claude plugin install aws-core@agent-toolkit-for-aws --scope project
√ Successfully installed plugin: aws-core@agent-toolkit-for-aws (scope: project)

$ claude plugin list
  > aws-core@agent-toolkit-for-aws
    Version: 1.5.0
    Scope: project
    Status: √ enabled
```

Claude Code's own record (`~/.claude/plugins/installed_plugins.json`):

```json
"aws-core@agent-toolkit-for-aws": [{
  "scope": "project",
  "version": "1.5.0",
  "installedAt": "2026-12-26T03:22:17.253Z",
  "gitCommitSha": "554ab0a7d67c5f12181c09873c1cf19afa3b270a"
}]
```

The `aws-amplify` skill is part of that plugin. The files of the skill used here, and what they led to:

| Skill file | In this repository |
|---|---|
| `SKILL.md`, "Gen 3 or Gen 2: Decide First" | Gen 3, with `amplify.jsonc` |
| `backend-local-setup.md` | `aws amplifygen3 local init --type fullstack` wrote `amplify.jsonc` and added the client SDK |
| `backend-migrations-create.md` | `aws amplifygen3 local migration create` named the file in `migrations/`; `text` owner column, index, grants, row level security and four policies in one file |
| `backend-auth-policies.md` | `shared_piece()`: one row by random id, no grant for signed-out visitors |
| `backend-page-with-login.md` | The `define` block in `vite.config.js` and the single client in `src/backend.js` |
