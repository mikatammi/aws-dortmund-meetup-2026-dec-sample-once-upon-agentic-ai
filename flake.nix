# SPDX-FileCopyrightText: 2026 Mika Tammi
# SPDX-License-Identifier: MIT-0
{
  description = "Once Upon Agentic AI workshop: the Strands Game Master, with its Python env built by Nix from uv.lock";

  # nixpkgs, flake-parts and treefmt-nix are pinned to revisions that were
  # already in the local store, so locking fetches only the pyproject-nix
  # family. Bump them together.
  inputs = {
    flake-parts.url = "github:hercules-ci/flake-parts";
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    treefmt-nix = {
      url = "github:numtide/treefmt-nix";
      inputs.nixpkgs.follows = "nixpkgs";
    };
    # uv.lock -> Nix derivations, one per locked wheel. No uv at build time
    # and none in the dev shell's hot path.
    pyproject-nix = {
      url = "github:pyproject-nix/pyproject.nix";
      inputs.nixpkgs.follows = "nixpkgs";
    };
    uv2nix = {
      url = "github:pyproject-nix/uv2nix";
      inputs = {
        pyproject-nix.follows = "pyproject-nix";
        nixpkgs.follows = "nixpkgs";
      };
    };
    # Build backends (setuptools, hatchling, ...) for the sdists in the lock.
    pyproject-build-systems = {
      url = "github:pyproject-nix/build-system-pkgs";
      inputs = {
        pyproject-nix.follows = "pyproject-nix";
        uv2nix.follows = "uv2nix";
        nixpkgs.follows = "nixpkgs";
      };
    };
  };

  outputs = inputs @ {flake-parts, ...}:
    flake-parts.lib.mkFlake {inherit inputs;} {
      imports = [./nix];

      # Only the system the env has actually been built on. Linux needs its
      # manylinux wheels autopatchelf'd against native libs; add it once
      # someone builds it there (the devcontainer covers Linux meanwhile).
      systems = ["aarch64-darwin"];
    };
}
