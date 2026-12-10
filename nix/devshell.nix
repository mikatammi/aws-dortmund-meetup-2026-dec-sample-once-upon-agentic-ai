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
    devShells.default = pkgs.mkShell {
      packages = [
        # `python` on PATH is the Nix-built env: run the chapters with
        # `python 1_strands_basics/simple_agent.py`, no activation needed.
        venv
        # Only for changing the lock (`uv lock`); the shell never syncs.
        pkgs.uv
        pkgs.awscli2
        config.treefmt.build.wrapper
      ];

      env = {
        # Should anyone run `uv run` anyway: use the Nix env as-is rather
        # than syncing a .venv or downloading a CPython next to it.
        UV_NO_SYNC = "1";
        UV_PYTHON = "${venv}/bin/python";
        UV_PYTHON_DOWNLOADS = "never";
      };

      # A PYTHONPATH leaking in from the caller would shadow the env's
      # site-packages.
      shellHook = ''
        unset PYTHONPATH
      '';
    };
  };
}
