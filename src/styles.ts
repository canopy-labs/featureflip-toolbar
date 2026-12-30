export const STYLES = `
:host {
  /* The page's own CSS can match this element and beats a normal :host rule. */
  all: initial !important;
  position: fixed !important;
  bottom: calc(16px + var(--slot, 0) * 44px) !important;
  right: 16px !important;
  z-index: 2147483647 !important;
  color-scheme: light dark !important;
  font: 13px/1.45 system-ui, sans-serif !important;
  --bg: #fff;
  --fg: #18181b;
  --muted: #5f5f68;
  --line: #e4e4e7;
  --field: #fff;
  --accent: #2563eb;
  --on-accent: #fff;
  --active: #b45309;
  --error: #b91c1c;
}
:host([data-position='bottom-left']) { right: auto !important; left: 16px !important; }
@media (prefers-color-scheme: dark) {
  :host {
    --bg: #18181b;
    --fg: #fafafa;
    --muted: #a1a1aa;
    --line: #3f3f46;
    --field: #27272a;
    --accent: #60a5fa;
    --on-accent: #18181b;
    --active: #fbbf24;
    --error: #fca5a5;
  }
}
@media print { :host { display: none !important; } }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
button, input, textarea, select { font: inherit; color: inherit; }
button { cursor: pointer; }
.panel:focus { outline: none; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.launcher {
  display: block;
  margin-left: auto;
  padding: 7px 14px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--bg);
  color: var(--fg);
  box-shadow: 0 2px 8px rgb(0 0 0 / .18);
}
:host([data-position='bottom-left']) .launcher { margin-left: 0; }
.launcher.active { border-color: var(--active); color: var(--active); font-weight: 600; }
.panel {
  display: flex;
  flex-direction: column;
  width: min(380px, calc(100vw - 32px));
  max-height: min(560px, calc(100vh - 90px));
  margin-bottom: 8px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
  color: var(--fg);
  box-shadow: 0 8px 30px rgb(0 0 0 / .22);
}
.head { padding: 12px 14px; border-bottom: 1px solid var(--line); }
.title { display: flex; align-items: center; gap: 8px; }
.title strong { flex: 1; font-size: 14px; }
.note, .meta, .empty { color: var(--muted); font-size: 12px; }
.note { margin: 2px 0 10px; }
.empty { margin: 0; padding: 16px 14px; }
.plain { padding: 3px 8px; border: 1px solid var(--line); border-radius: 6px; background: none; }
.plain:disabled { opacity: .45; cursor: default; }
input, textarea, select {
  min-width: 0;
  padding: 5px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--field);
}
.filter { width: 100%; }
.list { margin: 0; padding: 0; overflow-y: auto; list-style: none; }
.row { padding: 9px 14px; border-bottom: 1px solid var(--line); }
.row:last-child { border-bottom: 0; }
.main { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.key { flex: 1 1 130px; min-width: 0; overflow-wrap: anywhere; font-family: ui-monospace, monospace; font-size: 12px; }
.field { flex: 0 1 170px; width: 170px; }
textarea.field { flex: 1 1 100%; width: 100%; min-height: 54px; resize: vertical; font-family: ui-monospace, monospace; font-size: 12px; }
[aria-invalid] { border-color: var(--error); }
.meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 3px; overflow-wrap: anywhere; }
.overridden .meta span { color: var(--active); }
.reset { flex: none; padding: 0 2px; border: 0; background: none; color: var(--accent); text-decoration: underline; }
.error { margin: 0; color: var(--error); font-size: 12px; }
[role=switch] { position: relative; flex: none; width: 36px; height: 20px; padding: 0; border: 1px solid var(--muted); border-radius: 999px; background: var(--field); }
[role=switch]::after { content: ''; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--muted); }
[role=switch][aria-checked=true] { border-color: var(--accent); background: var(--accent); }
[role=switch][aria-checked=true]::after { left: 18px; background: var(--on-accent); }
`;
