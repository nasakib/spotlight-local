# Legacy cloud code (not deployed)

`functions/` contains the original Firebase Cloud Functions: push notifications, moderation triggers,
the demand aggregator and the Pinecone post trigger. They are kept for reference only.

**They are deliberately outside the deployable tree** and `firebase.json` no longer references them, so
`firebase deploy` cannot ship them (and cannot create a billable Functions backend) by accident.

If any of this behaviour is needed later, port it into the self-hosted app or a local worker - do not
restore the Functions deploy path.
