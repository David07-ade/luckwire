/* Wallet: OKX Wallet / injected provider, X Layer chain switch, tx sending. */
(() => {
  'use strict';
  const { C, ethers } = window.LW;
  const { short } = window.LWU;
  const toast = (m, k) => window.LWNotify.toast(m, k);
  let account = null;
  const subs = new Set();
  const injected = () => window.okxwallet || window.ethereum || null;

  async function connect() {
    const eth = injected();
    if (!eth) { toast('No wallet found. Open this page in the OKX Wallet app, or install OKX Wallet.', 'bad'); throw new Error('no wallet'); }
    const [a] = await eth.request({ method: 'eth_requestAccounts' });
    const want = '0x' + C.chainId.toString(16);
    if ((await eth.request({ method: 'eth_chainId' })) !== want) {
      try { await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] }); }
      catch (e) {
        if (e.code !== 4902 && e?.data?.originalError?.code !== 4902) throw e;
        await eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId: want, chainName: C.chainName, rpcUrls: [C.rpc], blockExplorerUrls: [C.explorer], nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 } }] });
      }
    }
    set(ethers.getAddress(a));
    return account;
  }
  function set(a) {
    account = a;
    const b = document.getElementById('connect'); if (b) b.textContent = a ? short(a) : 'Connect';
    subs.forEach((f) => f(a));
  }
  async function signer() { if (!account) await connect(); return new ethers.BrowserProvider(injected(), 'any').getSigner(account); }
  async function send(label, fn) {
    toast(`${label}: confirm in your wallet…`);
    const tx = await fn();
    toast(`${label}: waiting for X Layer…`);
    const rc = await tx.wait();
    if (rc.status !== 1) throw new Error(`${label} failed`);
    return rc;
  }
  function init() {
    const eth = injected();
    if (eth?.on) eth.on('accountsChanged', (a) => set(a[0] ? ethers.getAddress(a[0]) : null));
    if (eth) eth.request({ method: 'eth_accounts' }).then((a) => a[0] && set(ethers.getAddress(a[0]))).catch(() => {});
  }
  window.LWWallet = { connect, signer, send, init, account: () => account, onChange: (f) => (subs.add(f), () => subs.delete(f)), injected };
})();
