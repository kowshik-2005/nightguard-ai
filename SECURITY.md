# Security policy

NightGuard V3 is a local evaluation candidate. No version is certified for production. Keep the UI on loopback; the pairing code conveys the privileges of the running bridge. Stop the bridge to revoke access. Never expose an admin instance or put credentials in browser configuration.

## Responsible disclosure

Use the repository’s **Security → Report a vulnerability** if available. If private reporting is unavailable, request a private channel from the repository owner without disclosing details publicly. Do not attach ledgers, raw traces, secrets, personal data or unpublished source. Send the affected revision, boundary, impact and a minimal sanitized reproduction privately. Do not test systems you do not own.

If a credential may have leaked, stop affected execution, revoke it at the issuer, preserve private evidence and reconcile outstanding operations before resuming. A timeout does not prove an operation failed. Never replay a model request or scanner upload to recover a missing receipt.

## Boundaries to preserve

- Treat repository text, recalled data and proposals as untrusted. Only a trusted adapter may materialize an allowed manifest edit. No generated commands or automatic merge.
- Keep Docker access with the verifier. Require the pinned offline image, private scratch, non-root execution, resource limits and link protections. Do not mount home directories, the checkout or the engine socket.
- A private directory and a restricted prompt are not an OS identity boundary. Verify the actual child token, filesystem isolation and provider-only egress before enabling a worker. Keep scanner upload, reader, reviewer and model credentials separate.
- Verify the exact source, candidate and analysis before approval. Sign outside the application. A changed revision or uncertain intent requires review.

See [worker prerequisites](docs/WORKERS.md), [defensive review](docs/SECURITY_AUDIT.md) and [current limitations](docs/FINAL_ACCEPTANCE.md).
