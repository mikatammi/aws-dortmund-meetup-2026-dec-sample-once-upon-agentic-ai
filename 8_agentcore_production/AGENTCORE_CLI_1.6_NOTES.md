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
| `agentcore add knowledge-base --name rules --description "Basic Rules" --source s3://$BUCKET/` | **removed in 1.x**; declared in `gameprod/agentcore/cdk/lib/cdk-stack.ts` instead | 1.6.0 can only *attach* an existing KB (`add gateway-connector --connector bedrock-knowledge-bases`). The generated stack is meant to be extended ("Add your own resources below it"): S3 Vectors bucket + index (1024-d, cosine), KB role, `gameprod-rules` KB (Titan Text Embeddings v2), S3 data source, outputs `RulesKnowledgeBaseId` / `RulesDataSourceId` |
| `agentcore deploy -y` | `agentcore deploy` | in 1.6.0 `--yes` means "confirm removing the stack when the project declares nothing"; never pass it casually |
| (indexing starts with the KB) | `aws bedrock-agent start-ingestion-job --knowledge-base-id … --data-source-id …` | a CloudFormation data source does not ingest by itself |

## Things that changed defaults

- `agentcore create --template …` scaffolds runtimes as `--containment contained` (Strands Box,
  egress only through a Box gateway) or `private-vpc`. Runtimes added with `agentcore add runtime`
  take `--network-mode PUBLIC|VPC`; the workshop's agents call Bedrock, each other (A2A) and the
  MCP dice server directly, so they need `PUBLIC`.
- Project format is `"version": 2`; `agentcore migrate` converts a v0 (0.x) project.
- The sandbox denies IAM introspection (`iam:SimulatePrincipalPolicy`, `iam:GetPolicy`), so the
  only way to learn whether 1.6.0's resources fit the event's permissions is to deploy.

## Sections 8.1-8.4

(filled in as we go)
