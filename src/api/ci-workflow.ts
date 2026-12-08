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

export function buildSpecCiWorkflow() {
  return `# Commit specs/openapi.yaml, specs/baseline.yaml and design-rules.json.
# Configure SILKKITE_RUNNER_IMAGE to your published SilkKite backend image (prefer an immutable digest).
# Include collection.json to identify affected saved requests. No API requests or scripts run here.
name: SilkKite API release review
on:
  workflow_dispatch:
  pull_request:
    paths: ['specs/**', 'design-rules.json', 'collection.json']
permissions:
  contents: read
jobs:
  release-review:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 0
          persist-credentials: false
      - name: Compare against the target branch baseline
        shell: bash
        env:
          RUNNER_IMAGE: \${{ vars.SILKKITE_RUNNER_IMAGE }}
          BASE_REF: \${{ github.event.pull_request.base.sha || github.sha }}
        run: |
          set -euo pipefail
          [[ "$RUNNER_IMAGE" =~ ^[a-zA-Z0-9][a-zA-Z0-9._:/@-]*$ ]] || { echo "::error::Configure SILKKITE_RUNNER_IMAGE"; exit 1; }
          [[ "$BASE_REF" =~ ^[a-fA-F0-9]{40,64}$ ]] || exit 1
          mkdir -p "$RUNNER_TEMP/release-review"
          git show "$BASE_REF:specs/baseline.yaml" > "$RUNNER_TEMP/baseline.yaml"
          git show "$BASE_REF:design-rules.json" > "$RUNNER_TEMP/design-rules.json"
          EXTRA_ARGS=()
          [[ ! -f collection.json ]] || EXTRA_ARGS+=(--collection /workspace/collection.json)
          docker run --rm --user "$(id -u):$(id -g)" \\
            --volume "$GITHUB_WORKSPACE:/workspace:ro" \\
            --volume "$RUNNER_TEMP/baseline.yaml:/baseline.yaml:ro" \\
            --volume "$RUNNER_TEMP/design-rules.json:/design-rules.json:ro" \\
            --volume "$RUNNER_TEMP/release-review:/reports" \\
            "$RUNNER_IMAGE" node dist/cli-run.js check-spec /workspace/specs/openapi.yaml \\
            --baseline /baseline.yaml --rules /design-rules.json --out-json /reports/review.json "\${EXTRA_ARGS[@]}"
      - name: Upload release review
        if: always()
        uses: actions/upload-artifact@v7
        with:
          name: silkkite-release-review
          path: \${{ runner.temp }}/release-review/
          retention-days: 7
`;
}
