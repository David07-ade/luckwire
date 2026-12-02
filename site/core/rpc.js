/* A monitored JSON-RPC transport for ethers v6: timeout, retry with backoff,
   failover across endpoints (a failed endpoint sits out for 30 s), and a
   metrics record for every round trip. Drop-in for ethers.JsonRpcProvider. */
(() => {
  'use strict';
  const { ethers } = window;
  const TIMEOUT = 10000, COOLDOWN = 30000;

  class MonitoredProvider extends ethers.JsonRpcProvider {
    constructor(urls, chainId, metrics) {
      super(urls[0], chainId, { staticNetwork: true, batchMaxCount: 20, batchStallTime: 15 });
      this.urls = urls; this.metrics = metrics; this.benched = new Map();
    }
    pickOrder() {
      const now = Date.now();
      const good = this.urls.filter((u) => (this.benched.get(u) || 0) < now);
      return good.length ? good.concat(this.urls.filter((u) => !good.includes(u))) : [...this.urls];
    }
    async _send(payload) {
      const list = Array.isArray(payload) ? payload : [payload];
      const method = list[0].method + (list.length > 1 ? ` +${list.length - 1}` : '');
      const order = this.pickOrder();
      let lastErr;
      for (let attempt = 0; attempt < order.length + 1; attempt++) {
        const url = order[attempt % order.length];
        const t0 = performance.now();
        const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), TIMEOUT);
        try {
          const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: ctl.signal });
          if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
          if (!res.ok) { // 4xx is the request's fault, not the endpoint's: no failover
            const err = new Error(`server response ${res.status}`); err.noRetry = true; throw err;
          }
          const body = await res.json();
          const ms = Math.round(performance.now() - t0);
          const rpcErr = (Array.isArray(body) ? body : [body]).find((r) => r.error);
          this.metrics?.call({ method, ms, ok: true, url: host(url), rpcError: rpcErr ? rpcErr.error.message?.slice(0, 80) : undefined, retry: attempt || undefined });
          return Array.isArray(body) ? body : [body];
        } catch (e) {
          const ms = Math.round(performance.now() - t0);
          const msg = e.name === 'AbortError' ? 'timeout' : e.message;
          this.metrics?.call({ method, ms, ok: false, url: host(url), err: msg, retry: attempt || undefined });
          lastErr = e;
          if (e.noRetry) break;
          this.benched.set(url, Date.now() + COOLDOWN);
          await new Promise((r) => setTimeout(r, 250 * 2 ** attempt));
        } finally { clearTimeout(timer); }
      }
      throw lastErr;
    }
  }
  const host = (u) => { try { return new URL(u).host; } catch { return u; } };
  window.LWRpc = { MonitoredProvider };
})();
