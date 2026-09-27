# Notification worker

This host-run worker drains the SQLite notification outbox, prioritizes IDs on the Redis queue, and sends Expo Push Service messages. SQLite remains the durable source; if a Redis enqueue fails, the worker polls pending outbox rows and recovers them. Push sends are retried up to three times. Device-not-registered responses disable that token. The API reports a ticket accepted by Expo as `sent`; it does not poll Expo delivery receipts.

The worker shares the API's database file (WAL mode allows both to run on the same host). It resolves `sqlite:///streetfood.db` relative to the repository root and refuses to start if the file does not exist yet — apply the API migrations first.

## Run without Docker

After applying the API migrations and starting local Redis:

```powershell
cd services/worker
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -e .
$env:DATABASE_URL = "sqlite:///streetfood.db"
$env:REDIS_URL = "redis://localhost:6379/0"
python worker.py
```

Set `EXPO_PUSH_ACCESS_TOKEN` only if the Expo project requires authenticated push requests. The worker sends only notifications already in the SQL outbox; it does not log device tokens or message bodies.
