# HDC Ticket on Windows 11 Pro

Target URL: `https://10.84.185.1:8084`. The HTTPS overlay publishes only port 8084 on the specified IP, sets secure session cookies, and uses the HTTPS origin for write requests and notification links. Docker Compose 2.24.4 or later is required for the port override.

## Server preflight

1. Start Docker Desktop in Linux containers mode. Confirm that Windows owns IP `10.84.185.1` and that TCP port 8084 is available. Permit inbound TCP 8084 only from the intended client networks.
2. Check that `D:\HDC-Certificates\hdc-server.crt` and `hdc-server.key` exist and are readable by the unprivileged Nginx process in Docker. Use a PEM certificate with an IP SAN of `10.84.185.1`, include any intermediate certificates in the certificate file, and ensure clients trust the issuing CA. The key must match the certificate and be usable without an interactive passphrase. Restrict the Windows certificate directory to the deployment operator and Docker.
3. Preserve existing database credentials and volumes in `.env`. Set a strong, stable `IT_JWT_SECRET`. Set `HDC_TICKET_ACCOUNT_KEY_SOURCE` to the matching Data Center key file and keep the Data Center service on the shared `hdc-master-data` network. Start Data Center before deploying Ticket. If the projects are on different hosts, use a trusted HTTPS endpoint for `HDC_DATA_CENTER_URL`.
4. Back up the database before deployment. If switching an existing installation to Data Center, confirm all original accounts are already present before replacing the API.

## Deploy and verify

```powershell
$composeFiles = @('-f', 'compose.yaml', '-f', 'compose.https.yaml')
docker compose @composeFiles config --quiet
docker compose @composeFiles build
docker compose @composeFiles up -d --wait postgres
docker compose @composeFiles run --rm --no-deps api npm run db:migrate
docker compose @composeFiles run --rm --no-deps api npm run it:check-data-center
docker compose @composeFiles up -d --wait api nginx
docker compose @composeFiles exec nginx nginx -t
curl.exe --fail https://10.84.185.1:8084/api/v1/health
```

Stop if any command fails. From another authorized device, open the URL with certificate validation enabled, then verify login, Ticket creation and alerts. Use both Compose files for future deployments. Port 8080 remains internal for the container health check.
