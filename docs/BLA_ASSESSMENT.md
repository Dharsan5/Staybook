# BLA compatibility review
Reviewed [qybaihe/bla](https://github.com/qybaihe/bla/tree/c5d6f849b01984e4b6f1931ed261a2679cb78c9a) v3.10.16, MIT. Read the README, license, package manifest, src/cli.ts and src/engine/auditor.ts. It is a Node tool with Babel 8 parser, generator, traversal and types packages. Its engine accepts Node ^22.23.4 or >=24. CLI dispatch includes both file inspection and artifact-writing workflows.
 
The format matrix discusses JS, native artifacts, Android DEX, Apple plist and projected Flutter/Dart pool behavior. Component format recognition does not establish safe support for a complete signed AAB, APK, IPA, Dart AOT build or App Store release. The README describes Android resigning and external tooling limitations. No validated end-to-end read-only Flutter workflow was established for this project. Static source review only. No installation, scanner interaction, executable assessment, binary changes, MCP registration or private uploads.
 
Use standard server authorization, platform secure storage, dependency checks, signed builds and independent mobile review. BLA is outside the runtime and pipeline.
