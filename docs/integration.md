# Integration

Build the widget with `npm run build`, upload the versioned `packages/widget/dist/widget.js` to your chosen static host, and add this element to a host page:

```html
<workflow-audit-concierge
  site-id="mahadev-portfolio"
  api-base-url="https://YOUR_PROJECT.supabase.co/functions/v1/concierge"
  booking-url="https://calendar.google.com/calendar/appointments/REPLACE_ME"
></workflow-audit-concierge>
<script type="module" src="/assets/widget-1.0.0.js"></script>
```

For development, the widget accepts a `config` attribute containing the public funnel configuration JSON. The API exposes `GET /v1/config/{siteId}`. Set `ALLOWED_ORIGINS` in the Edge Function environment to a comma-separated, exact allowlist. Do not put Supabase service-role keys, webhook secrets, or calendar credentials in host-page code.

The custom element provides `open()`, `close()`, and `reset()`. It dispatches `workflow-audit:completed` with the captured answers. Host pages should listen for that event only for non-PII analytics and must never place contact fields or other text in event properties.

The configured booking URL is opened in a new tab as the reliable v1 fallback. Test iframe compatibility with the selected Google Appointment Schedule before enabling an embedded presentation.
