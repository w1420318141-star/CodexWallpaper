'use strict';
/** Minimal CDP client over the local Chrome DevTools endpoint. */
class CdpClient {
  constructor(port, { log = () => {} } = {}) {
    this.port = Number(port);
    this.log = log;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Set();
  }

  async findTarget(timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    let lastError = null;
    while (Date.now() < deadline) {
      try {
        const targets = await fetch(`http://127.0.0.1:${this.port}/json/list`, { cache: 'no-store' }).then((response) => response.json());
        const page = targets.find((target) => target.type === 'page' && String(target.url).startsWith('app://'))
          || targets.find((target) => target.type === 'page');
        if (page?.webSocketDebuggerUrl) return page;
      } catch (error) {
        lastError = error;
      }
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    throw new Error(`Codex CDP page not found on port ${this.port}${lastError ? `: ${lastError.message}` : ''}`);
  }

  async connect(target = null) {
    const page = target || await this.findTarget();
    this.targetId = page.id;
    this.ws = new WebSocket(page.webSocketDebuggerUrl);
    this.ws.onmessage = (event) => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message.id && this.pending.has(message.id)) {
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error(message.error.message || JSON.stringify(message.error)));
        else pending.resolve(message.result);
        return;
      }
      if (message.method) for (const listener of this.listeners) listener(message);
    };
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = () => reject(new Error('CDP WebSocket connection failed'));
    });
    this.ws.onclose = () => {
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error('CDP connection closed'));
      }
      this.pending.clear();
      this.log('CDP connection closed');
    };
    await this.call('Page.enable');
    await this.call('Runtime.enable');
    try { await this.call('Page.setBypassCSP', { enabled: true }); } catch { /* older Chromium */ }
    return page;
  }

  call(method, params = {}, timeoutMs = 30000) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return Promise.reject(new Error('CDP is not connected'));
    const id = this.nextId++;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
    });
  }

  async evaluate(expression, { awaitPromise = false, returnByValue = true, timeoutMs = 30000 } = {}) {
    const result = await this.call('Runtime.evaluate', { expression, awaitPromise, returnByValue }, timeoutMs);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || 'page evaluation failed');
    return result.result?.value;
  }

  onEvent(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  close() { try { this.ws?.close(); } catch { /* ignore */ } this.ws = null; }
}

module.exports = { CdpClient };
