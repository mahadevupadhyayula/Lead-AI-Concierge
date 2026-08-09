import { LitElement, css, html } from 'lit';
import type { ConciergeConfig, FunnelStep } from '@lead-ai-concierge/shared';

type Answers = Record<string, string | string[]>;
const storageKey = 'lead-ai-concierge:session';
export class WorkflowAuditConcierge extends LitElement {
  static properties = {
    openState: { state: true },
    index: { state: true },
    answers: { state: true },
    otherText: { state: true },
    config: { state: true },
  };
  static styles = css`
    :host {
      font: inherit;
      color: #111827;
    }
    button,
    input {
      font: inherit;
    }
    dialog {
      border: 0;
      border-radius: 16px;
      max-width: 520px;
      width: calc(100vw - 32px);
      padding: 0;
      box-shadow: 0 20px 50px #0005;
    }
    dialog::backdrop {
      background: #11182799;
    }
    .shell {
      padding: 24px;
    }
    .progress {
      height: 6px;
      background: #e5e7eb;
      border-radius: 9px;
    }
    .progress i {
      display: block;
      height: 100%;
      background: var(--concierge-accent, #2563eb);
      border-radius: inherit;
    }
    .choices {
      display: grid;
      gap: 10px;
    }
    .choice {
      padding: 13px;
      text-align: left;
      border: 1px solid #d1d5db;
      border-radius: 10px;
      background: white;
      cursor: pointer;
    }
    .choice[aria-pressed='true'] {
      border-color: #2563eb;
      background: #eff6ff;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin-top: 20px;
    }
    .warning {
      font-size: 0.83rem;
      color: #4b5563;
    }
    button:focus-visible,
    input:focus-visible {
      outline: 3px solid #f59e0b;
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
      * {
        scroll-behavior: auto;
      }
    }
  `;
  openState = false;
  index = 0;
  answers: Answers = {};
  otherText = '';
  config?: ConciergeConfig;
  connectedCallback() {
    super.connectedCallback();
    this.load();
  }
  async load() {
    const inline = this.getAttribute('config');
    if (inline) {
      this.config = JSON.parse(inline);
      return;
    }
    const base = this.getAttribute('api-base-url');
    const site = this.getAttribute('site-id');
    if (base && site) {
      const r = await fetch(`${base}/v1/config/${site}`);
      if (r.ok) this.config = await r.json();
    }
  }
  open() {
    this.openState = true;
    this.updateComplete.then(() => this.renderRoot.querySelector('dialog')?.showModal());
  }
  close() {
    this.openState = false;
    this.renderRoot.querySelector('dialog')?.close();
  }
  reset() {
    this.index = 0;
    this.answers = {};
    this.otherText = '';
    sessionStorage.removeItem(storageKey);
  }
  get step() {
    return this.config?.steps[this.index];
  }
  save() {
    sessionStorage.setItem(
      storageKey,
      JSON.stringify({ expires: Date.now() + 86400000, index: this.index, answers: this.answers }),
    );
  }
  restore() {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.expires > Date.now()) {
      this.index = saved.index;
      this.answers = saved.answers;
    } else sessionStorage.removeItem(storageKey);
  }
  select(value: string) {
    const s = this.step!;
    if (s.type === 'multi_select') {
      const old = (this.answers[s.id] as string[] | undefined) ?? [];
      this.answers = {
        ...this.answers,
        [s.id]: old.includes(value) ? old.filter((v) => v !== value) : [...old, value],
      };
    } else this.answers = { ...this.answers, [s.id]: value };
    this.requestUpdate();
  }
  next() {
    const s = this.step!;
    const v = this.answers[s.id];
    if (!v || (Array.isArray(v) && !v.length)) return;
    if ((Array.isArray(v) ? v : [v]).includes('other') && this.otherText.trim()) {
      this.answers = { ...this.answers, [`${s.id}_other_text`]: this.otherText.trim() };
      this.otherText = '';
    } else if ((Array.isArray(v) ? v : [v]).includes('other')) {
      this.requestUpdate();
      return;
    }
    if (this.index === this.config!.steps.length - 1) {
      sessionStorage.removeItem(storageKey);
      this.dispatchEvent(
        new CustomEvent('workflow-audit:completed', {
          bubbles: true,
          composed: true,
          detail: { answers: this.answers },
        }),
      );
      window.open(this.config!.bookingUrl, '_blank', 'noopener');
      this.close();
      return;
    }
    this.index++;
    this.save();
  }
  renderInput(s: FunnelStep) {
    if (s.type === 'text' || s.type === 'email')
      return html`<input
        aria-label=${s.prompt}
        type=${s.type === 'email' ? 'email' : 'text'}
        required
        .value=${(this.answers[s.id] as string) ?? ''}
        @input=${(e: Event) => (this.answers = { ...this.answers, [s.id]: (e.target as HTMLInputElement).value })}
      />`;
    const selected = this.answers[s.id];
    const other = Array.isArray(selected) ? selected.includes('other') : selected === 'other';
    return html`<div class="choices" role=${s.type === 'multi_select' ? 'group' : 'radiogroup'}>
        ${s.options!.map((o) => html`<button class="choice" aria-pressed=${Array.isArray(selected) ? selected.includes(o.id) : selected === o.id} @click=${() => this.select(o.id)}>${o.label}</button>`)}
      </div>
      ${other ? html`<input aria-label="Tell me a little more" placeholder="Tell me a little more in a sentence or two." .value=${this.otherText} @input=${(e: Event) => (this.otherText = (e.target as HTMLInputElement).value)} />` : ''}`;
  }
  render() {
    if (!this.config) return html``;
    const s = this.step!;
    return html`<dialog aria-label="Lead AI Concierge" @close=${() => (this.openState = false)}>
      <div class="shell">
        <button aria-label="Close" @click=${this.close}>×</button>
        <div class="progress">
          <i style=${`width:${((this.index + 1) / this.config.steps.length) * 100}%`}></i>
        </div>
        <p>${this.config.brandName}</p>
        <h2>${s.prompt}</h2>
        ${this.renderInput(s)}
        <p class="warning">
          Do not include passwords, API keys, confidential customer data, or sensitive internal
          records.
        </p>
        <div class="row">
          <button
            ?disabled=${this.index === 0}
            @click=${() => {
              this.index--;
              this.save();
            }}
          >
            Back</button
          ><button @click=${() => this.next()}>
            ${this.index === this.config!.steps.length - 1 ? 'Book a call' : 'Continue'}
          </button>
        </div>
        <a href=${this.config.bookingUrl} target="_blank" rel="noopener"
          >You can book directly instead</a
        >
      </div>
    </dialog>`;
  }
}
customElements.define('workflow-audit-concierge', WorkflowAuditConcierge);
