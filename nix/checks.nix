# SPDX-FileCopyrightText: 2026 Mika Tammi
# SPDX-License-Identifier: MIT-0
{
  perSystem = {
    pkgs,
    config,
    ...
  }: {
    # Every third-party module the chapters import, imported from the
    # Nix-built env. A wheel missing from the closure, or one whose native
    # library fails to load, shows up here rather than mid-workshop.
    # Chapter 8's agents are left out on purpose: they run on AgentCore from
    # their own pyproject.toml files, not from this env.
    checks.venv-imports =
      pkgs.runCommand "venv-imports" {
        nativeBuildInputs = [config.packages.venv];
        # `import ollama` builds an httpx client at import time, which reads
        # SSL_CERT_FILE; the sandbox points that at a file that doesn't exist.
        SSL_CERT_FILE = "${pkgs.cacert}/etc/ssl/certs/ca-bundle.crt";
      } ''
        export HOME=$TMPDIR
        python - <<'PY'
        import importlib
        for name in [
            "strands",
            "strands.models.bedrock",
            "strands.models.ollama",
            "strands.multiagent.a2a",
            "strands_harness",
            "mcp",
            "mcp.server.fastmcp",
            "mcp_proxy_for_aws",
            "fastapi",
            "uvicorn",
            "pydantic",
            "httpx",
            "chromadb",
            "pypdf",
            "tinydb",
            "dotenv",
            "boto3",
            "botocore",
        ]:
            importlib.import_module(name)
            print("ok", name)
        PY
        touch $out
      '';
  };
}
