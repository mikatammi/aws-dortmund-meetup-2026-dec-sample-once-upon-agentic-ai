# SPDX-FileCopyrightText: 2026 Mika Tammi
# SPDX-License-Identifier: MIT-0
#
# The workshop's Python environment, built purely from uv.lock by uv2nix.
# Every package is a fixed-output fetch of the exact wheel the lock names,
# installed into a Nix-built virtualenv on nixpkgs' CPython. uv only ever
# runs to *change* the lock (`uv lock`), never to install.
{inputs, ...}: {
  perSystem = {
    pkgs,
    lib,
    ...
  }: let
    # 3.12, not the 3.13 in .python-version: it is what the workshop .venv
    # was synced with, and nixpkgs' 3.12.13 matches it exactly.
    python = pkgs.python312;

    workspace = inputs.uv2nix.lib.workspace.loadWorkspace {workspaceRoot = ../.;};

    # Prefer wheels: nothing in the lock needs a local build except the
    # sdist-only packages patched up in `buildSystemOverrides` below.
    lockOverlay = workspace.mkPyprojectOverlay {sourcePreference = "wheel";};

    # uv.lock records no build dependencies for sdists, so each sdist-only
    # package has to be told its PEP 517 backend here.
    buildSystemOverrides = _final: _prev: {};

    pythonSet = (pkgs.callPackage inputs.pyproject-nix.build.packages {inherit python;})
      .overrideScope (lib.composeManyExtensions [
      inputs.pyproject-build-systems.overlays.wheel
      lockOverlay
      buildSystemOverrides
    ]);

    # The root project is virtual (no [build-system]), so this is exactly its
    # dependency closure, extras included (strands-agents[a2a,ollama]).
    venv = pythonSet.mkVirtualEnv "once-upon-agentic-ai-env" workspace.deps.default;
  in {
    packages = {
      inherit venv;
      default = venv;
    };
  };
}
