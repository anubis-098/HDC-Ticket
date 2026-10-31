# ticketme.cjl.co.th on Ubuntu with Cloudflare Tunnel

Uploads: maximum 6 attachments, 20 MiB each, 80 MiB total per ticket.
Chat attachments remain 20 MiB each. Nginx caps each request at 85 MiB,
leaving space for multipart metadata and staying below Cloudflare Free's
100 MB limit. Both file selection and clipboard pasting enforce the total.

## Prerequisites

- An active Cloudflare zone for cjl.co.th and permission to create ticketme.
  Free normally requires full DNS setup for the parent domain. Partial CNAME
  setup requires Business/Enterprise; separate delegated subdomain zones require
  Enterprise. Do not change corporate nameservers without coordinating all
  existing records, especially M365 MX, SPF, DKIM, DMARC and DNSSEC.
- Ubuntu with Docker Engine and Compose plugin, persistent PostgreSQL storage,
  backups, and accurate system time.
- Both FortiGate layers must allow outbound TCP 7844 from this server to the
  Cloudflare Tunnel destinations in the official firewall documentation, with
  return traffic allowed. This configuration explicitly uses HTTP/2, not QUIC.
  DNS resolution and outbound HTTPS for image pulls/administration are also needed.
  No inbound WAN port forwarding is needed.
- If TLS inspection interferes with cloudflared, ask the firewall administrator
  for a narrowly scoped inspection exception for the tunnel destinations.
  Do not disable certificate validation or organization-wide inspection.

## Configuration

Create a remotely managed tunnel in Cloudflare and add a published application:

    Hostname: ticketme.cjl.co.th
    Service:  http://nginx:8080

The connector shares the Docker network with Nginx. Do not use localhost here.
Enable HTTPS redirects at Cloudflare and verify the edge certificate is active.
The browser uses the publicly trusted Cloudflare HTTPS certificate; the tunnel
is encrypted, and the final hop to Nginx is HTTP on the same Docker host.
No self-signed certificate deployment through AD Group Policy is required.

Keep the existing database credentials in .env and add/set:

    WEB_BIND_ADDRESS=127.0.0.1
    WEB_PORT=3000
    APP_ORIGINS=https://ticketme.cjl.co.th
    SESSION_COOKIE_SECURE=true
    IT_JWT_SECRET=<strong random secret, not the development default>
    CLOUDFLARE_TUNNEL_TOKEN=<token from Cloudflare, keep secret>

Restrict .env permissions on Ubuntu with chmod 600 .env. Do not commit tokens.
The override sets production origin/cookie settings, while WEB_BIND_ADDRESS
restricts the existing published port to loopback. Restarting with a changed
JWT secret signs out existing sessions.

## Deploy

Run from the project root (the base file is compose.yaml):

    docker compose -f compose.yaml -f compose.cloudflare.yaml build api nginx
    docker compose -f compose.yaml -f compose.cloudflare.yaml run --rm api npm run db:migrate
    docker compose -f compose.yaml -f compose.cloudflare.yaml up -d
    docker compose -f compose.yaml -f compose.cloudflare.yaml logs --tail=50 cloudflared

Before publishing to employees, restrict access to the intended audience.
The current public report/tracking pages are not protected by staff login.
Use a suitable Cloudflare Access policy if this must remain employee-only.
Bypass caching for /api/*; do not use Cache Everything for authenticated data.

Verify HTTPS, login, ticket submission, attachments, chat/SSE, and approval.
Test from inside the organization as well as an authorized external client.
Internal AD DNS must resolve ticketme.cjl.co.th correctly. A proxy performing
TLS inspection may still affect browser trust independently of the site.
The website requires the on-premises server and its Internet connection to run.

## References

- https://developers.cloudflare.com/support/troubleshooting/http-status-codes/4xx-client-error/error-413/
- https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-with-firewall/
- https://developers.cloudflare.com/dns/zone-setups/partial-setup/
- https://developers.cloudflare.com/dns/zone-setups/subdomain-setup/setup/
