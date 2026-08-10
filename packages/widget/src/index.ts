import { LitElement, css, html } from 'lit';
import {
  prefillAnswersFromQuery,
  type ConciergeConfig,
  type FunnelStep,
} from '@lead-ai-concierge/shared';

type Answer = string | string[];
type Answers = Record<string, Answer>;
type Contact = { name: string; email: string; company: string };
type Persisted = {
  expires: number;
  index: number;
  answers: Answers;
  otherAnswers: Record<string, string>;
  consent: boolean;
};

export interface MockLeadAdapter {
  createLead(input: {
    answers: Answers;
    otherAnswers: Record<string, string>;
    contact: Contact;
  }): Promise<{ id: string; summary?: string; leadToken?: string }>;
}

/** Deliberately local-only adapter used by the widget and demo. */
export const mockLeadAdapter: MockLeadAdapter = {
  async createLead() {
    await new Promise((resolve) => window.setTimeout(resolve, 180));
    return { id: `mock_${Date.now().toString(36)}` };
  },
};

const storageKey = 'lead-ai-concierge:session';
const DAY = 24 * 60 * 60 * 1000;
const focusable =
  'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export class WorkflowAuditConcierge extends LitElement {
  static properties = {
    openState: { state: true },
    index: { state: true },
    answers: { state: true },
    otherAnswers: { state: true },
    consent: { state: true },
    submitted: { state: true },
    booking: { state: true },
    error: { state: true },
    config: { state: true },
  };
  static styles = css`
    :host {
      font-family: Inter, ui-sans-serif, system-ui, sans-serif;
      color: #172033;
    }
    * {
      box-sizing: border-box;
    }
    button,
    input {
      font: inherit;
    }
    .cta,
    .primary {
      background: var(--concierge-accent, #2457d6);
      color: white;
      border: 0;
      border-radius: 10px;
      cursor: pointer;
      font-weight: 700;
      padding: 12px 17px;
    }
    .cta {
      font-size: 1rem;
    }
    dialog {
      border: 0;
      border-radius: 18px;
      box-shadow: 0 24px 70px #07112e66;
      max-width: 580px;
      padding: 0;
      width: min(580px, calc(100vw - 32px));
    }
    dialog::backdrop {
      background: #07112e99;
    }
    .shell {
      padding: 24px;
    }
    .top {
      align-items: center;
      display: flex;
      gap: 14px;
      justify-content: space-between;
    }
    .brand {
      color: #536078;
      font-size: 0.9rem;
      font-weight: 700;
      margin: 0;
    }
    .icon {
      background: transparent;
      border: 0;
      border-radius: 8px;
      cursor: pointer;
      font-size: 1.5rem;
      line-height: 1;
      padding: 6px 9px;
    }
    .progress {
      background: #e6eaf2;
      border-radius: 99px;
      height: 7px;
      margin: 18px 0 8px;
      overflow: hidden;
    }
    .progress > i {
      background: var(--concierge-accent, #2457d6);
      display: block;
      height: 100%;
      transition: width 0.18s ease;
    }
    .count {
      color: #68748b;
      font-size: 0.83rem;
      margin: 0;
    }
    h2 {
      font-size: 1.35rem;
      line-height: 1.3;
      margin: 22px 0 16px;
    }
    .choices {
      display: grid;
      gap: 10px;
    }
    .choice {
      background: #fff;
      border: 1px solid #c9d1df;
      border-radius: 12px;
      color: #172033;
      cursor: pointer;
      font-weight: 650;
      min-height: 52px;
      padding: 13px 15px;
      text-align: left;
    }
    .choice[aria-pressed='true'] {
      background: #edf3ff;
      border-color: var(--concierge-accent, #2457d6);
      box-shadow: inset 0 0 0 1px var(--concierge-accent, #2457d6);
    }
    input[type='text'],
    input[type='email'] {
      border: 1px solid #aeb9ca;
      border-radius: 10px;
      min-height: 48px;
      padding: 11px 12px;
      width: 100%;
    }
    iframe {
      border: 0;
      height: 420px;
      margin-top: 12px;
      width: 100%;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin: 12px 0 2px;
    }
    .chip {
      background: #edf3ff;
      border-radius: 99px;
      color: #1744b2;
      font-size: 0.87rem;
      padding: 5px 10px;
    }
    .consent {
      align-items: flex-start;
      display: flex;
      font-size: 0.93rem;
      gap: 10px;
      line-height: 1.35;
      margin-top: 16px;
    }
    .consent input {
      margin-top: 3px;
    }
    .error {
      color: #b42318;
      font-size: 0.9rem;
      margin: 10px 0 0;
    }
    .warning {
      color: #5f6b80;
      font-size: 0.8rem;
      line-height: 1.4;
      margin: 18px 0 0;
    }
    .actions {
      align-items: center;
      display: flex;
      gap: 10px;
      justify-content: space-between;
      margin-top: 18px;
    }
    .secondary {
      background: #fff;
      border: 1px solid #aeb9ca;
      border-radius: 10px;
      cursor: pointer;
      padding: 11px 15px;
    }
    .secondary:disabled {
      cursor: default;
      opacity: 0.45;
    }
    .links {
      display: flex;
      gap: 14px;
      margin-top: 16px;
    }
    a {
      color: #1744b2;
      font-size: 0.88rem;
    }
    .summary {
      background: #f4f7fc;
      border: 1px solid #dbe3f0;
      border-radius: 12px;
      line-height: 1.5;
      padding: 14px;
    }
    .summary h3 {
      margin: 0 0 8px;
    }
    button:focus-visible,
    input:focus-visible,
    a:focus-visible {
      outline: 3px solid #f4a51c;
      outline-offset: 3px;
    }
    @media (prefers-reduced-motion: reduce) {
      *,
      .progress > i {
        scroll-behavior: auto;
        transition: none !important;
      }
    }
    @media (max-width: 600px) {
      dialog {
        border-radius: 18px 18px 0 0;
        bottom: 0;
        inset: auto 0 0;
        margin: 0;
        max-width: none;
        max-height: 92dvh;
        position: fixed;
        width: 100vw;
      }
      .shell {
        max-height: 92dvh;
        overflow-y: auto;
        padding: 20px;
      }
      .actions {
        align-items: stretch;
        flex-direction: column-reverse;
      }
      .actions button {
        width: 100%;
      }
      iframe {
        height: 360px;
      }
    }
  `;
  openState = false;
  index = 0;
  answers: Answers = {};
  otherAnswers: Record<string, string> = {};
  consent = false;
  submitted = false;
  booking = false;
  config?: ConciergeConfig;
  adapter: MockLeadAdapter = mockLeadAdapter;
  error = '';
  private returnFocus?: HTMLElement;
  private queryPrefilled = false;
  private lead?: { id: string; summary?: string; leadToken?: string };
  connectedCallback() {
    super.connectedCallback();
    this.loadConfig();
    this.restore();
  }
  protected updated(changed: Map<string, unknown>) {
    if (changed.has('config')) this.applyQueryPrefill();
  }
  private loadConfig() {
    const raw = this.getAttribute('config');
    if (!raw) return;
    try {
      this.config = JSON.parse(raw) as ConciergeConfig;
    } catch {
      this.error = 'The concierge configuration is invalid.';
    }
  }
  private applyQueryPrefill() {
    if (!this.config || this.queryPrefilled) return;
    this.queryPrefilled = true;
    const prefilled = prefillAnswersFromQuery(this.config, window.location.search);
    this.answers = { ...prefilled, ...this.answers };
  }
  open() {
    if (!this.config) this.loadConfig();
    this.returnFocus = document.activeElement as HTMLElement;
    this.openState = true;
    this.updateComplete.then(() => {
      const dialog = this.dialog;
      if (dialog && !dialog.open) dialog.showModal();
      (this.renderRoot.querySelector('.icon') as HTMLElement)?.focus();
    });
  }
  close() {
    this.openState = false;
    if (this.dialog?.open) this.dialog.close();
    this.returnFocus?.focus();
  }
  reset() {
    this.index = 0;
    this.answers = {};
    this.otherAnswers = {};
    this.consent = false;
    this.submitted = false;
    this.booking = false;
    this.lead = undefined;
    this.error = '';
    sessionStorage.removeItem(storageKey);
  }
  private get dialog() {
    return this.renderRoot.querySelector('dialog');
  }
  private get step() {
    return this.config?.steps[this.index];
  }
  private save() {
    const state: Persisted = {
      expires: Date.now() + DAY,
      index: this.index,
      answers: this.answers,
      otherAnswers: this.otherAnswers,
      consent: this.consent,
    };
    sessionStorage.setItem(storageKey, JSON.stringify(state));
  }
  private restore() {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as Persisted;
      if (saved.expires > Date.now()) {
        this.index = saved.index;
        this.answers = saved.answers ?? {};
        this.otherAnswers = saved.otherAnswers ?? {};
        this.consent = saved.consent ?? false;
      } else sessionStorage.removeItem(storageKey);
    } catch {
      sessionStorage.removeItem(storageKey);
    }
  }
  private selected(step: FunnelStep) {
    const value = this.answers[step.id];
    return Array.isArray(value) ? value : value ? [value] : [];
  }
  private select(value: string) {
    const step = this.step!;
    const prior = this.selected(step);
    const selected =
      step.type === 'multi_select'
        ? prior.includes(value)
          ? prior.filter((item) => item !== value)
          : [...prior, value]
        : [value];
    const keepsOther =
      'options' in step &&
      selected.some((id) => step.options.some((option) => option.id === id && option.allowsOther));
    const remainingOtherAnswers = { ...this.otherAnswers };
    delete remainingOtherAnswers[step.id];
    this.answers = { ...this.answers, [step.id]: step.type === 'multi_select' ? selected : value };
    this.otherAnswers = keepsOther ? this.otherAnswers : remainingOtherAnswers;
    this.error = '';
    this.save();
  }
  private hasOther(step: FunnelStep) {
    return (
      'options' in step &&
      this.selected(step).some((value) =>
        step.options.some((option) => option.id === value && option.allowsOther),
      )
    );
  }
  private validStep(step: FunnelStep) {
    const value = this.answers[step.id];
    const empty =
      !value ||
      (Array.isArray(value) && !value.length) ||
      (typeof value === 'string' && !value.trim());
    if (empty) return !step.required;
    if (step.type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value as string);
    return true;
  }
  private async next() {
    const step = this.step;
    if (!step) return;
    if (!this.validStep(step)) {
      this.error =
        step.type === 'email'
          ? 'Enter a valid work email.'
          : 'Please provide an answer to continue.';
      return;
    }
    if (this.hasOther(step) && !this.otherAnswers[step.id]?.trim()) {
      this.error = 'Tell us a little more to continue.';
      return;
    }
    if (this.index < this.config!.steps.length - 1) {
      this.index++;
      this.error = '';
      this.save();
      return;
    }
    if (!this.consent) {
      this.error = 'Please confirm consent before creating your lead.';
      return;
    }
    const contact = {
      name: String(this.answers.name ?? ''),
      email: String(this.answers.email ?? ''),
      company: String(this.answers.company ?? ''),
    };
    this.error = '';
    try {
      this.lead = await this.adapter.createLead({
        answers: this.answers,
        otherAnswers: this.otherAnswers,
        contact,
      });
      this.submitted = true;
      sessionStorage.removeItem(storageKey);
      this.dispatchEvent(
        new CustomEvent('workflow-audit:completed', {
          bubbles: true,
          composed: true,
          detail: { answers: this.answers, otherAnswers: this.otherAnswers, contact },
        }),
      );
    } catch {
      this.error = 'We could not create the lead. Please try direct booking instead.';
    }
  }
  private beginBooking() {
    this.booking = true;
    if (this.lead?.leadToken) void this.recordBookingOpened();
  }
  private async recordBookingOpened() {
    if (!this.lead?.leadToken || !this.config) return;
    try {
      const response = await fetch(
        `${this.config.apiBaseUrl.replace(/\/$/, '')}/v1/leads/${this.lead.id}/events`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            leadToken: this.lead.leadToken,
            status: 'booking_opened',
            occurredAt: new Date().toISOString(),
          }),
        },
      );
      if (!response.ok) throw new Error('booking_event_failed');
    } catch {
      /* Event telemetry never blocks scheduling or its direct-booking recovery path. */
    }
  }
  private back() {
    if (this.submitted) {
      this.submitted = false;
      this.booking = false;
      this.index = this.config!.steps.length - 1;
    } else if (this.index > 0) this.index--;
    this.error = '';
    this.save();
  }
  private onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = Array.from(this.renderRoot.querySelectorAll<HTMLElement>(focusable));
    const first = items[0],
      last = items.at(-1);
    if (!first || !last) return;
    const active = (this.renderRoot as ShadowRoot).activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }
  private optionLabel(step: FunnelStep, id: string) {
    return 'options' in step ? (step.options.find((option) => option.id === id)?.label ?? id) : id;
  }
  private renderControl(step: FunnelStep) {
    if (step.type === 'text' || step.type === 'email')
      return html`<input
        type=${step.type === 'email' ? 'email' : 'text'}
        aria-label=${step.prompt}
        ?required=${step.required}
        autocomplete=${step.id === 'name' ? 'name' : step.id === 'email' ? 'email' : step.id === 'company' ? 'organization' : 'off'}
        .value=${String(this.answers[step.id] ?? '')}
        @input=${(event: Event) => {
          this.answers = { ...this.answers, [step.id]: (event.target as HTMLInputElement).value };
          this.save();
        }}
      />`;
    const active = this.selected(step);
    return html`<div
        class="choices"
        role="group"
        aria-label=${step.prompt}
        aria-required=${step.required ? 'true' : 'false'}
      >
        ${step.options!.map((option) => html`<button class="choice" aria-pressed=${active.includes(option.id)} @click=${() => this.select(option.id)}>${option.label}</button>`)}
      </div>
      ${step.type === 'multi_select' && active.length ? html`<div class="chips" aria-label="Selected options">${active.map((id) => html`<span class="chip">${this.optionLabel(step, id)}</span>`)}</div>` : ''}${
        this.hasOther(step)
          ? html`<label class="warning" for="other-answer">One short follow-up</label
              ><input
                id="other-answer"
                type="text"
                required
                placeholder=${step.otherPrompt ?? 'Tell us a little more in a sentence or two.'}
                .value=${this.otherAnswers[step.id] ?? ''}
                @input=${(event: Event) => {
                  this.otherAnswers = {
                    ...this.otherAnswers,
                    [step.id]: (event.target as HTMLInputElement).value,
                  };
                  this.save();
                }}
              />`
          : ''
      }`;
  }
  private renderSummary() {
    const contact = `${this.answers.name ?? 'Your name'} at ${this.answers.company ?? 'your company'}`;
    const challenge = this.config?.steps.find((step) => step.id === 'challenge');
    const challengeText = challenge
      ? this.optionLabel(challenge, String(this.answers.challenge ?? 'workflow challenge'))
      : 'workflow challenge';
    const outcome = this.config?.steps.find((step) => step.id === 'desired_outcome');
    const outcomeText = outcome
      ? this.optionLabel(outcome, String(this.answers.desired_outcome ?? 'a clearer next step'))
      : 'a clearer next step';
    const deterministicSummary = `${contact} wants to ${challengeText.toLocaleLowerCase()} and ${outcomeText.toLocaleLowerCase()}.`;
    return html`<div class="summary" aria-live="polite">
      <h3>Lead created</h3>
      <p>${this.lead?.summary ?? deterministicSummary}</p>
      <div class="actions">
        <button class="secondary" @click=${this.back}>Edit answers</button
        ><button class="primary" @click=${this.beginBooking}>Continue to scheduling</button>
      </div>
      <div class="links">
        <a href=${this.config!.bookingUrl} target="_blank" rel="noopener">Book directly instead</a>
      </div>
    </div>`;
  }
  private renderBooking() {
    return html`<div class="summary" aria-live="polite">
      <h3>Choose a time</h3>
      <p>
        Schedule your workflow audit below. If the calendar cannot be displayed here, open it in a
        new tab.
      </p>
      <iframe
        title="Schedule your workflow audit"
        src=${this.config!.bookingUrl}
        @error=${() => {
          this.error = 'The calendar could not be displayed here.';
        }}
      ></iframe
      >${this.error ? html`<p class="error" role="alert">${this.error}</p>` : ''}
      <div class="links">
        <a href=${this.config!.bookingUrl} target="_blank" rel="noopener">Choose a time</a
        ><a href=${this.config!.bookingUrl} target="_blank" rel="noopener">Book directly instead</a>
      </div>
    </div>`;
  }
  render() {
    if (!this.config)
      return html`<button class="cta" @click=${this.open}>Start workflow audit</button>`;
    const step = this.step;
    const total = this.config.steps.length;
    return html`<button class="cta" @click=${this.open}>Start workflow audit</button>
      <dialog
        aria-label="Lead AI Concierge"
        @cancel=${(event: Event) => {
          event.preventDefault();
          this.close();
        }}
        @keydown=${this.onKeydown}
        @close=${() => {
          this.openState = false;
        }}
      >
        <div class="shell">
          ${
            this.submitted
              ? this.booking
                ? this.renderBooking()
                : this.renderSummary()
              : html`<div class="top">
                    <p class="brand">${this.config.brandName}</p>
                    <button class="icon" aria-label="Close concierge" @click=${this.close}>
                      ×
                    </button>
                  </div>
                  <div
                    class="progress"
                    aria-label=${`Step ${this.index + 1} of ${total}`}
                    role="progressbar"
                    aria-valuemin="1"
                    aria-valuemax=${total}
                    aria-valuenow=${this.index + 1}
                  >
                    <i style=${`width:${((this.index + 1) / total) * 100}%`}></i>
                  </div>
                  <p class="count">Question ${this.index + 1} of ${total}</p>
                  <h2>${step!.prompt}</h2>
                  ${this.renderControl(step!)}${
                    this.index === total - 1
                      ? html`<label class="consent"
                          ><input
                            type="checkbox"
                            .checked=${this.consent}
                            @change=${(event: Event) => {
                              this.consent = (event.target as HTMLInputElement).checked;
                              this.save();
                            }}
                          />I agree that my details may be used to follow up about this workflow
                          audit.</label
                        >`
                      : ''
                  }${this.error ? html`<p class="error" role="alert">${this.error}</p>` : ''}
                  <p class="warning">
                    Please do not include passwords, API keys, confidential customer data, or
                    sensitive internal records.
                  </p>
                  <div class="actions">
                    <button class="secondary" ?disabled=${this.index === 0} @click=${this.back}>
                      Back</button
                    ><button class="primary" @click=${this.next}>
                      ${this.index === total - 1 ? 'Create lead' : 'Continue'}
                    </button>
                  </div>
                  <div class="links">
                    <a href="#privacy">Privacy</a
                    ><a href=${this.config.bookingUrl} target="_blank" rel="noopener"
                      >Book directly instead</a
                    >
                  </div>`
          }
        </div>
      </dialog>`;
  }
}
if (!customElements.get('workflow-audit-concierge'))
  customElements.define('workflow-audit-concierge', WorkflowAuditConcierge);
