# Microsoft 365 email notifications

The API can send email using Microsoft Graph. SMTP is not required. It sends
the requester a receipt after a new ticket is committed, emails the assigned
manager when system approval is pending, and emails the requester after an
approval decision. Duplicate submissions with the same idempotency key do not
send a second receipt. Missing configuration disables email; delivery errors
are logged and do not undo the ticket or approval.

Ask an Entra ID administrator to register an application, grant the Microsoft
Graph **Application** permission `Mail.Send`, and grant tenant admin consent.
Create a client secret and select a licensed Exchange Online mailbox as the
sender. Restrict the app's mailbox scope to that sender through Exchange Online
application RBAC; unrestricted application `Mail.Send` can send as other
mailboxes in the tenant.

Add these values to the server's `.env` (never commit the file):

```dotenv
M365_TENANT_ID=<Directory (tenant) ID>
M365_CLIENT_ID=<Application (client) ID>
M365_CLIENT_SECRET=<client secret VALUE, not secret ID>
M365_SENDER_EMAIL=helpdesk@example.com
IT_NOTIFICATION_EMAIL=it-team@example.com
PUBLIC_APP_URL=https://your-internal-helpdesk-hostname
```

`PUBLIC_APP_URL` is optional. Use the base URL recipients can reach on the
organization's network. Include the same origin in `APP_ORIGINS` and set
`SESSION_COOKIE_SECURE=true` for HTTPS.

Recreate the API so Compose passes the new variables:

```bash
docker compose build api
docker compose run --rm --no-deps api npm run db:migrate
docker compose up -d --no-deps api
docker compose logs --tail=100 api
```

The sender machine must resolve DNS and reach
`login.microsoftonline.com:443` and `graph.microsoft.com:443`. Graph's
`202 Accepted` means it accepted the request; it does not guarantee final
delivery. This implementation has no durable email queue or retry after a
process restart, so check Exchange message trace if a recipient reports a
missing email. This limitation applies to the original requester and manager
messages. IT reminders use the persistent delivery state described below.

The server checks for IT reminders at startup and then once per minute.
Administrators can opt active IT accounts with an email address in or out
using the email checkbox on the Accounts page. The default is off. The
optional `IT_NOTIFICATION_EMAIL` remains a separate shared mailbox recipient.
The server sends to the opted-in accounts and the shared mailbox after an approval and once per ticket when
a ready New Task has remained unassigned for at least 10 minutes. The clock
starts at creation for tickets with no approval requirement, or at approval
for other tickets. Existing eligible unclaimed tickets are included on
activation. Approval notification jobs are recorded for decisions made after
the migration is in use.

The IT reminders retain delivery state in PostgreSQL and retry after at least
five minutes when Graph fails. A retry can produce a duplicate if Graph accepts
an email and the API stops before recording that acceptance. Manager requests
are emailed to the selected manager for in-system approval. The 10-minute
reminder and the approval email to IT require at least one opted-in account
or a valid shared mailbox address.

## Company SMTP relay

Administrators can save the relay, SMTP port, sender address and transport selection from
`/it/settings`. Web settings are stored in PostgreSQL and override the transport
and sender values from `.env` once saved. The relay selector includes the company relay
and an optional server-approved host from `SMTP_HOST`. Keep credentials on the server
if the relay requires them. The API uses those credentials only for the host and port
configured in `.env`. Use the connection test after saving and enable SMTP when ready
to deliver notifications. Saving with SMTP disabled leaves Microsoft Graph as the transport.

To use an existing company relay, ask the mail administrator to authorize
the Helpdesk server's outbound IP or issue separate SMTP credentials and
approve a From address for Helpdesk. Check which recipient domains the
relay permits.

```dotenv
MAIL_TRANSPORT=smtp
SMTP_HOST=onerelay.one.th
SMTP_PORT=25
SMTP_FROM=<approved sender address>
SMTP_USER=
SMTP_PASSWORD=
```

Leave both credential fields empty for an IP-authorized relay. Supply both
when the relay uses username and password authentication. Port 25 and port
587 use required STARTTLS with certificate validation. Port 465 uses
implicit TLS. Removing `MAIL_TRANSPORT=smtp` restores Microsoft Graph.

Set `IT_NOTIFICATION_EMAIL` or opt in IT accounts on the Accounts page.
Rebuild and recreate the API with `docker compose up -d --build --no-deps api`.
Existing unassigned eligible tickets may trigger reminders on startup.
SMTP success means the relay accepted the message for delivery. Confirm
the first test delivery in the recipient's inbox or the company's mail logs.
