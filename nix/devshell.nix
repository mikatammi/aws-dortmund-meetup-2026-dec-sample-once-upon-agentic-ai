# SPDX-FileCopyrightText: 2026 Mika Tammi
# SPDX-License-Identifier: MIT-0
{
  perSystem = {
    pkgs,
    config,
    ...
  }: let
    inherit (config.packages) venv;
  in {
    # NoCC: nothing here compiles (the env is prebuilt), and on darwin the CC
    # stdenv exports DEVELOPER_DIR/SDKROOT for nixpkgs' apple-sdk, which breaks
    # every /usr/bin xcrun shim: `git` fails with "tool 'git' not found".
    devShells.default = pkgs.mkShellNoCC {
      packages = [
        # `python` on PATH is the Nix-built env: run the chapters with
        # `python 1_strands_basics/simple_agent.py`, no activation needed.
        venv
        # Only for changing the lock (`uv lock`); the shell never syncs.
        pkgs.uv
        pkgs.awscli2
        pkgs.git
        # Chapter 8's AgentCore CLI and the CDK project it generates.
        pkgs.nodejs_24
        config.treefmt.build.wrapper
      ];

      env = {
        # Should anyone run `uv run` anyway: use the Nix env as-is rather
        # than syncing a .venv or downloading a CPython next to it.
        UV_NO_SYNC = "1";
        UV_PYTHON = "${venv}/bin/python";
        UV_PYTHON_DOWNLOADS = "never";
        # The AgentCore CLI sends usage telemetry unless told not to.
        AGENTCORE_TELEMETRY_DISABLED = "1";
        # Workshop credentials only: hide ~/.aws from every AWS SDK/CLI in this
        # shell, so a shell where sandbox.env was not sourced fails instead of
        # falling back to a personal or company profile.
        AWS_CONFIG_FILE = "/dev/null";
        AWS_SHARED_CREDENTIALS_FILE = "/dev/null";
      };

      # A PYTHONPATH leaking in from the caller would shadow the env's
      # site-packages.
      shellHook = ''
        unset PYTHONPATH

        # Stopgap until the AgentCore CLI is a Nix package: the pinned CLI is
        # npm-installed into a gitignored prefix at the repo root,
        #   npm install -g --prefix .tools/agentcore @aws/agentcore@1.6.0
        # (1.6.0 rather than the 0.31.1 the workshop pages assume; see the
        # chapter 8 notes in the commit log for the translated commands.)
        repo_root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
        PATH="$repo_root/.tools/agentcore/bin:$PATH"
        export PATH
        # Keep npm's download cache in the repo too (not ~/.npm), so cleaning up
        # after the workshop is `rm -rf .tools` plus the CDK project's node_modules.
        export npm_config_cache="$repo_root/.tools/npm-cache"
        unset repo_root
      '';
    };
  };
}
