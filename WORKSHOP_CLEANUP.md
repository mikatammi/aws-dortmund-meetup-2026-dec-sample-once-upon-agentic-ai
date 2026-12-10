# Cleanup after the workshop (2026-12-10)

The workshop's "Final cleanup" page, adapted to this setup (AgentCore CLI 1.6.0, Nix dev shell,
the rules knowledge base declared in the CDK stack), plus everything this setup added locally.
Run the AWS part from a dev shell with the sandbox credentials:

```sh
cd ~/sample-once-upon-agentic-ai && source ~/.config/once-upon-agentic-ai/sandbox.env && nix develop
```

The sandbox account belongs to AWS Workshop Studio and its credentials expire when the event ends
(~02:39 on 2026-12-11); nothing is billed to a personal or company account. Cleaning up is still
good practice, and must happen before the credentials expire.

## 1. Local services

Ctrl+C in every terminal still serving: Rules Agent (8000), Character Agent (8001), dice MCP
server (8002), Game Master / harness / UI proxy (8009). Check nothing is left:

```sh
lsof -nP -iTCP -sTCP:LISTEN | grep -E ':(8000|8001|8002|8009) '
```

## 2. AWS resources (Chapter 8)

The page's `agentcore remove all -y` + `agentcore deploy -y` only covers resources declared in
`agentcore.json`; the rules knowledge base lives in `gameprod/agentcore/cdk/lib/cdk-stack.ts`.
Deleting the stack removes everything it holds at once: the four runtimes and their roles, both
memories (characters, conversations) and the knowledge base with its data source.

```sh
aws cloudformation delete-stack --stack-name AgentCore-gameprod-default
aws cloudformation wait stack-delete-complete --stack-name AgentCore-gameprod-default
aws cloudformation describe-stacks --stack-name AgentCore-gameprod-default   # "does not exist"

# The PDF bucket, created by hand in Step 3
aws s3 rb s3://gameprod-rules-$(aws sts get-caller-identity --query Account --output text) --force

# Runtime log groups (they never expire)
for group in $(aws logs describe-log-groups \
    --log-group-name-prefix /aws/bedrock-agentcore/runtimes/gameprod_ \
    --query 'logGroups[].logGroupName' --output text); do
  aws logs delete-log-group --log-group-name "$group"
done
```

Leave the `CDKToolkit` stack and its `cdk-hnb659fds-assets-…` bucket: the event created them and
Workshop Studio removes the stack at the end of the event (the bucket stays in the event account).

## 3. Credentials and screenshots

```sh
rm ~/.config/once-upon-agentic-ai/sandbox.env && rmdir ~/.config/once-upon-agentic-ai
```

Claude Code keeps the pasted screenshots of this session under
`/private/tmp/claude-501/-Users-mika-sample-once-upon-agentic-ai/`; two of them show the sandbox
credentials and the Code Editor token (`images/4.png`, `images/5.png`). `/private/tmp` is cleared
on reboot; delete them sooner if you like.

## 4. Local files

In the repo (all gitignored or untracked, except `characters.json`):

```sh
rm -rf .tools                                              # AgentCore CLI 1.6.0 + npm cache (~400 MB)
rm -rf 8_agentcore_production/gameprod/agentcore/cdk/node_modules \
       8_agentcore_production/gameprod/agentcore/cdk/cdk.out \
       8_agentcore_production/gameprod/agentcore/.cli \
       8_agentcore_production/gameprod/agentcore/.cache   # CDK deps (~250 MB) and build state
rm -f  8_agentcore_production/.env
rm -rf 5_a2a_integration/utils/DnD_BasicRules_2018.pdf 5_a2a_integration/utils/rules_knowledge_base
rm -rf 7_strands_harness/.agent                            # harness sessions and memory
rm -f  2_vended_tools/fibonacci.py                         # Kiro's scroll from the Chapter 2 bonus
git checkout 5_a2a_integration/agents/character_agent/characters.json   # drop the test characters
rm -rf .venv                                               # the old uv venv; the Nix env replaces it
```

Outside the repo:

| What | Size | How |
|---|---|---|
| `~/.npm` | 749 MB, ~550 MB of it added today before the dev shell moved npm's cache into `.tools/` | it predates the workshop (June), so not deleted wholesale; `npm cache clean --force` empties it (only a cache) |
| `~/.cache/chroma/onnx_models/all-MiniLM-L6-v2` | ~167 MB | Chapter 5's embedding model: `rm -rf` it |
| `/tmp/agentcore-scripts` | GC root of the 1.7.0 test build | `rm -rf /tmp/agentcore-scripts`, then `nix store gc` if wanted |
| `~/nixpkgs-agentcore-cli` | nixpkgs worktree, branch `agentcore-cli-init` | **keep**: the upstreamable `agentcore-cli` package (bump to 1.7.0 before a PR) |
| `~/.cache/uv` | 1.7 GB | predates the workshop; leave it |

The `gameprod/` folder itself is committed on the `workshop` branch; keep it as the record of the
1.6.0 port, or `git rm -r` it once the stack is gone.
