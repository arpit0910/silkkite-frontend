export function buildCiWorkflow(collectionFile = 'collection.json') {
  if (!/^[A-Za-z0-9_. /-]+$/.test(collectionFile) || collectionFile.startsWith('/') || collectionFile.split('/').some(value => !value || value === '..' || value === '.')) throw new Error('Use a relative collection file path without traversal or shell expressions.');
  return `# Publish the SilkKite backend Dockerfile as your runner image.
# Configure Actions variable SILKKITE_RUNNER_IMAGE and secret SILKKITE_ENVIRONMENT_JSON.
# Private registries require a docker login step. Review exported collections for embedded credentials.
name: SilkKite API checks
on:
  workflow_dispatch:
  push:
    branches: [main]
  pull_request:
permissions:
  contents: read
jobs:
  api-checks:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v6
        with:
          persist-credentials: false
      - name: Run API checks
        shell: bash
        env:
          RUNNER_IMAGE: \${{ vars.SILKKITE_RUNNER_IMAGE }}
          ENVIRONMENT_JSON: \${{ secrets.SILKKITE_ENVIRONMENT_JSON }}
          COLLECTION_FILE: ${JSON.stringify(collectionFile)}
        run: |
          set -euo pipefail
          [[ "$RUNNER_IMAGE" =~ ^[a-zA-Z0-9][a-zA-Z0-9._:/@-]*$ ]] || { echo "::error::Configure SILKKITE_RUNNER_IMAGE"; exit 1; }
          [[ -n "$ENVIRONMENT_JSON" ]] || { echo "::error::Configure SILKKITE_ENVIRONMENT_JSON"; exit 1; }
          umask 077
          mkdir -p "$RUNNER_TEMP/silkkite-reports"
          printf '%s' "$ENVIRONMENT_JSON" > "$RUNNER_TEMP/silkkite-environment.json"
          docker run --rm --user "$(id -u):$(id -g)" \\
            --volume "$GITHUB_WORKSPACE:/workspace:ro" \\
            --volume "$RUNNER_TEMP/silkkite-environment.json:/environment.json:ro" \\
            --volume "$RUNNER_TEMP/silkkite-reports:/reports" \\
            "$RUNNER_IMAGE" node dist/cli-run.js run "/workspace/$COLLECTION_FILE" \\
            --environment /environment.json --out-json /reports/results.json --out-junit /reports/junit.xml --min-pass-rate 100
      - name: Upload API reports
        if: always()
        uses: actions/upload-artifact@v7
        with:
          name: silkkite-api-reports
          path: \${{ runner.temp }}/silkkite-reports/
          retention-days: 7
      - name: Remove temporary credentials
        if: always()
        run: rm -f "$RUNNER_TEMP/silkkite-environment.json"
`;
}
