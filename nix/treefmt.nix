# SPDX-FileCopyrightText: 2026 Mika Tammi
# SPDX-License-Identifier: MIT-0
{inputs, ...}: {
  imports = [
    inputs.treefmt-nix.flakeModule
  ];

  perSystem = {
    treefmt.config = {
      projectRootFile = "flake.nix";

      settings.global.excludes = [
        "flake.lock"
        "uv.lock"
        "result"
        "result-*"
        # A verbatim copy of the nixpkgs PR package (nixfmt-formatted); keep it identical.
        "nix/pkgs/**"
      ];

      programs = {
        alejandra.enable = true;
        deadnix.enable = true;
        statix.enable = true;
      };
    };
  };
}
