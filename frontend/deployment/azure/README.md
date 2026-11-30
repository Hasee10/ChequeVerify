# Deploying the frozen backend to an Azure VM

The website stays on Vercel. The recognition backend (`backend/app.py`, unchanged) runs on one Azure for Students
Linux VM behind nginx with HTTPS. The browser sends images straight to the VM; Vercel never handles them.

## Current deployment (2026-11-30)
| item | value |
|---|---|
| backend URL | `https://chequeverify-api.indiasouthcentral.cloudapp.azure.com` |
| VM | `chequeverify-backend` in `ChequeVerify-RG`, `Standard_D2as_v4` (2 vCPU, 8 GiB, not burstable), indiasouthcentral, Ubuntu 24.04.5 |
| network | NSG `chequeverify-cli-nsg`: 22 from one address, 80 and 443 public, no rule for 8000 (uvicorn listens on 127.0.0.1 only) |
| TLS | Let's Encrypt (no contact email), certbot timer renews; `certbot renew --dry-run` succeeded |
| deployed commit | `f96c647` (backend files unchanged); measurements in `results/` |
| cost | about 0.10 USD per running hour (VM 0.0909 + IP 0.005), disk 2.64 USD/month; deallocated about 6.3 USD/month |

The VM was created by the user (not with `provision.sh`); `vm_setup.sh backend`, `gateway` and `tls` were run on it
over SSH. Start, stop and inspect it from Azure Cloud Shell:
```
az vm start -g ChequeVerify-RG -n chequeverify-backend
az vm deallocate -g ChequeVerify-RG -n chequeverify-backend
az vm get-instance-view -g ChequeVerify-RG -n chequeverify-backend --query "instanceView.statuses[].displayStatus" -o tsv
```
After a start the service comes up by itself (measured: model ready about 27 s after a reboot).

```
browser ── https://cheque-verify-beta.vercel.app      (Vercel: website + Pip function)
   │
   └─ https://<label>.<region>.cloudapp.azure.com     (Azure VM)
        nginx :443  routes, origin check, rate limits, 17 MB body, 150 s read timeout
          └─ uvicorn 127.0.0.1:8000  backend.app:app, unchanged, CV_CORS_ORIGINS = the Vercel origin
```

## Why these choices
| Decision | Reason |
|---|---|
| Ubuntu 24.04 x86-64 VM, not a container service | PyTorch CPU wheels for Linux x86-64 match the repository pins (`torch==2.15.0+cpu`); one always-on process keeps the model loaded (no per-request cold start). |
| `Standard_B2als_v2` (2 vCPU, 4 GiB) | Peak memory measured on the laptop was 876 MB (`results/laptop_resources.json`). The free 750-hour sizes have 1 GiB, too little with the OS. B2s/B2ms are end-of-life sizes. |
| Burstable CPU | Cheapest current size with 4 GiB. Idle time earns CPU credits; a long run of ATHN on long written lines spends them. If credits run out the CPU drops to its base rate and long requests can reach the 120 s timeout. Watch the "CPU Credits Remaining" metric before a demo. |
| nginx gateway | Limits that the frozen backend cannot be changed to enforce: only the five routes, model calls only from the website's Origin, per-address and global rates, connection limits, JSON errors with CORS headers. |
| No access token | A token in the website's JavaScript would be public. The origin check stops other websites from using visitors' browsers; it does not stop scripts. Rate limits and one-model-call-at-a-time bound the damage. |
| Only traced files on the server | `trace_runtime_files.py` records what the backend opens while serving every endpoint (`runtime_files.json`, 31 files). The build checkout, datasets, recordings, frontend and test packages are deleted after the build. |

## Cost and spending controls
- Azure for Students: 100 USD credit for 12 months, no credit card. When the credit is used up the subscription is
  disabled, so there is no bill. Do not add a payment method or upgrade to pay-as-you-go.
- `bash provision.sh check` shows the offer (`quotaId`) and `spendingLimit` (expected `On`).
- Retail prices on 2026-11-30 (prices.azure.com, East US, Linux): B2als_v2 0.0376 USD/hour (about 27 USD/month),
  plus a 30 GB Standard SSD and a Standard public IP (a few USD/month).
- After the demo: `bash provision.sh stop` (deallocate; compute charges stop) or `bash provision.sh delete`.

## Steps
1. Install the Azure CLI and sign in (you do this):
   ```
   winget install -e --id Microsoft.AzureCLI
   az login
   ```
2. Check the subscription (read-only): `LABEL=chequeverify-<unique> bash frontend/deployment/azure/provision.sh check`
3. Create the VM: `LABEL=chequeverify-<unique> bash frontend/deployment/azure/provision.sh create`
4. Build the server: `bash frontend/deployment/azure/provision.sh setup` (runs `vm_setup.sh` on the VM: about 15 minutes;
   it must show `SETUP COMPLETE` from `scripts/setup_env.py`, the checkpoint hash check and `"ready": true`).
5. HTTPS (after reading Let's Encrypt's subscriber agreement): on the VM,
   `sudo FQDN=<fqdn> LE_AGREE_TOS=yes bash ~/deploy/vm_setup.sh tls` (add `LE_EMAIL=<email>` for expiry notices)
6. Vercel → Project → Settings → Environment Variables: `VITE_API_BASE_URL = https://<fqdn>` (Production), then redeploy.
7. Measure: `py -3.11 frontend/deployment/azure/bench.py --base https://<fqdn> --label azure`, and cold start with
   `sudo systemctl restart chequeverify` followed by `bench.py --base https://<fqdn> --wait-ready`.

## Environment variables
| where | name | value |
|---|---|---|
| VM (systemd unit) | `CV_CORS_ORIGINS` | `https://cheque-verify-beta.vercel.app` (the only backend setting changed) |
| Vercel, Production | `VITE_API_BASE_URL` | `https://<label>.<region>.cloudapp.azure.com` |
| Vercel, server only | `GROQ_API_KEY` | unchanged (Pip) |

To allow another site (for example a preview URL) edit the `map $http_origin` block in nginx and `CV_CORS_ORIGINS`.

## Files
| file | purpose |
|---|---|
| `provision.sh` | Azure CLI: check, create, setup, stop, start, delete |
| `vm_setup.sh` | on the VM: packages, verified build via `scripts/setup_env.py`, runtime directory, service, nginx, TLS |
| `nginx-chequeverify.conf` | gateway rules |
| `chequeverify.service` | systemd unit (hardened, 127.0.0.1 only, `MemoryMax=3G`) |
| `requirements-runtime.txt` | repository pins minus test-only and Windows-only packages |
| `runtime_files.json`, `trace_runtime_files.py` | the files the server needs, and how that list was made |
| `measure_load.py`, `bench.py`, `results/` | load time, latency with fixed inputs, laptop and Azure results |

## Production acceptance (2026-12-01)
Run through the live site `https://cheque-verify-beta.vercel.app` (bundle contains only the Azure address) with fresh
uploads of synthetic or consented samples; recording and log in `frontend/recordings/acceptance/`
(`production-azure-acceptance.mp4`, `-log.json`, `production-screens/`, not in Git).

| check | result |
|---|---|
| header | Backend connected, Model ready |
| full cheque: suggested boxes, then redrawn by hand | both boxes suggested; redrawn boxes used (95x23 and 276x32 px previews) |
| full cheque Baseline / ATHN | human review both times (synthetic words are not read), ATHN reads figures 9453 |
| two-crop pairs | 10 / Ten: amounts agree; 4 / two: amounts differ |
| numeric crop, both methods | 136075 from both; SYN_9453: Baseline `cass` (not parsed), ATHN 9453 |
| written crop | two -> 2.00 |
| research benchmark | loaded from the backend, no error |
| Pip (Vercel function, Groq) | cited answers, shared-result explanation, exact research values, follow-up, tour and navigation actions |
| outage (service stopped on the VM) | header shows the error, Run disabled with a notice; gateway answers 503 JSON with CORS |
| reconnection | header back to Model ready 10.7 s after start; next recognition succeeded |
| controlled 504 | readable timeout message with request id |
| dashboard and export | 10 live requests, activity rows, `chequeverify-session.json` downloaded |
| phone width 390 px | no horizontal overflow on /, /dashboard, /verify, /recognize, /benchmarks |
| persistence | service survived SSH disconnects, restarts and a full VM reboot |

Browser to backend (`results/browser_latency.json`): about 112 ms per round trip; a warm recognition of a small
crop takes about 363 ms in the browser for about 243 ms of model time. A deployment fix found here: the global rate
limit lacked `nodelay` and paced model calls to one per second (about 980 ms each); it now passes bursts and still
answers 429 beyond the limits.

## Known limits
- The origin check and CORS do not authenticate; scripts can call the API within the rate limits.
- Long ATHN runs on enlarged written lines take about 40 s on this VM (the backend allows 120 s, one call at a time).
- The VM bills about 0.10 USD per running hour; deallocate it after the demo.
- Field-box suggestions are a convenience (about 6 in 10 usable on held-out synthetic cheques) and must be checked.
