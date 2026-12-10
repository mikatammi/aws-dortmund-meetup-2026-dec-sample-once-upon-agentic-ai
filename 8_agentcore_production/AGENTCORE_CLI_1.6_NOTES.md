# Chapter 8 on AgentCore CLI 1.6.0 (workshop pages assume 0.31.1)

The workshop pages pin `@aws/agentcore@0.31.1` (released 2026-10-01; chapter 8 was written
2026-10-19..29). Here we run the latest, 1.6.0 (2026-12-02). 1.0 renamed commands, dropped
some, and changed defaults; this file records every difference we hit, section by section.

## Tooling

| Workshop | Here | Why |
|---|---|---|
| `npm install -g @aws/agentcore@0.31.1` | CLI 1.6.0 in `.tools/agentcore` (gitignored), on PATH via `nix develop` | stopgap until the nixpkgs package (`agentcore-cli`, Node 26) lands |
| Node.js 20+ | `nodejs_24` from the flake's nixpkgs | newest prebuilt there; 26 comes with the Nix package |
| npm cache in `~/.npm` | `.tools/npm-cache` (dev shell sets `npm_config_cache`) | keeps cleanup to `rm -rf .tools` |
| (Code Editor has uv) | `uv` from the dev shell | the CLI packages Python runtimes with `uv pip install --target … --python-platform <linux> --only-binary :all:` |

## Set up the project (Steps 1-3)

| Workshop (0.31.1) | 1.6.0 | Notes |
|---|---|---|
| `agentcore create --project-name gameprod --no-agent` | `agentcore create --name gameprod --skip-git` | `--project-name` -> `--name`; the default template `empty` replaces `--no-agent`; `--skip-git` stops it from `git init`-ing a nested repo inside this one |
| `echo '{…permissionsBoundary…}' > gameprod/agentcore/cdk/cdk.context.json` | unchanged | 1.6.0 still generates an ordinary CDK app in `agentcore/cdk/` |
| `aws s3 mb` / `aws s3 cp` of the PDF | unchanged | plain AWS CLI |
| `agentcore add knowledge-base --name rules --description "Basic Rules" --source s3://$BUCKET/` | **removed in 1.x**; declared in `gameprod/agentcore/cdk/lib/cdk-stack.ts` instead | 1.6.0 can only *attach* an existing KB (`add gateway-connector --connector bedrock-knowledge-bases`). The generated stack is meant to be extended ("Add your own resources below it"). It now mirrors what 0.31.1's construct deployed (`@aws/agentcore-cdk` 0.1.0-alpha.54, `AgentCoreKnowledgeBase`): a **managed** KB `gameprod_rules` (`Type: MANAGED`, Titan Text Embeddings v2; Bedrock stores the vectors), a `MANAGED_KNOWLEDGE_BASE_CONNECTOR` S3 data source, the same role policies; outputs `RulesKnowledgeBaseId` / `RulesDataSourceId`. A first attempt with an S3 Vectors store failed: the workshop's `cdk-…-cfn-exec-role` is not allowed `s3vectors:CreateVectorBucket` |
| `agentcore deploy -y` | `agentcore deploy` | in 1.6.0 `--yes` means "confirm removing the stack when the project declares nothing"; never pass it casually |
| (indexing starts with the KB) | `aws bedrock-agent start-ingestion-job --knowledge-base-id … --data-source-id …` | 0.31.1's CLI called StartIngestionJob after deploy; 1.x does not know about this KB |
| (a failed first deploy) | just `agentcore deploy` again | a stack left in `ROLLBACK_COMPLETE` by a failed creation is deleted and recreated by CDK |

## Things that changed defaults

- `agentcore create --template …` scaffolds runtimes as `--containment contained` (Strands Box,
  egress only through a Box gateway) or `private-vpc`. Runtimes added with `agentcore add runtime`
  take `--network-mode PUBLIC|VPC`; the workshop's agents call Bedrock, each other (A2A) and the
  MCP dice server directly, so they need `PUBLIC`.
- Project format is `"version": 2`; `agentcore migrate` converts a v0 (0.x) project.
- The sandbox denies IAM introspection (`iam:SimulatePrincipalPolicy`, `iam:GetPolicy`), so the
  only way to learn whether 1.6.0's resources fit the event's permissions is to deploy.
- 1.6.0 deploys resources declared only in the CDK stack even while `agentcore.json` is empty.
  While it is empty, every `deploy` asks "declares no resources … will delete everything deployed
  to target 'default'. Continue?": answering `y` redeploys the synthesized stack, CDK-only
  resources included (the KB survived). The prompt goes away once 8.1 adds a runtime.
- Telemetry is on by default; the dev shell sets `AGENTCORE_TELEMETRY_DISABLED=1`.
- Deployed in Step 3: stack `AgentCore-gameprod-default`, KB `gameprod_rules` (MANAGED, ACTIVE),
  data source `gameprod_rules_ds_pdf`; ingestion started by hand.
- The workshop's CloudFormation role (`cdk-hnb659fds-cfn-exec-role-<account>-us-west-2`) is scoped
  to what 0.31.1's projects create; when 1.6.0 needs a resource kind 0.31.1 never made, expect
  `AccessDenied` there and mirror 0.31.1's construct instead.

## Sections 8.1-8.4

`agentcore add agent --type byo --code-location … --entrypoint …` is gone. `agentcore add runtime`
writes the same `agentcore.json` entry, but scaffolds new code in `app/<name>/` (`main.py`): point
`codeLocation`/`entrypoint` back at the brick folder afterwards. Verified on a scratch copy with
`agentcore build`: `"codeLocation": "../diceserver/"` is accepted and the zip holds the server plus
its deps built for `PYTHON_3_14` aarch64 Linux by the dev shell's uv.

### 8.1 The dice server

| Workshop (0.31.1) | 1.6.0 |
|---|---|
| `agentcore add agent --name diceserver --type byo --protocol MCP --language Python --code-location ../diceserver --entrypoint dice_roll_mcp_server.py` | `agentcore add runtime --name diceserver --language python --protocol MCP --network-mode PUBLIC`, `rm -r app/diceserver`, then set `codeLocation` = `../diceserver/` and `entrypoint` = `dice_roll_mcp_server.py` in `agentcore/agentcore.json` |
| `agentcore deploy -y` | `agentcore deploy` (no empty-project prompt any more) |
| "Failed to start ingestion … ongoing ingestion job" warning | does not happen: 1.x does not touch the KB |
| `agentcore invoke call-tool --runtime diceserver --tool roll_dice --input '{"faces": 20}'` | no `call-tool`; send the MCP JSON-RPC yourself: `agentcore invoke --runtime diceserver --content-type application/json --accept 'application/json, text/event-stream' --payload '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"roll_dice","arguments":{"faces":20}}}'` (`--mcp-method`/`--mcp-name` only set HTTP headers) |
| `agentcore logs --runtime diceserver --since 15m` | `agentcore logs runtime --name diceserver --since 15m` |
| (0.31.1 wrote `"enableOtel": false` for the dice server) | 1.6.0 defaults `instrumentation.enableOtel` to **true**; the dice server ships no OpenTelemetry, so its runtime failed with "OpenTelemetry instrumentation executable not found". Set `"instrumentation": {"enableOtel": false}` on the diceserver entry |
| (0.31.1 names: `gameprod_<name>`) | 1.6.0 names include the target (`gameprod_default_<name>`), which the workshop policies (`memory/gameprod_characters-*`) do not match. Top-level `"migratedFrom": "v1"` in `agentcore.json` restores the v0 names (the field `agentcore migrate` writes) |

(8.2-8.4 to follow)
