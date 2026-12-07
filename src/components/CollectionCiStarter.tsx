import { buildCiWorkflow } from '../api/ci-workflow.js';
import { useState } from 'react';
import { postpeckerApi } from '../api/client.js';
import { Button } from '../ui/index.js';

const RUNNER_SCRIPT = '#!/bin/sh\nset -eu\nmkdir -p reports\nnode silkkite-backend/dist/cli-run.js run collection.json --environment environment.json --out-json reports/results.json --out-junit reports/junit.xml --min-pass-rate 100\n';
function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: name.endsWith('.json') ? 'application/json' : 'text/plain' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); URL.revokeObjectURL(url);
}
export function CollectionCiStarter({ collectionId }: { collectionId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  return <section className="space-y-3 border-t border-[var(--pp-border)] pt-4" aria-label="CI starter">
    <h3 className="font-semibold">Take this collection into CI</h3><p className="text-[var(--pp-text-muted)]">For GitHub Actions, configure the SILKKITE_RUNNER_IMAGE repository variable to your published backend Docker image and the SILKKITE_ENVIRONMENT_JSON secret to your environment JSON. Save the workflow under .github/workflows/. Reports upload even when tests fail. Fork pull requests do not receive secrets.</p>
    <ol className="list-decimal space-y-1 pl-5 text-[var(--pp-text-muted)]"><li>Download both files beside the SilkKite backend checkout; install its dependencies and run its build.</li><li>Supply environment.json through CI secrets. Replace exported redacted credentials with variable references such as {'{{token}}'}.</li><li>Run <code>sh run-api-tests.sh</code>. Publish reports/junit.xml and reports/results.json with your CI provider.</li></ol>
    <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={async () => { setBusy(true); setError(''); try {
      const exported = await postpeckerApi.exportCollection(collectionId, 'postpecker-native');
      download('collection.json', JSON.stringify(exported.document, null, 2));
      setNote('Collection downloaded. Review headers, URLs, bodies and scripts for embedded credentials before committing. Scripts must be reviewed and approved; this starter does not approve them automatically.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not prepare collection.'); } finally { setBusy(false); } }}>{busy ? 'Preparing…' : 'Download CI collection'}</Button><Button size="sm" variant="secondary" onClick={() => download('silkkite-api.yml', buildCiWorkflow())}>Download GitHub Actions workflow</Button><Button size="sm" variant="secondary" onClick={() => download('run-api-tests.sh', RUNNER_SCRIPT)}>Download runner script</Button></div>
    {error && <p role="alert" className="text-rose-600 dark:text-rose-400">{error}</p>}{note && <p role="status" className="text-[var(--pp-text-muted)]">{note}</p>}
  </section>;
}
