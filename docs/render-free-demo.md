# Render Free demo

The default `render.yaml` provisions only Free compute: one Python web service
and one private Key Value instance for login rate limits. An existing Free
Key Value service may need to be reused because Render permits one per workspace.
The paid configuration is archived at `docs/render.paid.yaml`; do not apply it
when deploying this demo.

- Use only synthetic data. The demo starts with a fresh SQLite database and
  its contents can disappear on sleep, restart, or deploy.
- After 15 minutes idle the API can take about a minute to wake. Do not point
  existing customers or Android installs at it.
- Review that both services and the workspace are on Free/Hobby, without paid
  add-ons. For no charges, avoid adding a payment method for the demo and check
  workspace limits. Do not set up artificial keep-alive traffic.
- Deploy the reviewed Git branch with the default Blueprint and give
  `CORS_ORIGINS` a comma-separated list of exact origins for the demo web app.
  Verify `/ready` and sign-in/rate limiting before sharing a demo URL.
- A longer-lived Free deployment needs an external persistent database and
  corresponding application changes. Do not point the SQLite build at a
  PostgreSQL connection string. Render Free Postgres expires after 30 days.

See [Render's Free limits](https://render.com/docs/free).
