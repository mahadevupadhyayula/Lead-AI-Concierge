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

After a lead is created, the widget shows the deterministic server summary and lets the visitor edit their answers. Selecting **Continue to scheduling** sends the signed `booking_opened` event to `POST /v1/leads/{leadId}/events`, then attempts to show the configured public Google Appointment Schedule inside the existing concierge popup.

Google controls whether an Appointment Schedule may be framed. The popup always retains a **Choose a time** new-tab link, including when the iframe reports an error or is blocked by Google/browser framing policy; **Book directly instead** remains available throughout. Configure only the public Appointment Schedule URL. Do not add Google OAuth, Calendar/Meet API access, or any Google secret.

The client records that the visitor opened scheduling; it cannot verify that an appointment was completed. Confirm booked status operationally from the calendar notification workflow (for example, the host's Google Calendar appointment notification), then update downstream CRM/operations records there.
