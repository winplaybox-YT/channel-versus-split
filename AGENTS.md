# Notes for AI agents

- This public repo has no YouTube channel. No publish workflow, upload code, or publishing credentials.
- Do not commit private engines, secrets, `node_modules/`, or generated `public/`.
- Keep schedule, metadata, deterministic matchups and answer comments aligned with pinned Remotion.
- Workflows using secrets run only on schedule or workflow dispatch. Never push to `main`.
- Checks: `npm ci && npm run private && npm run check && ./scripts/golden.sh`.
