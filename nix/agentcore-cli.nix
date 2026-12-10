# SPDX-FileCopyrightText: 2026 Mika Tammi
# SPDX-License-Identifier: MIT-0
#
# The AgentCore CLI (chapter 8), built by Nix: a copy of the agentcore-cli
# package proposed to nixpkgs, evaluated against the nixpkgs revision that
# package was written for. Replaces the npm-installed stopgap in .tools/.
{inputs, ...}: {
  perSystem = {system, ...}: let
    pkgs-agentcore = import inputs.nixpkgs-agentcore {inherit system;};
  in {
    packages.agentcore-cli = pkgs-agentcore.callPackage ./pkgs/agentcore-cli/package.nix {};
    # The Node the CLI itself runs on, for the npm the CDK project needs.
    _module.args.nodejs-agentcore = pkgs-agentcore.nodejs_26;
  };
}
