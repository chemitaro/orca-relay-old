# orca-relay

A message relay that lets agents outside [Orca](https://github.com/stablyai/orca) talk to Orca bots and agents over MCP.

Any MCP-capable agent can post requests, questions, progress and results to an Orca conversation, and receive replies, without a human copying messages between them. The relay stores and delivers messages, prevents duplicates, keeps replies bound to the conversation they belong to, and records separately whether a message was stored, accepted and received.

Status: requirements in progress. See [docs/brief/initial-brief-ja.md](docs/brief/initial-brief-ja.md) for the initial brief (Japanese).

## License

MIT
