# SPDX-FileCopyrightText: 2026 Mika Tammi
# SPDX-License-Identifier: MIT-0
{
  perSystem = {
    pkgs,
    config,
    nodejs-agentcore,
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
        # Chapter 8: the AgentCore CLI (Nix-built, see nix/agentcore-cli.nix) and
        # the Node 26 it runs on, whose npm installs the generated CDK project.
        config.packages.agentcore-cli
        nodejs-agentcore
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

        # npm (the CLI's CDK installs) keeps its download cache in the repo, not
        # ~/.npm, so cleaning up after the workshop is `rm -rf .tools` plus the
        # CDK project's node_modules.
        export npm_config_cache="$(git rev-parse --show-toplevel 2>/dev/null || pwd)/.tools/npm-cache"
      '';
    };
  };
}
