import { processTool, type ToolRequest } from './formatters.js';
self.onmessage = (event: MessageEvent<ToolRequest>) => {
  try { self.postMessage({ result: processTool(event.data) }); }
  catch (error) { self.postMessage({ error: error instanceof Error ? error.message : 'Unable to process this content.' }); }
};
