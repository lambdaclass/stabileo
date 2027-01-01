// A host page that speaks the MCP Apps protocol, as Claude or ChatGPT do. The page that opens it exposes
// `report` (every message of the view) and `callServer`.
export const hostPage = (locale) => `<!DOCTYPE html><html><body style="margin:0;background:#f4f4f5;font:13px system-ui">
<iframe id="v" style="width:860px;height:480px;border:1px solid #ddd;border-radius:10px;margin:20px;background:#fff"></iframe>
<script>
  const frame = document.getElementById('v');
  window.addEventListener('message', (e) => {
    const m = e.data; if (!m || m.jsonrpc !== '2.0') return;
    window.report(JSON.stringify({ method: m.method, params: m.params }));
    if (m.method === 'ui/initialize') frame.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2026-01-26', hostInfo: { name: 'harness', version: '0' }, hostCapabilities: { openLinks: {}, serverTools: {} }, hostContext: { theme: window.theme || 'light', locale: '${locale}', displayMode: 'inline', containerDimensions: { maxHeight: 480 } } } }, '*');
    else if (m.method === 'tools/call') window.callServer(m.params).then((r) => frame.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, result: r }, '*'));
    else if (m.id !== undefined) frame.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, result: {} }, '*');
    if (m.method === 'ui/notifications/initialized') window.initialized = true;
    if (m.method === 'ui/notifications/size-changed') frame.style.height = Math.min(480, m.params.height) + 'px';
  });
  window.sendResult = (r) => frame.contentWindow.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: r }, '*');
</script></body></html>`;
